ALTER TABLE `jobs` ADD `source_hash` text;--> statement-breakpoint
ALTER TABLE `jobs` ADD `quarantined` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `jobs` ADD `version_pointer` text DEFAULT 'latest' NOT NULL;--> statement-breakpoint
CREATE INDEX `idx_jobs_source_hash` ON `jobs` (`source_hash`);