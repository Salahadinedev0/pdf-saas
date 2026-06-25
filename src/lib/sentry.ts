import * as Sentry from "@sentry/node";

const SENTRY_DSN = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: process.env.NODE_ENV || "development",
    tracesSampleRate: 1.0,
  });
  console.log("🔒 [SENTRY] Initialize Node SDK successfully.");
} else {
  console.log("🔒 [SENTRY] DSN key missing. Observability metrics will output exclusively to Local Console.");
}

export const sentry = {
  /**
   * Safe wrapper around metrics increment counter.
   */
  increment(name: string, value: number = 1, tags?: Record<string, string>): void {
    console.log(`📊 [SENTRY_METRIC] Count Increment: "${name}" by ${value}`, tags ? `Tags: ${JSON.stringify(tags)}` : "");
    if (SENTRY_DSN) {
      try {
        // Safe access to experimental or newly revised metrics API
        if (typeof (Sentry as any).metrics?.increment === "function") {
          (Sentry as any).metrics.increment(name, value, { tags });
        }
      } catch (err) {
        // Fail-safe
      }
    }
  },

  /**
   * Safe wrapper centered around distribution histograms (for measuring latency durations).
   */
  distribution(name: string, value: number, tags?: Record<string, string>): void {
    console.log(`📊 [SENTRY_METRIC] Distribution Gauge: "${name}" = ${value}ms`, tags ? `Tags: ${JSON.stringify(tags)}` : "");
    if (SENTRY_DSN) {
      try {
        if (typeof (Sentry as any).metrics?.distribution === "function") {
          (Sentry as any).metrics.distribution(name, value, { tags });
        }
      } catch (err) {
        // Fail-safe
      }
    }
  },

  /**
   * Safe exception tracking
   */
  captureException(err: any, context?: Record<string, any>): void {
    if (SENTRY_DSN) {
      Sentry.captureException(err, { extra: context });
    }
  },

  /**
   * Safe logging messages carrying security/error levels
   */
  captureMessage(message: string, level: "info" | "warning" | "error" | "fatal" = "info", context?: Record<string, any>): void {
    if (SENTRY_DSN) {
      Sentry.captureMessage(message, { level, extra: context });
    }
  }
};
