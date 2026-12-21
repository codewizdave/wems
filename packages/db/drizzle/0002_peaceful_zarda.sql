CREATE TABLE `contract_types` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `contract_types_name_uq` ON `contract_types` (`name`);--> statement-breakpoint
CREATE TABLE `contracts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`employee_id` integer NOT NULL,
	`contract_type_id` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`starts_on` integer NOT NULL,
	`ends_on` integer,
	`terminated_on` integer,
	`contract_reference` text,
	`notes` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`contract_type_id`) REFERENCES `contract_types`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `contracts_employee_idx` ON `contracts` (`employee_id`);--> statement-breakpoint
CREATE INDEX `contracts_starts_on_idx` ON `contracts` (`starts_on`);--> statement-breakpoint
CREATE INDEX `contracts_ends_on_idx` ON `contracts` (`ends_on`);--> statement-breakpoint
CREATE TABLE `employees` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`employee_number` text,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`email` text,
	`phone` text,
	`status` text DEFAULT 'active' NOT NULL,
	`position` text,
	`department` text,
	`work_location` text,
	`hired_on` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `employees_employee_number_uq` ON `employees` (`employee_number`);--> statement-breakpoint
CREATE INDEX `employees_last_name_idx` ON `employees` (`last_name`);