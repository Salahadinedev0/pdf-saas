import { Router } from "express";
import crypto from "node:crypto";
import { log } from "../lib/logger.js";
import { sentry } from "../lib/sentry.js";
import { feedbackStore, analyticsEvents } from "./_stores.js";

const router = Router();

// API Route: PDF Conversion metadata calculator
router.post("/api/parse-stats", (req, res) => {
  const { name, size, type } = req.body;
  if (!name) {
    return res.status(400).json({ error: "Missing file name" });
  }
  
  const sizeInKB = size ? Math.round(size / 1024) : 124;
  const estPages = Math.max(1, Math.round(sizeInKB / 60)); 
  const ocrLikelihood = type === "application/pdf" ? "Checkable Text & Layout" : "Scanned Image (Strict OCR Required)";

  res.json({
    fileName: name,
    fileSizeKb: sizeInKB,
    estimatedPages: estPages,
    ocrMode: ocrLikelihood,
    tuning: {
      upstashCacheDuration: "3600s",
      r2StorageTier: "Standard-Hot",
      sentrySampleRate: 1.0,
    }
  });
});

// API Route: Submit user rating feedback
router.post("/api/jobs/feedback", (req, res) => {
  const { stars, comments, fileName, method } = req.body;
  const ratingStars = Math.max(1, Math.min(5, Number(stars) || 5));
  const newFeedback = {
    id: "f_" + crypto.randomUUID(),
    stars: ratingStars,
    comments: comments || "Sans commentaire",
    fileName: fileName || "Document",
    method: method || "Inconnu",
    timestamp: new Date().toISOString()
  };

  feedbackStore.unshift(newFeedback);
  analyticsEvents.feedback_count++;
  analyticsEvents.feedback_stars_total += ratingStars;

  return res.json({ success: true, feedback: newFeedback });
});

// API Route: Convert trigger
router.post("/api/convert", async (req, res) => {
  const { jobId, sourceKey, targetFormat, options } = req.body;

  if (!jobId || !sourceKey) {
    return res.status(400).json({ error: "Missing required params: jobId and sourceKey" });
  }

  log.info({ jobId, sourceKey, targetFormat }, "API Convert request received. Queueing background conversion job...");

  try {
    const { jobsRepo } = await import("../db/jobs-repo.js");
    const job = await jobsRepo.getJob(jobId);
    if (!job) {
      return res.status(404).json({ error: "Job entity not found in database for conversion request" });
    }

    sentry.increment("conversions.attempted", 1, { targetFormat: targetFormat || "docx" });

    if (options?.ocrLanguages && Array.isArray(options.ocrLanguages)) {
      log.info({ jobId, ocrLanguages: options.ocrLanguages }, "Persisting custom OCR language constraints to jobs record...");
      await jobsRepo.updateJobStatus(jobId, "pending", {
        ocrLangs: options.ocrLanguages.join(","),
      });
    }

    const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost:3000";
    const protocol = req.headers["x-forwarded-proto"] || "http";
    const baseAppUrl = process.env.VERCEL_URL 
      ? (process.env.VERCEL_URL.startsWith("http") ? process.env.VERCEL_URL : `https://${process.env.VERCEL_URL}`)
      : (process.env.APP_URL || `${protocol}://${host}`);
    
    const destinationUrl = `${baseAppUrl.endsWith("/") ? baseAppUrl : `${baseAppUrl}/`}api/jobs/process`;

    const { envConfig } = await import("../lib/config.js");
    if (envConfig.QUEUE_DRIVER === "qstash") {
      const { queue } = await import("../lib/queue/index.js");
      const qstashClient = (queue as any).client;
      if (qstashClient) {
        log.info({ jobId, destinationUrl }, "Publishing conversion job to QStash pipeline...");
        await qstashClient.publishJSON({
          url: destinationUrl,
          body: {
            jobId,
            queueName: "pdf-transform-queue",
            payload: { jobId, sourceKey, targetFormat, options },
          },
          headers: {
            "upstash-retries": "3"
          }
        });
      } else {
        throw new Error("QStash client uninitialized but QUEUE_DRIVER set to qstash");
      }
    } else {
      const { queue } = await import("../lib/queue/index.js");
      log.info({ jobId }, "Publishing conversion job to local memory queue pipeline...");
      await queue.enqueue("pdf-transform-queue", { jobId, sourceKey, targetFormat, options });
    }

    return res.json({
      success: true,
      jobId,
      status: "pending"
    });

  } catch (err: any) {
    log.error({ jobId, error: err.message }, "Failed to queue conversion background job");
    sentry.captureException(err, { jobId });
    return res.status(500).json({ error: "Failed to queue core conversion job: " + err.message });
  }
});

// API Route: QStash Serverless Process Webhook route
router.post("/api/jobs/process", async (req, res) => {
  const signature = req.headers["upstash-signature"] as string;
  const { envConfig } = await import("../lib/config.js");

  if (envConfig.QUEUE_DRIVER === "qstash") {
    if (!signature) {
      log.warn("QStash worker trigger rejected: Missing upstash-signature header");
      return res.status(401).json({ error: "Missing Upstash Signature header" });
    }

    try {
      const { Receiver } = await import("@upstash/qstash");
      const receiver = new Receiver({
        currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY || "",
        nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY || "",
      });

      const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
      const isValid = await receiver.verify({
        signature,
        body: rawBody,
      });

      if (!isValid) {
        log.warn("QStash worker trigger rejected: Signature mismatch");
        return res.status(401).json({ error: "Invalid Upstash Signature" });
      }
    } catch (e: any) {
      log.error({ error: e.message }, "Fatal QStash signature verification failure");
      return res.status(401).json({ error: "QStash validation crashed: " + e.message });
    }
  }

  const { jobId, queueName, payload } = req.body;
  log.info({ jobId, queueName, payload }, "📡 [JOBS WORKER PROCESS] Webhook callback received successfully");

  if (!payload?.jobId || !payload?.sourceKey) {
    return res.status(400).json({ error: "Invalid payload parameters inside process body" });
  }

  const { processConversion } = await import("../lib/workers/convert/index.js");
  processConversion(payload.jobId, payload.sourceKey, payload.targetFormat || "docx", payload.options || {})
    .catch((err) => {
      log.error({ jobId: payload.jobId, error: err.message }, "Background process conversion failure catch");
    });

  return res.json({
    success: true,
    message: "Webhook processed successfully, background conversion execution started.",
    jobId: payload.jobId
  });
});

// API Route: Get Job Status
router.get("/api/jobs/:id", async (req, res) => {
  const { id } = req.params;
  
  try {
    const { safeJobIdSchema } = await import("../lib/validators/zod-safeguards.js");
    const parseRes = safeJobIdSchema.safeParse(id);
    if (!parseRes.success) {
      return res.status(400).json({ 
        error: "ID de job invalide ou malformé. Scripting ou traversée interdite.", 
        code: "INVALID_JOB_ID" 
      });
    }

    const { jobsRepo } = await import("../db/jobs-repo.js");
    const job = await jobsRepo.getJob(id);
    if (!job) {
      return res.status(404).json({ error: "Job status not found" });
    }

    let downloadUrl = null;
    if (job.status === "completed" && job.outputUrl) {
      const { storage } = await import("../lib/storage/index.js");
      downloadUrl = await storage.presignedUrl(job.outputUrl, 3600);
    }

    const compressedSize = job.versionPointer && job.versionPointer.startsWith("compressed_size:")
      ? parseInt(job.versionPointer.split(":")[1], 10)
      : null;

    return res.json({
      id: job.id,
      status: job.status,
      sourceFormat: job.sourceFormat,
      targetFormat: job.targetFormat,
      outputUrl: job.outputUrl,
      downloadUrl,
      error: job.error,
      completedAt: job.completedAt,
      quarantined: job.quarantined,
      compressedSize,
      originalSize: job.sizeBytes,
    });
  } catch (e: any) {
    return res.status(500).json({ error: "Failed to fetch job status: " + e.message });
  }
});

// API Route: Generate & Get Low-Resolution Preview of PDF
router.get("/api/jobs/:id/preview", async (req, res) => {
  const { id } = req.params;

  try {
    const { safeJobIdSchema } = await import("../lib/validators/zod-safeguards.js");
    const parseRes = safeJobIdSchema.safeParse(id);
    if (!parseRes.success) {
      return res.status(400).json({ error: "ID de job invalide ou malformé." });
    }

    const { jobsRepo } = await import("../db/jobs-repo.js");
    const job = await jobsRepo.getJob(id);
    if (!job) {
      return res.status(404).json({ error: "Job non trouvé." });
    }

    const { storage } = await import("../lib/storage/index.js");
    const targetUrl = (job.status === "completed" && job.outputUrl) ? job.outputUrl : job.sourceUrl;
    const fileBuffer = await storage.get(targetUrl);

    const { createCanvas } = await import("@napi-rs/canvas");
    (globalThis as any).DOMMatrix = (globalThis as any).DOMMatrix || class DOMMatrix {};

    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(fileBuffer),
      useSystemFonts: true,
      disableWorker: true,
    } as any);

    const pdf = await loadingTask.promise;
    
    if (pdf.numPages === 0) {
      return res.status(400).json({ error: "Le PDF ne possède aucune page." });
    }

    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1.0 });

    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
    const context = canvas.getContext("2d");

    await page.render({ canvasContext: context as any, viewport } as any).promise;

    let imageBuffer: Buffer;
    let contentType = "image/webp";
    try {
      imageBuffer = canvas.toBuffer("image/webp" as any);
    } catch {
      try {
        imageBuffer = canvas.toBuffer("image/png");
        contentType = "image/png";
      } catch {
        imageBuffer = canvas.toBuffer("image/jpeg" as any);
        contentType = "image/jpeg";
      }
    }

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=31536000");
    return res.send(imageBuffer);
  } catch (e: any) {
    log.error({ error: e.message, jobId: id }, "[PDF Preview Endpoint] FAILED");
    return res.status(500).json({ error: "Échec de génération de la preview : " + e.message });
  }
});

export default router;
