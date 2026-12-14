CREATE TYPE "public"."analysis_status" AS ENUM('PENDING', 'COMPLETED', 'FAILED');--> statement-breakpoint
CREATE TABLE "email_verification" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"job_posting_id" text NOT NULL,
	"code_hash" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_verification" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "analysis_status" "analysis_status" DEFAULT 'PENDING' NOT NULL;--> statement-breakpoint
UPDATE "job_application" SET "analysis_status" = CASE WHEN EXISTS (SELECT 1 FROM "ai_analysis" WHERE "ai_analysis"."job_application_id" = "job_application"."id") THEN 'COMPLETED'::"analysis_status" ELSE 'FAILED'::"analysis_status" END;--> statement-breakpoint
ALTER TABLE "email_verification" ADD CONSTRAINT "email_verification_job_posting_id_job_posting_id_fk" FOREIGN KEY ("job_posting_id") REFERENCES "public"."job_posting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "job_application_current_email_uniq" ON "job_application" USING btree ("job_posting_id",lower("email")) WHERE "job_application"."batch_id" is null;