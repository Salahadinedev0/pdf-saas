import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import { envConfig } from "../lib/config";
import * as schema from "./schema";
import fs from "node:fs";
import path from "node:path";

const dbUrl = envConfig.TURSO_DATABASE_URL
  ? envConfig.TURSO_DATABASE_URL
  : (typeof process !== "undefined" && process.env.VERCEL === "1" ? "file:/tmp/local.db" : "file:local.db");
const authToken = envConfig.TURSO_AUTH_TOKEN || "";

console.log(`📡 [DATABASE_INIT] Connecting to: ${dbUrl.startsWith("libsql://") ? "Turso Distributed Cloud" : "Local SQLite LocalDB file"}`);

export const client = createClient({
  url: dbUrl,
  authToken: authToken,
});

// Self-healing: auto bootstrap table schemas and heal missing columns across all databases
(async () => {
  if (!dbUrl.startsWith("libsql://")) {
    const localDbPath = dbUrl.startsWith("file:") ? dbUrl.replace("file:", "") : path.join(process.cwd(), "local.db");

    // Pre-flight check: see if the database file exists and is readable/not corrupt
    try {
      await client.execute("SELECT 1;");
    } catch (testErr: any) {
      const errMsg = String(testErr?.message || "");
      if (errMsg.includes("SQLITE_CORRUPT") || errMsg.includes("malformed") || errMsg.includes("corrupt")) {
        console.error("🚨 [DATABASE_BOOTSTRAP] SQLite disk image is CORRUPT / MALFORMED! Auto-healing by wiping local DB files...");
        try {
          if (fs.existsSync(localDbPath)) fs.unlinkSync(localDbPath);
          const journalFile = `${localDbPath}-journal`;
          if (fs.existsSync(journalFile)) fs.unlinkSync(journalFile);
          const walFile = `${localDbPath}-wal`;
          if (fs.existsSync(walFile)) fs.unlinkSync(walFile);
          const shmFile = `${localDbPath}-shm`;
          if (fs.existsSync(shmFile)) fs.unlinkSync(shmFile);
          console.log("🌊 [DATABASE_BOOTSTRAP] Corrupt database files deleted successfully. Re-instantiating fresh database tables.");
        } catch (delErr: any) {
          console.error("❌ [DATABASE_BOOTSTRAP] Could not delete corrupt database files:", delErr.message);
        }
      }
    }
  }

  try {
    // 1. Create table jobs with base schema
    await client.execute(`
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL DEFAULT 'pending',
        source_format TEXT NOT NULL,
        target_format TEXT NOT NULL,
        source_url TEXT NOT NULL,
        output_url TEXT,
        size_bytes INTEGER NOT NULL,
        ip_address TEXT,
        user_agent TEXT,
        created_at TEXT NOT NULL,
        started_at TEXT,
        completed_at TEXT,
        expires_at TEXT,
        error TEXT,
        source_hash TEXT,
        quarantined INTEGER NOT NULL DEFAULT 0,
        version_pointer TEXT NOT NULL DEFAULT 'latest',
        ocr_langs TEXT
      );
    `);

    // 2. Self-heal/alter table to add columns that might be missing if the table existed before
    try {
      await client.execute("ALTER TABLE jobs ADD COLUMN source_hash TEXT;");
      console.log("🛠️ [DATABASE_BOOTSTRAP] Added missing 'source_hash' column to 'jobs' table.");
    } catch (e) {
      // Ignored: Column already exists or table cannot be altered
    }

    try {
      await client.execute("ALTER TABLE jobs ADD COLUMN quarantined INTEGER NOT NULL DEFAULT 0;");
      console.log("🛠️ [DATABASE_BOOTSTRAP] Added missing 'quarantined' column to 'jobs' table.");
    } catch (e) {
      // Ignored: Column already exists
    }

    try {
      await client.execute("ALTER TABLE jobs ADD COLUMN version_pointer TEXT NOT NULL DEFAULT 'latest';");
      console.log("🛠️ [DATABASE_BOOTSTRAP] Added missing 'version_pointer' column to 'jobs' table.");
    } catch (e) {
      // Ignored: Column already exists
    }

    try {
      await client.execute("ALTER TABLE jobs ADD COLUMN ocr_langs TEXT;");
      console.log("🛠️ [DATABASE_BOOTSTRAP] Added missing 'ocr_langs' column to 'jobs' table.");
    } catch (e) {
      // Ignored: Column already exists
    }

    // 3. Create other tables if not exists
    await client.execute(`
      CREATE TABLE IF NOT EXISTS conversions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        duration_ms INTEGER NOT NULL,
        ocr_used INTEGER NOT NULL DEFAULT 0,
        ocr_langs TEXT,
        conversion_quality_score INTEGER
      );
    `);

    await client.execute(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ip_address TEXT NOT NULL,
        action_type TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 1,
        window_start INTEGER NOT NULL
      );
    `);

    await client.execute(`
      CREATE TABLE IF NOT EXISTS abuse_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT,
        reporter_ip TEXT NOT NULL,
        reason TEXT NOT NULL,
        comments TEXT,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending'
      );
    `);

    // Bootstrap indexes for optimal performance
    await client.execute(`CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);`);
    await client.execute(`CREATE INDEX IF NOT EXISTS idx_jobs_expires_at ON jobs(expires_at);`);
    await client.execute(`CREATE INDEX IF NOT EXISTS idx_jobs_ip_created ON jobs(ip_address, created_at);`);
    await client.execute(`CREATE INDEX IF NOT EXISTS idx_jobs_source_hash ON jobs(source_hash);`);
    await client.execute(`CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs(created_at);`);
    await client.execute(`CREATE INDEX IF NOT EXISTS idx_jobs_ip_address ON jobs(ip_address);`);
    await client.execute(`CREATE INDEX IF NOT EXISTS idx_rate_limits_ip_action_window ON rate_limits(ip_address, action_type, window_start);`);

    console.log("🚀 [DATABASE_BOOTSTRAP] Database tables, columns, and indices verified and auto-bootstrapped successfully.");
  } catch (err: any) {
    console.error("❌ [DATABASE_BOOTSTRAP] Self-healing bootstrapping failed:", err.message);
  }
})();

export const db = drizzle(client, { schema });
export type DbClient = typeof db;
