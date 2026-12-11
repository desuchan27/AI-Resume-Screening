ALTER TABLE "user" RENAME COLUMN "name" TO "firstName";--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "middle_initial" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "last_name" text NOT NULL;