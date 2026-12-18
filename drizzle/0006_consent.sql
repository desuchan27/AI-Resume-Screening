ALTER TABLE "job_application" ADD COLUMN "consent_given_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "consent_notice_version" text;