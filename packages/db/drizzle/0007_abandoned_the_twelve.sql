ALTER TABLE `agencies` ADD `contact_name` text;--> statement-breakpoint
ALTER TABLE `agencies` ADD `contact_email` text;--> statement-breakpoint
ALTER TABLE `agencies` ADD `contact_phone` text;--> statement-breakpoint
ALTER TABLE `contracts` ADD `agency_id` integer REFERENCES agencies(id);--> statement-breakpoint
CREATE INDEX `contracts_agency_idx` ON `contracts` (`agency_id`);