import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

// JOBS Table for tracking processing pipeline queue
export const jobs = sqliteTable("jobs", {
  id: text("id").primaryKey(), // uuid/id generated on client-side
  status: text("status", { enum: ["pending", "processing", "completed", "failed"] }).notNull().default("pending"),
  sourceFormat: text("source_format").notNull(),
  targetFormat: text("target_format").notNull(),
  sourceUrl: text("source_url").notNull(), // S3/R2 storage key for the input file
  outputUrl: text("output_url"), // S3/R2 storage key for the converted output, if completed
  sizeBytes: integer("size_bytes").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: text("created_at").notNull(), // ISO String representation of time
  startedAt: text("started_at"), // ISO String representation of time
  completedAt: text("completed_at"), // ISO String representation of time
  expiresAt: text("expires_at"), // ISO String representation of time
  error: text("error"), // populated if execution fails
  sourceHash: text("source_hash"),
  quarantined: integer("quarantined", { mode: "boolean" }).notNull().default(false),
  versionPointer: text("version_pointer").notNull().default("latest"),
  ocrLangs: text("ocr_langs"),
}, (table) => ({
  idxJobsStatus: index("idx_jobs_status").on(table.status),
  idxJobsExpiresAt: index("idx_jobs_expires_at").on(table.expiresAt),
  idxJobsIpCreated: index("idx_jobs_ip_created").on(table.ipAddress, table.createdAt),
  idxJobsSourceHash: index("idx_jobs_source_hash").on(table.sourceHash),
  idxJobsCreatedAt: index("idx_jobs_created_at").on(table.createdAt),
  idxJobsIpAddress: index("idx_jobs_ip_address").on(table.ipAddress),
}));

// CONVERSIONS Table – stores detailed conversion metadata, duration & user feedback
export const conversions = sqliteTable("conversions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  jobId: text("job_id")
    .notNull()
    .references(() => jobs.id, { onDelete: "cascade" }),
  durationMs: integer("duration_ms").notNull(),
  ocrUsed: integer("ocr_used", { mode: "boolean" }).notNull().default(false),
  ocrLangs: text("ocr_langs"), // comma separated OCR languages used
  conversionQualityScore: integer("conversion_quality_score"), // 1-5 user star feedback
});

// RATE_LIMITS Table – tracking client request intervals for rate-limiting
export const rateLimits = sqliteTable("rate_limits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ipAddress: text("ip_address").notNull(),
  actionType: text("action_type").notNull(), // e.g., 'convert', 'upload', 'ocr'
  count: integer("count").notNull().default(1),
  windowStart: integer("window_start").notNull(), // Timestamp epoch (seconds or ms)
}, (table) => ({
  idxRateLimitsIpActionWindow: index("idx_rate_limits_ip_action_window").on(table.ipAddress, table.actionType, table.windowStart),
}));

// ABUSE_REPORTS Table
export const abuseReports = sqliteTable("abuse_reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  jobId: text("job_id"),
  reporterIp: text("reporter_ip").notNull(),
  reason: text("reason").notNull(),
  comments: text("comments"),
  createdAt: text("created_at").notNull(),
  status: text("status").notNull().default("pending"),
});

