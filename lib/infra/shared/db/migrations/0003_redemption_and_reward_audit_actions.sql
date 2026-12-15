PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`at` integer NOT NULL,
	`actor_id` text,
	`action` text NOT NULL,
	`target_id` text,
	`outcome` text NOT NULL,
	`ip_hash` text,
	CONSTRAINT "audit_log_action_ck" CHECK("__new_audit_log"."action" in ('kudo.give', 'kudo.react', 'allowance.set', 'session.login', 'session.logout', 'demo.reset', 'redemption.request', 'redemption.approve', 'redemption.reject', 'reward.create', 'reward.update', 'reward.deactivate', 'reward.delete'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_log`("id", "at", "actor_id", "action", "target_id", "outcome", "ip_hash") SELECT "id", "at", "actor_id", "action", "target_id", "outcome", "ip_hash" FROM `audit_log`;--> statement-breakpoint
DROP TABLE `audit_log`;--> statement-breakpoint
ALTER TABLE `__new_audit_log` RENAME TO `audit_log`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_log_at_idx` ON `audit_log` (`at`);