ALTER TABLE "job_posting"
ADD COLUMN IF NOT EXISTS "passing_score" real NOT NULL DEFAULT 75;

UPDATE "job_posting"
SET "passing_score" = 75
WHERE "passing_score" IS NULL;