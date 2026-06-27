import { Router } from "express";
import path from "path";
import fs from "fs";
import { log } from "../lib/logger.js";

const router = Router();

// API Route: Local simulated storage retriever
router.get("/api/storage-mock/*", (req, res) => {
  const fileKey = req.params[0] || req.path.replace(/^\/api\/storage-mock\//, "");
  try {
    const safeKey = path.normalize(fileKey).replace(/^(\.\.(\/|\\|$))+/, "");
    const filePath = path.join(process.cwd(), "storage", safeKey);
    if (fs.existsSync(filePath)) {
      res.setHeader("Content-Type", "application/octet-stream");
      return res.sendFile(filePath);
    }
    res.status(404).send("File not found");
  } catch (e: any) {
    res.status(500).send("Error reading file: " + e.message);
  }
});

// API Route: Test newly created adapters and cloud infrastructure stack
router.post("/api/test-infra", async (req, res) => {
  const { driverType } = req.body;
  const report: any = { timestamp: new Date().toISOString(), results: {} };

  try {
    const { storage } = await import("../lib/storage/index.js");
    const { cache } = await import("../lib/cache/index.js");
    const { queue } = await import("../lib/queue/index.js");

    // 1. Storage check
    if (driverType === "storage" || driverType === "all" || !driverType) {
      const key = `test-runs/item_${Math.random().toString(36).substring(7)}.txt`;
      const content = `Infra validation key created via UI test triggering at: ${new Date().toISOString()}`;
      
      await storage.put(key, content, "text/plain");
      const readBack = await storage.get(key);
      const signedUrl = await storage.presignedUrl(key, 300);
      await storage.delete(key);

      report.results.storage = {
        status: "SUCCESS",
        driver: process.env.STORAGE_DRIVER || "local",
        verifiedContent: readBack.toString() === content,
        presignedUrlSample: signedUrl
      };
    }

    // 2. Cache check
    if (driverType === "cache" || driverType === "all" || !driverType) {
      const cacheKey = `test:val:${Math.random().toString(36).substring(7)}`;
      const val = { ok: true, source: "UI_Trigger", random: Math.random() };
      
      await cache.set(cacheKey, val, 10);
      const retrieved = await cache.get<typeof val>(cacheKey);
      await cache.delete(cacheKey);

      report.results.cache = {
        status: "SUCCESS",
        driver: process.env.CACHE_DRIVER || "local",
        verifiedValue: retrieved !== null && retrieved.random === val.random,
      };
    }

    // 3. Queue check
    if (driverType === "queue" || driverType === "all" || !driverType) {
      const jobId = await queue.enqueue("test-queue-ui", { text: "UI triggered a job!", timestamp: Date.now() }, 1);
      const initialStatus = await queue.getJobStatus(jobId);

      report.results.queue = {
        status: "SUCCESS",
        driver: process.env.QUEUE_DRIVER || "local",
        jobId,
        initialState: initialStatus?.status || "pending",
      };
    }

    res.json(report);
  } catch (e: any) {
    res.status(500).json({
      status: "FAILURE",
      error: e.message,
      stack: e.stack
    });
  }
});

// API Route: Test Sample Storage Upload
router.post("/api/test-storage", async (req, res) => {
  try {
    const { storage } = await import("../lib/storage/index.js");
    
    const key = `uploads/sample_${Math.random().toString(36).substring(7)}.txt`;
    const testContent = req.body.content || `DoD verified Cloudflare R2 Upload at: ${new Date().toISOString()}`;
    
    console.log(`📡 [TEST STORAGE] Put request triggered. Key: ${key}. Driver: ${process.env.STORAGE_DRIVER || "local"}`);
    const resourceLocation = await storage.put(key, testContent, "text/plain");
    const sampleUrl = await storage.presignedUrl(key, 3600);

    res.json({
      success: true,
      message: "Successfully created storage entry",
      driver: process.env.STORAGE_DRIVER || "local",
      key,
      location: resourceLocation,
      presignedUrl: sampleUrl
    });
  } catch (e: any) {
    console.error(`❌ [TEST STORAGE] Failed to perform upload to driver:`, e);
    res.status(500).json({
      success: false,
      error: e.message
    });
  }
});

// API Route: QStash queue webhook trigger
router.post("/api/queue-webhook", async (req, res) => {
  const { jobId, queueName, payload } = req.body;
  console.log(`📡 [QSTASH WEBHOOK] Received job trigger for [${jobId}] on queue [${queueName}]`);
  
  try {
    const { cache } = await import("../lib/cache/index.js");
    const job = await cache.get<any>(`job:${jobId}`);
    if (job) {
      job.status = "processing";
      await cache.set(`job:${jobId}`, job, 86400);

      await new Promise((resolve) => setTimeout(resolve, 1000));

      job.status = "completed";
      await cache.set(`job:${jobId}`, job, 86400);
    }
    res.json({ success: true, processedJobId: jobId });
  } catch (e: any) {
    console.error(`❌ [QSTASH WEBHOOK] Failed to process job [${jobId}]:`, e);
    res.status(500).json({ error: e.message });
  }
});

// API Route: Get available OCR languages and their status
router.get("/api/ocr/languages", async (req, res) => {
  const defaultLangs = [
    { code: "eng", name: "English" },
    { code: "fra", name: "Français" },
    { code: "spa", name: "Español" },
    { code: "deu", name: "Deutsch" },
    { code: "ita", name: "Italiano" },
    { code: "por", name: "Português" },
  ];

  try {
    const tessDataDir = path.join(process.cwd(), "tessdata");
    const result = await Promise.all(
      defaultLangs.map(async (lang) => {
        const exists = fs.existsSync(path.join(tessDataDir, `${lang.code}.traineddata`));
        return {
          ...lang,
          status: exists ? "downloaded" : "not_downloaded",
        };
      })
    );
    res.json({ languages: result });
  } catch (err: any) {
    log.error({ error: err.message }, "Failed to get available OCR languages status");
    res.status(500).json({ error: "Failed to read OCR languages directory: " + err.message });
  }
});

export default router;
