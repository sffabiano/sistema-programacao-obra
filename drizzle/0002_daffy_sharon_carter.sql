CREATE TABLE `companies` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`cnpj` varchar(18),
	`address` text,
	`phone` varchar(20),
	`email` varchar(255),
	`is_active` boolean DEFAULT true,
	`created_by` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `companies_id` PRIMARY KEY(`id`),
	CONSTRAINT `companies_cnpj_unique` UNIQUE(`cnpj`)
);
--> statement-breakpoint
CREATE TABLE `contracts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`company_id` int NOT NULL,
	`contract_number` varchar(100),
	`contract_signature_date` date NOT NULL,
	`total_contract_value` decimal(15,2) NOT NULL,
	`total_scheduled_points` decimal(15,2) NOT NULL,
	`value_per_point` decimal(15,4) NOT NULL,
	`project_id` varchar(100),
	`project_name` varchar(255),
	`plan_start_date` date,
	`plan_end_date` date,
	`status` enum('draft','active','completed','cancelled') DEFAULT 'draft',
	`created_by` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `contracts_id` PRIMARY KEY(`id`),
	CONSTRAINT `contracts_company_id_unique` UNIQUE(`company_id`)
);
--> statement-breakpoint
CREATE TABLE `eap_monthly_values` (
	`id` int AUTO_INCREMENT NOT NULL,
	`company_id` int NOT NULL,
	`contract_id` int NOT NULL,
	`task_id` int NOT NULL,
	`reference_month` varchar(20) NOT NULL,
	`month_year` date NOT NULL,
	`financial_value` decimal(15,2) DEFAULT '0',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `eap_monthly_values_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `excluded_tasks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`company_id` int,
	`project_id` int NOT NULL,
	`task_id` int NOT NULL,
	`excluded_at` timestamp NOT NULL DEFAULT (now()),
	`excluded_by` varchar(64),
	`reason` text,
	`original_start_date` date,
	`original_end_date` date,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `excluded_tasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `holidays` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`holiday_date` date NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `holidays_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `task_comments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`task_id` int NOT NULL,
	`company_id` int NOT NULL,
	`contract_id` int NOT NULL,
	`user_name` varchar(255) NOT NULL,
	`user_email` varchar(255),
	`comment` text NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `task_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('superadmin','admin','manager','viewer') NOT NULL DEFAULT 'viewer';--> statement-breakpoint
ALTER TABLE `daily_progress` ADD `company_id` int;--> statement-breakpoint
ALTER TABLE `rescheduling` ADD `company_id` int;--> statement-breakpoint
ALTER TABLE `s_curve_data` ADD `company_id` int;--> statement-breakpoint
ALTER TABLE `tasks` ADD `company_id` int;--> statement-breakpoint
ALTER TABLE `tasks` ADD `contract_id` int;--> statement-breakpoint
ALTER TABLE `tasks` ADD `budgeted_points` decimal(15,2) DEFAULT '0';--> statement-breakpoint
ALTER TABLE `tasks` ADD `actual_points` decimal(15,2) DEFAULT '0';--> statement-breakpoint
ALTER TABLE `tasks` ADD `qty_eap` decimal(15,2);--> statement-breakpoint
ALTER TABLE `tasks` ADD `status` varchar(32) DEFAULT 'active';--> statement-breakpoint
ALTER TABLE `users` ADD `company_id` int;--> statement-breakpoint
ALTER TABLE `users` ADD `is_active` boolean DEFAULT true;--> statement-breakpoint
ALTER TABLE `users` ADD `password_hash` varchar(255);--> statement-breakpoint
ALTER TABLE `weekly_planning` ADD `company_id` int;--> statement-breakpoint
ALTER TABLE `xer_imports` ADD `company_id` int;--> statement-breakpoint
CREATE INDEX `companies_name_idx` ON `companies` (`name`);--> statement-breakpoint
CREATE INDEX `companies_cnpj_idx` ON `companies` (`cnpj`);--> statement-breakpoint
CREATE INDEX `contracts_company_id_idx` ON `contracts` (`company_id`);--> statement-breakpoint
CREATE INDEX `contracts_status_idx` ON `contracts` (`status`);--> statement-breakpoint
CREATE INDEX `eap_company_id_idx` ON `eap_monthly_values` (`company_id`);--> statement-breakpoint
CREATE INDEX `eap_contract_id_idx` ON `eap_monthly_values` (`contract_id`);--> statement-breakpoint
CREATE INDEX `eap_task_id_idx` ON `eap_monthly_values` (`task_id`);--> statement-breakpoint
CREATE INDEX `eap_task_month_idx` ON `eap_monthly_values` (`task_id`,`reference_month`);--> statement-breakpoint
CREATE INDEX `excluded_tasks_project_id_idx` ON `excluded_tasks` (`project_id`);--> statement-breakpoint
CREATE INDEX `excluded_tasks_task_id_idx` ON `excluded_tasks` (`task_id`);--> statement-breakpoint
CREATE INDEX `excluded_tasks_company_id_idx` ON `excluded_tasks` (`company_id`);--> statement-breakpoint
CREATE INDEX `holidays_project_id_idx` ON `holidays` (`project_id`);--> statement-breakpoint
CREATE INDEX `holidays_holiday_date_idx` ON `holidays` (`holiday_date`);--> statement-breakpoint
CREATE INDEX `task_comments_task_id_idx` ON `task_comments` (`task_id`);--> statement-breakpoint
CREATE INDEX `task_comments_company_id_idx` ON `task_comments` (`company_id`);--> statement-breakpoint
CREATE INDEX `task_comments_created_at_idx` ON `task_comments` (`created_at`);--> statement-breakpoint
CREATE INDEX `daily_progress_company_id_idx` ON `daily_progress` (`company_id`);--> statement-breakpoint
CREATE INDEX `rescheduling_company_id_idx` ON `rescheduling` (`company_id`);--> statement-breakpoint
CREATE INDEX `s_curve_data_company_id_idx` ON `s_curve_data` (`company_id`);--> statement-breakpoint
CREATE INDEX `tasks_company_id_idx` ON `tasks` (`company_id`);--> statement-breakpoint
CREATE INDEX `tasks_contract_id_idx` ON `tasks` (`contract_id`);--> statement-breakpoint
CREATE INDEX `users_company_id_idx` ON `users` (`company_id`);--> statement-breakpoint
CREATE INDEX `weekly_planning_company_id_idx` ON `weekly_planning` (`company_id`);--> statement-breakpoint
CREATE INDEX `xer_imports_company_id_idx` ON `xer_imports` (`company_id`);