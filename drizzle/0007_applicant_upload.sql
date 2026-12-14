CREATE TYPE "public"."upload_kind" AS ENUM('photo', 'document');--> statement-breakpoint
CREATE TABLE "applicant_upload" (
	"key" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"kind" "upload_kind" NOT NULL,
	"file_name" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"job_application_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "applicant_upload" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "applicant_upload" ADD CONSTRAINT "applicant_upload_job_application_id_job_application_id_fk" FOREIGN KEY ("job_application_id") REFERENCES "public"."job_application"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applicant_upload_session_idx" ON "applicant_upload" USING btree ("session_id");