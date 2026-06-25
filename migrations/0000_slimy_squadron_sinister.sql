CREATE TABLE `conversions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job_id` text NOT NULL,
	`duration_ms` integer NOT NULL,
	`ocr_used` integer DEFAULT false NOT NULL,
	`ocr_langs` text,
	`conversion_quality_score` integer,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`source_format` text NOT NULL,
	`target_format` text NOT NULL,
	`source_url` text NOT NULL,
	`output_url` text,
	`size_bytes` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`created_at` text NOT NULL,
	`started_at` text,
	`completed_at` text,
	`expires_at` text,
	`error` text
);
--> statement-breakpoint
CREATE INDEX `idx_jobs_status` ON `jobs` (`status`);--> statement-breakpoint
CREATE INDEX `idx_jobs_expires_at` ON `jobs` (`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_jobs_ip_created` ON `jobs` (`ip_address`,`created_at`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ip_address` text NOT NULL,
	`action_type` text NOT NULL,
	`count` integer DEFAULT 1 NOT NULL,
	`window_start` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_rate_limits_ip_action_window` ON `rate_limits` (`ip_address`,`action_type`,`window_start`);