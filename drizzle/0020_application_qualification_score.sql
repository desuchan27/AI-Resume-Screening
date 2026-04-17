CREATE TABLE "application_qualification_score" (
  "id" text PRIMARY KEY NOT NULL,
  "job_application_id" text NOT NULL,
  "job_qualification_id" text NOT NULL,
  "raw_score" real DEFAULT 0 NOT NULL,
  "normalized_score" real,
  "weighted_score" real,
  "evidence" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "application_qualification_score"
  ADD CONSTRAINT "application_qualification_score_job_application_id_fk"
  FOREIGN KEY ("job_application_id") REFERENCES "job_application"("id") ON DELETE cascade;

ALTER TABLE "application_qualification_score"
  ADD CONSTRAINT "application_qualification_score_job_qualification_id_fk"
  FOREIGN KEY ("job_qualification_id") REFERENCES "job_qualification"("id") ON DELETE cascade;
