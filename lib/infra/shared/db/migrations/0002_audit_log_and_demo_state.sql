CREATE TABLE `audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`at` integer NOT NULL,
	`actor_id` text,
	`action` text NOT NULL,
	`target_id` text,
	`outcome` text NOT NULL,
	`ip_hash` text,
	CONSTRAINT "audit_log_action_ck" CHECK("audit_log"."action" in ('kudo.give', 'kudo.react', 'allowance.set', 'session.login', 'session.logout', 'demo.reset'))
);
--> statement-breakpoint
CREATE INDEX `audit_log_at_idx` ON `audit_log` (`at`);--> statement-breakpoint
CREATE TABLE `demo_state` (
	`id` integer PRIMARY KEY NOT NULL,
	`last_reset_at` integer NOT NULL,
	CONSTRAINT "demo_state_single_row_ck" CHECK("demo_state"."id" = 1)
);
