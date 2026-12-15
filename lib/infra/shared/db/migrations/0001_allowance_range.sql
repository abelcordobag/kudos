PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_app_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`monthly_allowance` integer DEFAULT 100 NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text,
	FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "app_settings_single_row_ck" CHECK("__new_app_settings"."id" = 1),
	CONSTRAINT "app_settings_allowance_ck" CHECK("__new_app_settings"."monthly_allowance" between 0 and 1000)
);
--> statement-breakpoint
INSERT INTO `__new_app_settings`("id", "monthly_allowance", "updated_at", "updated_by") SELECT "id", "monthly_allowance", "updated_at", "updated_by" FROM `app_settings`;--> statement-breakpoint
DROP TABLE `app_settings`;--> statement-breakpoint
ALTER TABLE `__new_app_settings` RENAME TO `app_settings`;--> statement-breakpoint
PRAGMA foreign_keys=ON;