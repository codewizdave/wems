CREATE TABLE `record_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`record_type` text NOT NULL,
	`record_id` integer NOT NULL,
	`previous_status` text,
	`new_status` text NOT NULL,
	`occurred_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `record_history_target_idx` ON `record_history` (`record_type`,`record_id`);--> statement-breakpoint
CREATE INDEX `record_history_occurred_at_idx` ON `record_history` (`occurred_at`);