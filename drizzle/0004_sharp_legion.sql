CREATE TYPE "public"."application_status" AS ENUM('PENDING', 'QUALIFIED', 'UNQUALIFIED', 'WAITLISTED', 'INTERVIEW');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('DRAFT', 'ACTIVE', 'CLOSED', 'ARCHIVED');--> statement-breakpoint
CREATE TABLE "admin_invitation" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"token" text NOT NULL,
	"role" "user_role" NOT NULL,
	"invited_by" text NOT NULL,
	"first_name" text NOT NULL,
	"middle_initial" text,
	"last_name" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "admin_invitation_email_unique" UNIQUE("email"),
	CONSTRAINT "admin_invitation_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "application_attachment" (
	"id" text PRIMARY KEY NOT NULL,
	"job_application_id" text NOT NULL,
	"job_requirement_id" text,
	"file_url" text NOT NULL,
	"file_name" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"recipient_email" text NOT NULL,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"status" text DEFAULT 'SENT' NOT NULL,
	"sent_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_template" (
	"id" text PRIMARY KEY NOT NULL,
	"status" "application_status" NOT NULL,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "email_template_status_unique" UNIQUE("status")
);
--> statement-breakpoint
CREATE TABLE "hiring_batch" (
	"id" text PRIMARY KEY NOT NULL,
	"job_posting_id" text,
	"job_slug_snapshot" text NOT NULL,
	"job_title_snapshot" text NOT NULL,
	"job_description_snapshot" text NOT NULL,
	"name" text NOT NULL,
	"closed_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_qualifications" (
	"id" text PRIMARY KEY NOT NULL,
	"job_posting_id" text NOT NULL,
	"qualification" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_requirement_preference" (
	"id" text PRIMARY KEY NOT NULL,
	"job_posting_id" text NOT NULL,
	"job_requirement_id" text NOT NULL,
	"must_have" text[],
	"must_avoid" text[],
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_requirement_preference_file" (
	"id" text PRIMARY KEY NOT NULL,
	"job_requirement_preference_id" text NOT NULL,
	"file_url" text NOT NULL,
	"file_name" text,
	"file_type" text NOT NULL,
	"ai_analysis" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mandatory_criteria" (
	"id" text PRIMARY KEY NOT NULL,
	"job_posting_id" text NOT NULL,
	"criteria" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pinned_job" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"job_posting_id" text NOT NULL,
	"pinned_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "red_flag_traits" (
	"id" text PRIMARY KEY NOT NULL,
	"job_posting_id" text NOT NULL,
	"trait" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "soft_skills" (
	"id" text PRIMARY KEY NOT NULL,
	"job_posting_id" text NOT NULL,
	"skill" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_application" DROP CONSTRAINT "job_application_job_posting_id_job_posting_id_fk";
--> statement-breakpoint
ALTER TABLE "job_posting" DROP CONSTRAINT "job_posting_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "job_requirement" DROP CONSTRAINT "job_requirement_job_posting_id_job_posting_id_fk";
--> statement-breakpoint
ALTER TABLE "job_application" ALTER COLUMN "job_posting_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "job_posting" ALTER COLUMN "description" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "batch_id" text;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "status" "application_status" DEFAULT 'PENDING' NOT NULL;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "email" text NOT NULL;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "phone" text NOT NULL;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "applicant_image" text;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "willing_to_be_assigned_in_butuan" text NOT NULL;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "willing_to_start_asap" text NOT NULL;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "why_should_we_hire_you" text NOT NULL;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "data_privacy_consent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "job_application" ADD COLUMN "resume_url" text NOT NULL;--> statement-breakpoint
ALTER TABLE "job_posting" ADD COLUMN "title" text NOT NULL;--> statement-breakpoint
ALTER TABLE "job_posting" ADD COLUMN "slug" text NOT NULL;--> statement-breakpoint
ALTER TABLE "job_posting" ADD COLUMN "status" "job_status" DEFAULT 'DRAFT' NOT NULL;--> statement-breakpoint
ALTER TABLE "job_posting" ADD COLUMN "deadline" timestamp;--> statement-breakpoint
ALTER TABLE "job_posting" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "job_requirement" ADD COLUMN "name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "job_requirement" ADD COLUMN "is_mandatory" boolean DEFAULT true;--> statement-breakpoint
ALTER TABLE "job_requirement" ADD COLUMN "accepts_multiple" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "job_requirement" ADD COLUMN "file_type" text DEFAULT 'pdf' NOT NULL;--> statement-breakpoint
ALTER TABLE "job_requirement" ADD COLUMN "order" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_invitation" ADD CONSTRAINT "admin_invitation_invited_by_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_attachment" ADD CONSTRAINT "application_attachment_job_application_id_job_application_id_fk" FOREIGN KEY ("job_application_id") REFERENCES "public"."job_application"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_attachment" ADD CONSTRAINT "application_attachment_job_requirement_id_job_requirement_id_fk" FOREIGN KEY ("job_requirement_id") REFERENCES "public"."job_requirement"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_batch" ADD CONSTRAINT "hiring_batch_job_posting_id_job_posting_id_fk" FOREIGN KEY ("job_posting_id") REFERENCES "public"."job_posting"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_qualifications" ADD CONSTRAINT "job_qualifications_job_posting_id_job_posting_id_fk" FOREIGN KEY ("job_posting_id") REFERENCES "public"."job_posting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_requirement_preference" ADD CONSTRAINT "job_requirement_preference_job_posting_id_job_posting_id_fk" FOREIGN KEY ("job_posting_id") REFERENCES "public"."job_posting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_requirement_preference" ADD CONSTRAINT "job_requirement_preference_job_requirement_id_job_requirement_id_fk" FOREIGN KEY ("job_requirement_id") REFERENCES "public"."job_requirement"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_requirement_preference_file" ADD CONSTRAINT "job_requirement_preference_file_job_requirement_preference_id_job_requirement_preference_id_fk" FOREIGN KEY ("job_requirement_preference_id") REFERENCES "public"."job_requirement_preference"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mandatory_criteria" ADD CONSTRAINT "mandatory_criteria_job_posting_id_job_posting_id_fk" FOREIGN KEY ("job_posting_id") REFERENCES "public"."job_posting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pinned_job" ADD CONSTRAINT "pinned_job_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pinned_job" ADD CONSTRAINT "pinned_job_job_posting_id_job_posting_id_fk" FOREIGN KEY ("job_posting_id") REFERENCES "public"."job_posting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "red_flag_traits" ADD CONSTRAINT "red_flag_traits_job_posting_id_job_posting_id_fk" FOREIGN KEY ("job_posting_id") REFERENCES "public"."job_posting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "soft_skills" ADD CONSTRAINT "soft_skills_job_posting_id_job_posting_id_fk" FOREIGN KEY ("job_posting_id") REFERENCES "public"."job_posting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_application" ADD CONSTRAINT "job_application_batch_id_hiring_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."hiring_batch"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_application" ADD CONSTRAINT "job_application_job_posting_id_job_posting_id_fk" FOREIGN KEY ("job_posting_id") REFERENCES "public"."job_posting"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_posting" ADD CONSTRAINT "job_posting_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_posting" DROP COLUMN "position";--> statement-breakpoint
ALTER TABLE "job_posting" DROP COLUMN "is_open";--> statement-breakpoint
ALTER TABLE "job_posting" DROP COLUMN "user_id";--> statement-breakpoint
ALTER TABLE "job_requirement" DROP COLUMN "job_posting_id";--> statement-breakpoint
ALTER TABLE "job_requirement" DROP COLUMN "requirement";--> statement-breakpoint
ALTER TABLE "job_posting" ADD CONSTRAINT "job_posting_slug_unique" UNIQUE("slug");