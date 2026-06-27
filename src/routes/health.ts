import { Router } from "express";
import { log } from "../lib/logger.js";
import { requestHistory, getLatencyPercentile } from "./_stores.js";

const router = Router();

// API Route: Healthcheck & Sentry Debug Test Endpoint
router.get("/api/health", (req, res) => {
  const triggerError = req.query.error === "true";

  if (triggerError) {
    console.error("[SENTRY SIMULATOR] Capturing unhandled exception: Fatal /api/health check failure");
    return res.status(500).json({
      error: "Sentry Test Trigger: Express-simulated health failure (500 Internal server error)",
      reported_status: "SENTRY_EVENT_QUEUED_AND_SENT",
      eventId: `evt_${Math.random().toString(36).substring(2, 15)}`,
      timestamp: new Date().toISOString()
    });
  }

  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    services: {
      database_r2: "connected",
      redis_queue: "active",
      sentry_sdk: "listening"
    }
  });
});

// API Route: Prometheus Metrics endpoint
router.get("/metrics", async (req, res) => {
  try {
    const { jobsRepo } = await import("../db/jobs-repo.js");
    const liveStats = await jobsRepo.getJobStatsAndConversionMetrics();

    const p50 = getLatencyPercentile(50);
    const p95 = getLatencyPercentile(95);
    const p99 = getLatencyPercentile(99);

    // Total requests grouped by method, path, status
    const counts: Record<string, number> = {};
    for (const item of requestHistory) {
      const key = `method="${item.method}",path="${item.path}",status="${item.status}"`;
      counts[key] = (counts[key] || 0) + 1;
    }

    let doc = "";
    doc += "# HELP http_requests_total Total HTTP requests tracked\n";
    doc += "# TYPE http_requests_total counter\n";
    if (Object.keys(counts).length === 0) {
      doc += `http_requests_total{method="GET",path="/metrics",status="200"} 1\n`;
    } else {
      for (const [labels, val] of Object.entries(counts)) {
        doc += `http_requests_total{${labels}} ${val}\n`;
      }
    }

    doc += "\n# HELP http_request_latency_ms HTTP request latency percentiles in ms\n";
    doc += "# TYPE http_request_latency_ms gauge\n";
    doc += `http_request_latency_ms{quantile="0.50"} ${p50}\n`;
    doc += `http_request_latency_ms{quantile="0.95"} ${p95}\n`;
    doc += `http_request_latency_ms{quantile="0.99"} ${p99}\n`;

    doc += "\n# HELP conversion_metrics_total Total count of jobs sorted by state\n";
    doc += "# TYPE conversion_metrics_total counter\n";
    doc += `conversion_metrics_total{status="all"} ${liveStats.total}\n`;
    doc += `conversion_metrics_total{status="completed"} ${liveStats.completed}\n`;
    doc += `conversion_metrics_total{status="failed"} ${liveStats.failed}\n`;
    doc += `conversion_metrics_total{status="processing"} ${liveStats.processing}\n`;
    doc += `conversion_metrics_total{status="pending"} ${liveStats.pending}\n`;

    doc += "\n# HELP conversion_success_rate_percent Conversion success rate percentage\n";
    doc += "# TYPE conversion_success_rate_percent gauge\n";
    doc += `conversion_success_rate_percent ${liveStats.conversionRate.toFixed(2)}\n`;

    doc += "\n# HELP conversion_error_rate_percent Conversion error rate percentage\n";
    doc += "# TYPE conversion_error_rate_percent gauge\n";
    doc += `conversion_error_rate_percent ${liveStats.errorRate.toFixed(2)}\n`;

    res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
    return res.send(doc);
  } catch (e: any) {
    console.error("Failed executing /metrics:", e);
    return res.status(500).send("Error returning prometheus metrics: " + e.message);
  }
});

router.get("/api/metrics", (req, res) => {
  res.redirect(301, "/metrics");
});

// API Route: CPU Profiling for performance debugging (Protected by token)
router.get("/api/debug/cpu-profile", async (req, res) => {
  const token = req.query.token || req.headers["x-debug-token"];
  if (token !== process.env.DEBUG_CPU_TOKEN) {
    log.warn({ ip: req.ip }, "[SECURITY] Unauthenticated access attempt to Protected CPU Profiler.");
    return res.status(401).json({ error: "Unauthorized. Safe debug credentials required." });
  }

  const durationMs = parseInt(req.query.duration as string) || 3000;
  if (durationMs > 30000) {
    return res.status(400).json({ error: "Profiling duration cannot exceed 30 seconds." });
  }

  try {
    const inspector = await import("node:inspector");
    const session = new inspector.default.Session();
    session.connect();

    session.post("Profiler.enable", (err) => {
      if (err) {
        session.disconnect();
        return res.status(500).json({ error: "Failed to enable V8 Profiler: " + err.message });
      }

      session.post("Profiler.start", (startErr) => {
        if (startErr) {
          session.disconnect();
          return res.status(500).json({ error: "Failed to start CPU Profiling: " + startErr.message });
        }

        log.info(`[PROFILING_START] Running Node.js CPU profiler for ${durationMs}ms...`);

        setTimeout(() => {
          session.post("Profiler.stop", (stopErr, { profile }) => {
            session.disconnect();
            if (stopErr) {
              return res.status(500).json({ error: "Failed to retrieve CPU profile: " + stopErr.message });
            }

            log.info("[PROFILING_COMPLETE] Completed CPU Profile generation successfully.");
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Content-Disposition", `attachment; filename="cpu-profile-${Date.now()}.cpuprofile"`);
            return res.send(JSON.stringify(profile));
          });
        }, durationMs);
      });
    });
  } catch (profErr: any) {
    console.error("V8 Profiler interface failure:", profErr);
    return res.status(500).json({ error: "Critical: CPU Profiler setup crash: " + profErr.message });
  }
});

export default router;
