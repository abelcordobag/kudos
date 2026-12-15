CREATE TABLE `app_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`monthly_allowance` integer DEFAULT 100 NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text,
	FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "app_settings_single_row_ck" CHECK("app_settings"."id" = 1),
	CONSTRAINT "app_settings_allowance_ck" CHECK("app_settings"."monthly_allowance" > 0)
);
--> statement-breakpoint
CREATE TABLE `kudos` (
	`id` text PRIMARY KEY NOT NULL,
	`sender_id` text NOT NULL,
	`receiver_id` text NOT NULL,
	`points` integer NOT NULL,
	`message` text NOT NULL,
	`category` text NOT NULL,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`receiver_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "kudos_points_ck" CHECK("kudos"."points" between 5 and 50),
	CONSTRAINT "kudos_message_ck" CHECK(length("kudos"."message") between 1 and 280),
	CONSTRAINT "kudos_category_ck" CHECK("kudos"."category" in ('saved_the_day', 'taught_me_something', 'great_teamwork', 'above_and_beyond', 'made_work_fun')),
	CONSTRAINT "kudos_not_self_ck" CHECK("kudos"."sender_id" <> "kudos"."receiver_id")
);
--> statement-breakpoint
CREATE INDEX `kudos_sender_created_idx` ON `kudos` (`sender_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `kudos_receiver_created_idx` ON `kudos` (`receiver_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `kudos_created_idx` ON `kudos` (`created_at`);--> statement-breakpoint
CREATE TABLE `reactions` (
	`id` text PRIMARY KEY NOT NULL,
	`kudo_id` text NOT NULL,
	`user_id` text NOT NULL,
	`reaction` text NOT NULL,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`kudo_id`) REFERENCES `kudos`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "reactions_reaction_ck" CHECK("reactions"."reaction" in ('clap', 'heart', 'rocket'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reactions_active_uq` ON `reactions` (`kudo_id`,`user_id`,`reaction`) WHERE "reactions"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX `reactions_kudo_idx` ON `reactions` (`kudo_id`);--> statement-breakpoint
CREATE TABLE `recaps` (
	`id` text PRIMARY KEY NOT NULL,
	`month` text NOT NULL,
	`summary` text NOT NULL,
	`generated_at` integer NOT NULL,
	`generated_by` text,
	FOREIGN KEY (`generated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recaps_month_unique` ON `recaps` (`month`);--> statement-breakpoint
CREATE TABLE `redemptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`reward_id` text NOT NULL,
	`points` integer NOT NULL,
	`status` text NOT NULL,
	`admin_note` text,
	`decided_by` text,
	`requested_at` integer NOT NULL,
	`decided_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reward_id`) REFERENCES `rewards`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decided_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "redemptions_points_ck" CHECK("redemptions"."points" > 0),
	CONSTRAINT "redemptions_status_ck" CHECK("redemptions"."status" in ('pending', 'approved', 'rejected')),
	CONSTRAINT "redemptions_decision_ck" CHECK(("redemptions"."status" = 'pending' and "redemptions"."decided_at" is null and "redemptions"."decided_by" is null) or ("redemptions"."status" <> 'pending' and "redemptions"."decided_at" is not null and "redemptions"."decided_by" is not null))
);
--> statement-breakpoint
CREATE INDEX `redemptions_user_status_idx` ON `redemptions` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `redemptions_status_idx` ON `redemptions` (`status`);--> statement-breakpoint
CREATE TABLE `rewards` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`cost` integer NOT NULL,
	`type` text NOT NULL,
	`stock` integer,
	`active` integer DEFAULT true NOT NULL,
	`label` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	CONSTRAINT "rewards_cost_ck" CHECK("rewards"."cost" > 0),
	CONSTRAINT "rewards_stock_ck" CHECK("rewards"."stock" is null or "rewards"."stock" >= 0),
	CONSTRAINT "rewards_type_ck" CHECK("rewards"."type" in ('merch', 'day_off', 'gift_card', 'cash'))
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`avatar_url` text,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	CONSTRAINT "users_role_ck" CHECK("users"."role" in ('admin', 'member'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_active_uq` ON `users` (`email`) WHERE "users"."deleted_at" is null;