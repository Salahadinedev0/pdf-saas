import fs from "fs";
import path from "path";
import Piscina from "piscina";
import * as Sentry from "@sentry/node";
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";
import { sentry } from "../../sentry.js";
import { log } from "../../logger.js";
import { storage } from "../../storage/index.js";
import { cache } from "../../cache/index.js";
import { jobsRepo } from "../../../db/jobs-repo.js";
import { db } from "../../../db/index.js";
import { conversions } from "../../../db/schema.js";

// Write worker thread code dynamically to a separate commonjs file
const workerFilePath = path.join(process.cwd(), "pdf-worker-thread.cjs");
if (!fs.existsSync(workerFilePath)) {
  const workerCode = `
// Setup global DOMMatrix mock required by pdfjs-dist in Node.js
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};

module.exports = async function({ pageNumber, buffer }) {
  try {
    const pdfjs = await import('pdfjs-dist');
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableWorker: true,
    });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const text = textContent.items.map((item) => item.str).join(" ");
    return { pageNumber, text, error: null };
  } catch (err) {
    return { pageNumber, text: "", error: err.message || String(err) };
  }
};
`;
  fs.writeFileSync(workerFilePath, workerCode, "utf8");
}

let piscinaInstance: Piscina | null = null;
function getPiscina() {
  if (!piscinaInstance) {
    piscinaInstance = new Piscina({
      filename: workerFilePath,
      minThreads: 4,
      maxThreads: 4,
      maxQueue: "auto",
    });
  }
  return piscinaInstance;
}

// Simple locker helper using our cache
async function acquireLock(jobId: string, ttl: number): Promise<boolean> {
  const lockKey = `lock:job:${jobId}`;
  const client = (cache as any).client;
  const isRedis = client && typeof client.set === "function";

  if (isRedis) {
    try {
      let res;
      // Support both ioredis (argument-based EX/NX) and Upstash REST (object-based ex/nx)
      if (client.constructor?.name === "Redis" || typeof client.get === "function" && !client.url) {
        res = await client.set(lockKey, "locked", "EX", ttl, "NX");
      } else {
        res = await client.set(lockKey, "locked", { nx: true, ex: ttl });
      }
      return res === "OK" || res === true || res === 1 || res === "locked";
    } catch (e) {
      log.error({ lockKey, e }, "Redis lock acquire error, falling back to check-then-set");
    }
  }

  // Fallback to check-and-set
  const val = await cache.get(lockKey);
  if (val !== null) {
    return false;
  }
  await cache.set(lockKey, "locked", ttl);
  return true;
}

async function releaseLock(jobId: string) {
  const lockKey = `lock:job:${jobId}`;
  try {
    await cache.delete(lockKey);
  } catch (e) {
    log.error({ lockKey, e }, "Lock release error");
  }
}

export async function processConversion(jobId: string, sourceKey: string, targetFormat: string, options: any = {}) {
  const startTime = Date.now();
  const correlationId = jobId;

  return await Sentry.startSpan({ name: "worker.convert", op: "processing" }, async () => {
    log.info({ correlation_id: correlationId, jobId, sourceKey }, "Starting conversion worker task.");

    // 1. Acquire distributed lock (Redis SETNX with 600s TTL)
    const locked = await acquireLock(jobId, 600);
    if (!locked) {
      log.warn({ correlation_id: correlationId, jobId }, "Could not acquire distributed lock. Job already running.");
      sentry.increment("worker.failures.lock_acquired_failed", 1, { jobId });
      return;
    }

    const tempFilePath = path.join(process.cwd(), `temp_${jobId}.pdf`);
    let progressInterval: NodeJS.Timeout | null = null;

    try {
      // 2. Set DB Status to processing
      await Sentry.startSpan({ name: "worker.db_ops.set_processing" }, async () => {
        await jobsRepo.updateJobStatus(jobId, "processing", {
          startedAt: new Date().toISOString(),
        });
      });

      // 3. Setup progression update every 5 seconds
      progressInterval = setInterval(async () => {
        try {
          await jobsRepo.updateJobStatus(jobId, "processing", {
            versionPointer: `tick_${Date.now()}`,
          });
          log.info({ correlation_id: correlationId, jobId }, "Job progress tick touched database.");
        } catch (err: any) {
          log.warn({ correlation_id: correlationId, jobId, error: err.message }, "Failed to update progress database tick");
        }
      }, 5000);

      // 4. Download source PDF from R2
      log.info({ correlation_id: correlationId, sourceKey }, "Downloading source file buffer from R2...");
      let fileBuffer: Buffer;
      await Sentry.startSpan({ name: "worker.r2_ops.download" }, async () => {
        fileBuffer = await storage.get(sourceKey);
      });

      // Write to temp local file (Cleanup locale du PDF temporaire)
      await fs.promises.writeFile(tempFilePath, fileBuffer!);

      // 5. PDF Processing based on Target Format (Word vs. Compress)
      let outputKey = "";
      let contentType = "";
      let ocrUsed = false;
      let finalVersionPointer = "latest";

      if (targetFormat === "compress") {
        log.info({ correlation_id: correlationId, jobId }, "Initializing PDF premium compression engine...");
        const { compressPdf } = await import("./pdf-compress.js");
        const level = options.conversion_quality || options.conversionQuality || "medium";
        
        const compressResult = await compressPdf(fileBuffer!, { level });
        outputKey = `outputs/${jobId}.pdf`;
        contentType = "application/pdf";
        ocrUsed = false;
        finalVersionPointer = `compressed_size:${compressResult.compressedSize}`;

        await Sentry.startSpan({ name: "worker.r2_ops.upload" }, async () => {
          await storage.put(outputKey, compressResult.compressedBuffer, contentType);
        });
      } else {
        log.info({ correlation_id: correlationId, jobId }, "Initializing PDF premium layout structural analysis...");
        let docxBuffer: Buffer;
        await Sentry.startSpan({ name: "worker.conversion.pdf_to_docx" }, async () => {
          const { convertPdfToWordPremium } = await import("./pdf-to-word.js");
          const premiumResult = await convertPdfToWordPremium(fileBuffer!, options);
          docxBuffer = premiumResult.docxBuffer;
          ocrUsed = premiumResult.ocrApplied;
        });

        outputKey = `outputs/${jobId}.docx`;
        contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

        await Sentry.startSpan({ name: "worker.r2_ops.upload" }, async () => {
          await storage.put(outputKey, docxBuffer!, contentType);
        });
      }

      // 8. Clear progression interval
      if (progressInterval) {
        clearInterval(progressInterval);
        progressInterval = null;
      }

      // 9. Update job status to completed in DB
      await Sentry.startSpan({ name: "worker.db_ops.set_completed" }, async () => {
        await jobsRepo.updateJobStatus(jobId, "completed", {
          outputUrl: outputKey,
          completedAt: new Date().toISOString(),
          versionPointer: finalVersionPointer,
        });

        // Insert statistics into conversions table
        const duration = Date.now() - startTime;
        await db.insert(conversions).values({
          jobId,
          durationMs: duration,
          ocrUsed,
          ocrLangs: options.ocrLanguages ? options.ocrLanguages.join(",") : "fra",
        });
      });

      sentry.increment("worker.success", 1, { jobId });
      sentry.distribution("worker.duration_ms", Date.now() - startTime);
      log.info({ correlation_id: correlationId, jobId }, "Conversion completed successfully!");

    } catch (err: any) {
      log.error({ correlation_id: correlationId, jobId, error: err.message, stack: err.stack }, "Conversion worker step failed");

      if (progressInterval) {
        clearInterval(progressInterval);
        progressInterval = null;
      }

      // Update DB to failed
      try {
        await jobsRepo.updateJobStatus(jobId, "failed", {
          error: err.message || String(err),
          completedAt: new Date().toISOString(),
        });
      } catch (dbErr: any) {
        log.error({ jobId, error: dbErr.message }, "Failed to persist fallback error to DB");
      }

      sentry.increment("worker.failures.exception", 1, { reason: err.message || "unknown" });
      sentry.captureException(err, { jobId });

    } finally {
      // 10. Clean up dynamic lock
      await releaseLock(jobId);

      // 11. Cleanup locale du PDF temporaire
      try {
        if (fs.existsSync(tempFilePath)) {
          await fs.promises.unlink(tempFilePath);
          log.info({ correlation_id: correlationId, tempFilePath }, "Cleared local temporary PDF file.");
        }
      } catch (cleanErr: any) {
        log.warn({ correlation_id: correlationId, cleanErr: cleanErr.message }, "Error cleaning local temporary file");
      }
    }
  });
}
