import express from "express";
import path from "path";
import fs from "fs";
// Vite is loaded dynamically only in dev mode (not available in serverless production)
import crypto from "node:crypto";
import { withRequestContext, log } from "./src/lib/logger.js";
import { sentry } from "./src/lib/sentry.js";
import { requestHistory, maxHistorySize } from "./src/routes/_stores.js";

// Import route modules
import geminiRoutes from "./src/routes/gemini.js";
import seoRoutes from "./src/routes/seo.js";
import healthRoutes from "./src/routes/health.js";
import uploadRoutes from "./src/routes/upload.js";
import jobsRoutes from "./src/routes/jobs.js";
import analyticsRoutes from "./src/routes/analytics.js";
import complianceRoutes from "./src/routes/compliance.js";
import infraRoutes from "./src/routes/infra.js";

export const app = express();

const PORT = 3000;

// Trace ID Request Middleware
app.use((req, res, next) => {
  const reqId = (req.headers["x-request-id"] as string) || crypto.randomUUID();
  (req as any).id = reqId;
  res.setHeader("X-Request-ID", reqId);

  withRequestContext(req, () => {
    log.debug({ method: req.method, url: req.url }, `[REQUEST_START] Received ${req.method} request on: ${req.url}`);
    next();
  });
});

// Metrics tracking interceptor middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - start;
    const reqPath = req.path || req.url || "/";
    
    let normalizedPath = reqPath;
    if (reqPath.startsWith("/api/jobs/")) {
      normalizedPath = "/api/jobs/:id";
    } else if (reqPath.startsWith("/api/storage-mock/")) {
      normalizedPath = "/api/storage-mock/*";
    }
    
    requestHistory.push({
      method: req.method,
      path: normalizedPath,
      status: res.statusCode,
      durationMs
    });
    
    if (requestHistory.length > maxHistorySize) {
      requestHistory.shift();
    }
  });
  next();
});

// CSP & Production Security Headers Middleware
app.use((req, res, next) => {
  const nonce = crypto.randomBytes(16).toString("base64");
  res.locals.nonce = nonce;

  const isDev = process.env.NODE_ENV !== "production";
  const scriptSrc = isDev
    ? `script-src 'self' 'nonce-${nonce}' 'unsafe-eval' 'unsafe-inline' https://cdnjs.cloudflare.com https://challenges.cloudflare.com`
    : `script-src 'self' 'nonce-${nonce}' 'unsafe-eval' https://cdnjs.cloudflare.com https://challenges.cloudflare.com`;

  const cspHeader = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self' https://*.ingest.sentry.io https://cdnjs.cloudflare.com https://challenges.cloudflare.com https://*.run.app",
    "frame-src 'self' https://challenges.cloudflare.com",
    "worker-src 'self' blob:"
  ].join("; ");

  res.setHeader("Content-Security-Policy", cspHeader);
  res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Enforce body parser for payload data with larger limit to support high-res base64 images
app.use(express.json({ limit: '50mb' }));

// Register all route modules
app.use(geminiRoutes);
app.use(seoRoutes);
app.use(healthRoutes);
app.use(uploadRoutes);
app.use(jobsRoutes);
app.use(analyticsRoutes);
app.use(complianceRoutes);
app.use(infraRoutes);

// Register local queue handler for development and testing pipelines
async function initializeServer() {
  const { queue } = await import("./src/lib/queue/index.js");
  if (typeof (queue as any).setHandler === "function") {
    log.info("Binding processConversion as the Local Queue execution handler");
    (queue as any).setHandler(async (payload: any) => {
      const { processConversion } = await import("./src/lib/workers/convert/index.js");
      await processConversion(payload.jobId, payload.sourceKey, payload.targetFormat || "docx", payload.options || {});
    });
  }

  // Vite middleware for development vs static asset serving for production
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in DEVELOPMENT mode with Vite Middleware...");
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in PRODUCTION mode with compiled assets...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  if (process.env.VERCEL !== "1") {
    app.listen(PORT, "0.0.0.0", () => {
      log.info(`Server running at http://localhost:${PORT}`);
    });
  }
}

// Only start the full server (Vite dev / static serving / listen) outside Vercel
if (process.env.VERCEL !== "1") {
  initializeServer().catch((err) => {
    console.error("Failed to initialize server services:", err);
  });
}

export default app;
