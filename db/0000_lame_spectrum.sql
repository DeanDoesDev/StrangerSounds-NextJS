CREATE TABLE `seats` (
	`room` text NOT NULL,
	`uid` text NOT NULL,
	`seat` integer NOT NULL,
	`pool` integer NOT NULL,
	`since` integer NOT NULL,
	`until` integer NOT NULL,
	`done` integer DEFAULT 0 NOT NULL,
	`part` text DEFAULT '{"notes":[],"preset":0}' NOT NULL,
	`rev` integer DEFAULT 0 NOT NULL,
	`lease` text NOT NULL,
	PRIMARY KEY(`room`, `seat`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_role` ON `seats` (`room`,`uid`);--> statement-breakpoint
CREATE INDEX `library` ON `seats` (`uid`,`since`);--> statement-breakpoint
CREATE INDEX `expiry` ON `seats` (`done`,`until`);