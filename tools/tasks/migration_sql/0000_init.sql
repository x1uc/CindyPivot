CREATE TABLE `tasks_items` (
	`id` text PRIMARY KEY NOT NULL,
	`task_date` text NOT NULL,
	`template_id` text,
	`title` text NOT NULL,
	`notes` text,
	`remind_time` text NOT NULL,
	`remind_at` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`reminded_at` integer,
	`completed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `tasks_templates`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_tasks_items_template_date` ON `tasks_items` (`template_id`,`task_date`);--> statement-breakpoint
CREATE INDEX `idx_tasks_items_date` ON `tasks_items` (`task_date`,`remind_time`);--> statement-breakpoint
CREATE INDEX `idx_tasks_items_due` ON `tasks_items` (`status`,`reminded_at`,`remind_at`);--> statement-breakpoint
CREATE TABLE `tasks_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`notes` text,
	`weekday` integer NOT NULL,
	`remind_time` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_tasks_templates_weekday` ON `tasks_templates` (`weekday`,`is_active`,`remind_time`);