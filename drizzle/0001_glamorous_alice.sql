CREATE TABLE `contract_config` (
	`id` int AUTO_INCREMENT NOT NULL,
	`contract_signature_date` date NOT NULL,
	`total_contract_value` decimal(15,2) NOT NULL,
	`total_scheduled_points` decimal(15,2) NOT NULL,
	`value_per_point` decimal(15,4) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `contract_config_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `daily_progress` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`task_id` int NOT NULL,
	`progress_date` date NOT NULL,
	`day_of_week` varchar(16),
	`planned_quantity` decimal(15,2),
	`actual_quantity` decimal(15,2) DEFAULT '0',
	`notes` text,
	`recorded_by` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `daily_progress_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` int AUTO_INCREMENT NOT NULL,
	`xer_import_id` int NOT NULL,
	`project_id` varchar(64) NOT NULL,
	`project_name` varchar(255) NOT NULL,
	`project_short_name` varchar(64),
	`plan_start_date` date,
	`plan_end_date` date,
	`scheduled_end_date` date,
	`calendar_id` varchar(64),
	`critical_duration_hours` float,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `projects_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rescheduling` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`task_id` int NOT NULL,
	`original_week_start_date` date NOT NULL,
	`new_week_start_date` date NOT NULL,
	`original_planned_quantity` decimal(15,2),
	`new_planned_quantity` decimal(15,2),
	`reason` text NOT NULL,
	`rescheduled_by` varchar(64),
	`version` int DEFAULT 1,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `rescheduling_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `resources` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`resource_id` varchar(64) NOT NULL,
	`resource_name` varchar(255) NOT NULL,
	`resource_short_name` varchar(64),
	`resource_type` varchar(32),
	`default_qty_per_hour` float,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `resources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `s_curve_data` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`data_date` date NOT NULL,
	`contract_week_number` int,
	`planned_accumulated_physical` decimal(15,2),
	`actual_accumulated_physical` decimal(15,2),
	`projected_accumulated_physical` decimal(15,2),
	`planned_accumulated_financial` decimal(15,2),
	`actual_accumulated_financial` decimal(15,2),
	`projected_accumulated_financial` decimal(15,2),
	`iprog` float,
	`icprog` float,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `s_curve_data_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `task_predecessors` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`task_id` int NOT NULL,
	`predecessor_task_id` int NOT NULL,
	`predecessor_type` varchar(32) NOT NULL,
	`lag_hours` float DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `task_predecessors_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `task_resources` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`task_id` int NOT NULL,
	`resource_id` int,
	`target_quantity` decimal(15,2),
	`actual_regular_quantity` decimal(15,2),
	`remaining_quantity` decimal(15,2),
	`target_cost` decimal(15,2),
	`actual_regular_cost` decimal(15,2),
	`remaining_cost` decimal(15,2),
	`target_start_date` date,
	`target_end_date` date,
	`actual_start_date` date,
	`actual_end_date` date,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `task_resources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`wbs_id` int,
	`task_id` varchar(64) NOT NULL,
	`task_code` varchar(64),
	`task_name` varchar(255) NOT NULL,
	`task_type` varchar(32),
	`duration_type` varchar(32),
	`status_code` varchar(32),
	`physical_complete_pct` float DEFAULT 0,
	`target_start_date` date,
	`target_end_date` date,
	`early_start_date` date,
	`early_end_date` date,
	`late_start_date` date,
	`late_end_date` date,
	`actual_start_date` date,
	`actual_end_date` date,
	`remaining_duration_hours` float,
	`total_float_hours` float,
	`free_float_hours` float,
	`priority_type` varchar(32),
	`constraint_type` varchar(32),
	`constraint_date` date,
	`driving_path_flag` boolean DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `tasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `wbs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`wbs_id` varchar(64) NOT NULL,
	`wbs_name` varchar(255) NOT NULL,
	`wbs_short_name` varchar(64),
	`parent_wbs_id` varchar(64),
	`phase_id` varchar(64),
	`sequence_number` int,
	`status_code` varchar(32),
	`level` int DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `wbs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `weekly_planning` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`task_id` int NOT NULL,
	`week_start_date` date NOT NULL,
	`week_number` int NOT NULL,
	`contract_week_number` int,
	`planned_quantity` decimal(15,2),
	`actual_quantity` decimal(15,2) DEFAULT '0',
	`deviation` decimal(15,2),
	`status` enum('planned','in_progress','completed','rescheduled') DEFAULT 'planned',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `weekly_planning_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `xer_imports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`file_name` varchar(255) NOT NULL,
	`file_hash` varchar(64) NOT NULL,
	`version` int NOT NULL DEFAULT 1,
	`project_id` varchar(64),
	`project_name` varchar(255),
	`project_start_date` date,
	`project_end_date` date,
	`total_activities` int DEFAULT 0,
	`total_resources` int DEFAULT 0,
	`imported_by` varchar(64),
	`imported_at` timestamp NOT NULL DEFAULT (now()),
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `xer_imports_id` PRIMARY KEY(`id`),
	CONSTRAINT `xer_imports_file_hash_unique` UNIQUE(`file_hash`)
);
--> statement-breakpoint
CREATE INDEX `daily_progress_project_id_idx` ON `daily_progress` (`project_id`);--> statement-breakpoint
CREATE INDEX `daily_progress_task_id_idx` ON `daily_progress` (`task_id`);--> statement-breakpoint
CREATE INDEX `daily_progress_progress_date_idx` ON `daily_progress` (`progress_date`);--> statement-breakpoint
CREATE INDEX `projects_project_id_idx` ON `projects` (`project_id`);--> statement-breakpoint
CREATE INDEX `projects_xer_import_id_idx` ON `projects` (`xer_import_id`);--> statement-breakpoint
CREATE INDEX `rescheduling_project_id_idx` ON `rescheduling` (`project_id`);--> statement-breakpoint
CREATE INDEX `rescheduling_task_id_idx` ON `rescheduling` (`task_id`);--> statement-breakpoint
CREATE INDEX `resources_project_id_idx` ON `resources` (`project_id`);--> statement-breakpoint
CREATE INDEX `resources_resource_id_idx` ON `resources` (`resource_id`);--> statement-breakpoint
CREATE INDEX `s_curve_data_project_id_idx` ON `s_curve_data` (`project_id`);--> statement-breakpoint
CREATE INDEX `s_curve_data_data_date_idx` ON `s_curve_data` (`data_date`);--> statement-breakpoint
CREATE INDEX `task_predecessors_project_id_idx` ON `task_predecessors` (`project_id`);--> statement-breakpoint
CREATE INDEX `task_predecessors_task_id_idx` ON `task_predecessors` (`task_id`);--> statement-breakpoint
CREATE INDEX `task_predecessors_predecessor_task_id_idx` ON `task_predecessors` (`predecessor_task_id`);--> statement-breakpoint
CREATE INDEX `task_resources_project_id_idx` ON `task_resources` (`project_id`);--> statement-breakpoint
CREATE INDEX `task_resources_task_id_idx` ON `task_resources` (`task_id`);--> statement-breakpoint
CREATE INDEX `task_resources_resource_id_idx` ON `task_resources` (`resource_id`);--> statement-breakpoint
CREATE INDEX `tasks_project_id_idx` ON `tasks` (`project_id`);--> statement-breakpoint
CREATE INDEX `tasks_task_id_idx` ON `tasks` (`task_id`);--> statement-breakpoint
CREATE INDEX `tasks_wbs_id_idx` ON `tasks` (`wbs_id`);--> statement-breakpoint
CREATE INDEX `tasks_target_start_date_idx` ON `tasks` (`target_start_date`);--> statement-breakpoint
CREATE INDEX `tasks_target_end_date_idx` ON `tasks` (`target_end_date`);--> statement-breakpoint
CREATE INDEX `wbs_project_id_idx` ON `wbs` (`project_id`);--> statement-breakpoint
CREATE INDEX `wbs_wbs_id_idx` ON `wbs` (`wbs_id`);--> statement-breakpoint
CREATE INDEX `wbs_phase_id_idx` ON `wbs` (`phase_id`);--> statement-breakpoint
CREATE INDEX `weekly_planning_project_id_idx` ON `weekly_planning` (`project_id`);--> statement-breakpoint
CREATE INDEX `weekly_planning_task_id_idx` ON `weekly_planning` (`task_id`);--> statement-breakpoint
CREATE INDEX `weekly_planning_week_start_date_idx` ON `weekly_planning` (`week_start_date`);--> statement-breakpoint
CREATE INDEX `xer_imports_file_hash_idx` ON `xer_imports` (`file_hash`);--> statement-breakpoint
CREATE INDEX `xer_imports_version_idx` ON `xer_imports` (`version`);