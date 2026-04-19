ALTER TABLE "job_posting"
ADD COLUMN "ai_prompt_templates" jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "job_posting"
ADD COLUMN "ai_active_prompt_template_id" text;
