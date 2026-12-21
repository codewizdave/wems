CREATE TABLE `agencies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agencies_code_uq` ON `agencies` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `agencies_name_uq` ON `agencies` (`name`);--> statement-breakpoint
CREATE TABLE `alert_settings` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`yellow_days` integer DEFAULT 90 NOT NULL,
	`orange_days` integer DEFAULT 60 NOT NULL,
	`red_days` integer DEFAULT 30 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer
);
--> statement-breakpoint
CREATE TABLE `caces_qualifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`employee_id` integer NOT NULL,
	`category_id` integer NOT NULL,
	`certificate_number` text,
	`obtained_on` integer,
	`valid_until` integer NOT NULL,
	`notes` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`category_id`) REFERENCES `r489_categories`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `caces_employee_category_idx` ON `caces_qualifications` (`employee_id`,`category_id`);--> statement-breakpoint
CREATE INDEX `caces_valid_until_idx` ON `caces_qualifications` (`valid_until`);--> statement-breakpoint
CREATE TABLE `departments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `departments_code_uq` ON `departments` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `departments_name_uq` ON `departments` (`name`);--> statement-breakpoint
CREATE TABLE `document_links` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`document_id` integer NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` integer NOT NULL,
	`linked_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `document_links_entity_uq` ON `document_links` (`document_id`,`entity_type`,`entity_id`);--> statement-breakpoint
CREATE TABLE `documents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`original_name` text NOT NULL,
	`storage_key` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`uploaded_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `documents_storage_key_unique` ON `documents` (`storage_key`);--> statement-breakpoint
CREATE TABLE `driving_authorizations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`employee_id` integer NOT NULL,
	`category_id` integer NOT NULL,
	`issued_on` integer,
	`valid_until` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`category_id`) REFERENCES `r489_categories`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `driving_authorizations_employee_category_idx` ON `driving_authorizations` (`employee_id`,`category_id`);--> statement-breakpoint
CREATE INDEX `driving_authorizations_valid_until_idx` ON `driving_authorizations` (`valid_until`);--> statement-breakpoint
CREATE TABLE `driving_restrictions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`employee_id` integer NOT NULL,
	`category_id` integer,
	`status` text DEFAULT 'suspended' NOT NULL,
	`reason` text NOT NULL,
	`suspended_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`reinstated_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`category_id`) REFERENCES `r489_categories`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `driving_restrictions_employee_status_idx` ON `driving_restrictions` (`employee_id`,`status`);--> statement-breakpoint
CREATE INDEX `driving_restrictions_category_status_idx` ON `driving_restrictions` (`category_id`,`status`);--> statement-breakpoint
CREATE TABLE `medical_visits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`employee_id` integer NOT NULL,
	`visit_type` text NOT NULL,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`visited_on` integer,
	`valid_until` integer NOT NULL,
	`outcome` text,
	`notes` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `medical_visits_employee_idx` ON `medical_visits` (`employee_id`);--> statement-breakpoint
CREATE INDEX `medical_visits_valid_until_idx` ON `medical_visits` (`valid_until`);--> statement-breakpoint
CREATE TABLE `positions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `positions_code_uq` ON `positions` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `positions_name_uq` ON `positions` (`name`);--> statement-breakpoint
CREATE TABLE `r489_categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`label` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `r489_categories_code_unique` ON `r489_categories` (`code`);--> statement-breakpoint
CREATE TABLE `training_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`employee_id` integer NOT NULL,
	`category_id` integer NOT NULL,
	`completed_on` integer,
	`valid_until` integer NOT NULL,
	`provider` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`category_id`) REFERENCES `r489_categories`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `training_records_employee_category_idx` ON `training_records` (`employee_id`,`category_id`);--> statement-breakpoint
CREATE INDEX `training_records_valid_until_idx` ON `training_records` (`valid_until`);--> statement-breakpoint
CREATE TABLE `work_locations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`archived_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `work_locations_code_uq` ON `work_locations` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `work_locations_name_uq` ON `work_locations` (`name`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_record_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`record_type` text NOT NULL,
	`record_id` integer NOT NULL,
	`event_type` text DEFAULT 'status_changed' NOT NULL,
	`previous_status` text,
	`new_status` text,
	`details` text,
	`occurred_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_record_history`("id", "record_type", "record_id", "event_type", "previous_status", "new_status", "details", "occurred_at") SELECT "id", "record_type", "record_id", 'status_changed', "previous_status", "new_status", NULL, "occurred_at" FROM `record_history`;--> statement-breakpoint
DROP TABLE `record_history`;--> statement-breakpoint
ALTER TABLE `__new_record_history` RENAME TO `record_history`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `record_history_target_idx` ON `record_history` (`record_type`,`record_id`);--> statement-breakpoint
CREATE INDEX `record_history_occurred_at_idx` ON `record_history` (`occurred_at`);--> statement-breakpoint
ALTER TABLE `contract_types` ADD `code` text;--> statement-breakpoint
ALTER TABLE `contract_types` ADD `is_active` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `contract_types` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `contract_types` SET `updated_at` = unixepoch() * 1000;--> statement-breakpoint
ALTER TABLE `contract_types` ADD `archived_at` integer;--> statement-breakpoint
ALTER TABLE `contracts` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `contracts` SET `updated_at` = unixepoch() * 1000;--> statement-breakpoint
ALTER TABLE `contracts` ADD `archived_at` integer;--> statement-breakpoint
ALTER TABLE `employees` ADD `position_id` integer REFERENCES positions(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `employees` ADD `department_id` integer REFERENCES departments(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `employees` ADD `work_location_id` integer REFERENCES work_locations(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `employees` ADD `terminated_on` integer;--> statement-breakpoint
ALTER TABLE `employees` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `employees` SET `updated_at` = unixepoch() * 1000;--> statement-breakpoint
CREATE TRIGGER contract_types_updated_at_default AFTER INSERT ON contract_types WHEN NEW.updated_at = 0 BEGIN UPDATE contract_types SET updated_at = unixepoch() * 1000 WHERE id = NEW.id; END;--> statement-breakpoint
CREATE TRIGGER contracts_updated_at_default AFTER INSERT ON contracts WHEN NEW.updated_at = 0 BEGIN UPDATE contracts SET updated_at = unixepoch() * 1000 WHERE id = NEW.id; END;--> statement-breakpoint
CREATE TRIGGER employees_updated_at_default AFTER INSERT ON employees WHEN NEW.updated_at = 0 BEGIN UPDATE employees SET updated_at = unixepoch() * 1000 WHERE id = NEW.id; END;--> statement-breakpoint
ALTER TABLE `employees` ADD `archived_at` integer;
