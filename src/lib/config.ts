import dotenv from "dotenv";
dotenv.config({ override: true });
import { z } from "zod";

// Base schema that applies to both dev and prod
const configSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("production"),
  PORT: z.coerce.number().default(3000),
  
  // DRIVER SELECTION
  STORAGE_DRIVER: z.enum(["local", "r2"]).default("r2"),
  CACHE_DRIVER: z.enum(["local", "redis"]).default("redis"),
  QUEUE_DRIVER: z.enum(["local", "qstash"]).default("qstash"),

  // LOCAL DRIVER CONFIG
  LOCAL_STORAGE_DIR: z.string().default(typeof process !== "undefined" && process.env.VERCEL === "1" ? "/tmp/storage" : "./storage"),

  // R2 CREDENTIALS (Validated if STORAGE_DRIVER=r2 or in production)
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_BUCKET_QUARANTINE: z.string().default("pdf-saas-quarantine"),
  R2_PUBLIC_URL: z.string().optional(),

  // UPSTASH REDIS CREDENTIALS (Validated if CACHE_DRIVER=redis or in production)
  UPSTASH_REDIS_REST_URL: z.string().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),

  // UPSTASH QSTASH CREDENTIALS (Validated if QUEUE_DRIVER=qstash or in production)
  QSTASH_TOKEN: z.string().optional(),
  QSTASH_CURRENT_SIGNING_KEY: z.string().optional(),
  QSTASH_NEXT_SIGNING_KEY: z.string().optional(),

  // TURSO DISTRIBUTED DATABASE CREDENTIALS (Validated in production)
  TURSO_DATABASE_URL: z.string().optional(),
  TURSO_AUTH_TOKEN: z.string().optional(),
});

export type Config = z.infer<typeof configSchema>;

function loadConfig(): Config {
  // Read process.env with defaults
  const parsed = configSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error("❌ Environment configuration parsing failed:", parsed.error.format());
    throw new Error("Invalid environment configuration.");
  }

  const config = parsed.data;

  // Determine if we are running in active production mode
  const isProd = process.env.NODE_ENV === "production" || config.NODE_ENV === "production";

  if (!isProd) {
    // Graceful fallback to local if credentials aren't provided in non-production environments
    if (!config.R2_ACCOUNT_ID || !config.R2_ACCESS_KEY_ID || !config.R2_SECRET_ACCESS_KEY || !config.R2_BUCKET_NAME) {
      config.STORAGE_DRIVER = "local";
    }
    if (!config.UPSTASH_REDIS_REST_URL || !config.UPSTASH_REDIS_REST_TOKEN) {
      config.CACHE_DRIVER = "local";
    }
    if (!config.QSTASH_TOKEN) {
      config.QUEUE_DRIVER = "local";
    }
  }

  // STRICT CONDITIONAL CHECKS FOR PRODUCTION OR SPECIFIC DRIVER ACTIVATION
  const errors: string[] = [];

  // 1. Storage checks
  if (config.STORAGE_DRIVER === "r2") {
    if (!config.R2_ACCOUNT_ID) errors.push("R2_ACCOUNT_ID is required for R2 driver.");
    if (!config.R2_ACCESS_KEY_ID) errors.push("R2_ACCESS_KEY_ID is required for R2 driver.");
    if (!config.R2_SECRET_ACCESS_KEY) errors.push("R2_SECRET_ACCESS_KEY is required for R2 driver.");
    if (!config.R2_BUCKET_NAME) errors.push("R2_BUCKET_NAME is required for R2 driver.");
  }

  // 2. Cache / Redis checks
  if (config.CACHE_DRIVER === "redis") {
    if (!config.UPSTASH_REDIS_REST_URL) errors.push("UPSTASH_REDIS_REST_URL is required for Redis driver.");
    if (!config.UPSTASH_REDIS_REST_TOKEN) errors.push("UPSTASH_REDIS_REST_TOKEN is required for Redis driver.");
  }

  // 3. Queue / QStash checks
  if (config.QUEUE_DRIVER === "qstash") {
    if (!config.QSTASH_TOKEN) errors.push("QSTASH_TOKEN is required for QStash driver.");
  }

  // 4. Turso Database credentials check
  if (isProd) {
    if (!config.TURSO_DATABASE_URL) errors.push("TURSO_DATABASE_URL is required in production.");
    if (!config.TURSO_AUTH_TOKEN) errors.push("TURSO_AUTH_TOKEN is required in production.");
  } else if (config.TURSO_DATABASE_URL) {
    if (!config.TURSO_AUTH_TOKEN) {
      errors.push("TURSO_AUTH_TOKEN is required when TURSO_DATABASE_URL is provided.");
    }
  }

  if (errors.length > 0) {
    console.error("❌ Driver environment constraints failed:\n" + errors.join("\n"));
    if (isProd) {
      throw new Error("Missing required cloud configuration environment variables:\n" + errors.join(", "));
    } else {
      console.warn("⚠️ Continuing with partial config, but some drivers may fail if invoked.");
    }
  }

  return config;
}

export const envConfig = loadConfig();
