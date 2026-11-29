CREATE TABLE `feed_attachment_blobs` (
	`attachment_id` text PRIMARY KEY NOT NULL,
	`data` blob NOT NULL,
	`sha256` text,
	FOREIGN KEY (`attachment_id`) REFERENCES `feed_attachments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `feed_attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`kind` text NOT NULL,
	`storage_driver` text DEFAULT 'sqlite' NOT NULL,
	`storage_key` text,
	`original_name` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`width` integer,
	`height` integer,
	`duration_ms` integer,
	`transcript` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch('now') * 1000) NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `feed_posts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_feed_attachments_post` ON `feed_attachments` (`post_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `feed_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`content` text NOT NULL,
	`source` text DEFAULT 'web' NOT NULL,
	`source_ref` text,
	`is_pinned` integer DEFAULT false NOT NULL,
	`is_archived` integer DEFAULT false NOT NULL,
	`ai_insight` text,
	`ai_insight_model` text,
	`ai_insight_at` integer,
	`metadata` text,
	`published_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `feed_posts_source_ref_unique` ON `feed_posts` (`source_ref`);--> statement-breakpoint
CREATE INDEX `idx_feed_posts_timeline` ON `feed_posts` (`is_archived`,`is_pinned`,`published_at`);