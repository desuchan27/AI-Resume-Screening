CREATE TABLE IF NOT EXISTS "job_qualification" (
  "id" text PRIMARY KEY,
  "job_posting_id" text NOT NULL REFERENCES "job_posting"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "description" text,
  "weight" real NOT NULL DEFAULT 0,
  "order" real NOT NULL DEFAULT 0,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
