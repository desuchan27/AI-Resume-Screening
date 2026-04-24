CREATE TABLE "application_form_group" (
	"id" text PRIMARY KEY NOT NULL,
	"job_posting_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"page_title" text,
	"order" real DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "application_form_item" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"label" text NOT NULL,
	"field_key" text NOT NULL,
	"type" text DEFAULT 'text' NOT NULL,
	"is_mandatory" boolean DEFAULT true NOT NULL,
	"description" text,
	"placeholder" text,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"allow_other" boolean DEFAULT false NOT NULL,
	"auto_fill_enabled" boolean DEFAULT false NOT NULL,
	"auto_fill_requirement_name" text,
	"order" real DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "application_form_group"
	ADD CONSTRAINT "application_form_group_job_posting_id_job_posting_id_fk"
	FOREIGN KEY ("job_posting_id") REFERENCES "public"."job_posting"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "application_form_item"
	ADD CONSTRAINT "application_form_item_group_id_application_form_group_id_fk"
	FOREIGN KEY ("group_id") REFERENCES "public"."application_form_group"("id") ON DELETE cascade ON UPDATE no action;
