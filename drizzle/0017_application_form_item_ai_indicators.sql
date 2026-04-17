ALTER TABLE "application_form_item"
ADD COLUMN IF NOT EXISTS "ai_indicators" jsonb DEFAULT '[]'::jsonb NOT NULL;
