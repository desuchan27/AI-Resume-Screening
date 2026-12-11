ALTER TABLE "job_requirement"
ADD COLUMN IF NOT EXISTS "file_types" jsonb DEFAULT '["pdf"]'::jsonb NOT NULL;

UPDATE "job_requirement"
SET "file_types" =
  CASE
    WHEN "file_type" = 'image' THEN '["image"]'::jsonb
    ELSE '["pdf"]'::jsonb
  END
WHERE "file_types" IS NULL
  OR jsonb_typeof("file_types") <> 'array'
  OR jsonb_array_length("file_types") = 0;