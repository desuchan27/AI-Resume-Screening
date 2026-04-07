ALTER TABLE "job_posting"
ADD COLUMN IF NOT EXISTS "application_form_schema" jsonb;

ALTER TABLE "job_application"
ADD COLUMN IF NOT EXISTS "application_form_responses" jsonb;