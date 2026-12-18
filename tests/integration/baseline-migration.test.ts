import assert from "node:assert/strict";
import { test } from "vitest";
import { db } from "@/db/drizzle";
import { jobApplication } from "@/db/schema";
import { insertJob } from "../support/fixtures";

// Audit finding #3: the old migration files could not build a database the app could write to.
test("the migrations build a database that accepts an application the way a submission inserts it", async () => {
  const job = await insertJob();
  await db.insert(jobApplication).values({
    id: crypto.randomUUID(),
    jobPostingId: job.id,
    firstName: "Ana",
    lastName: "Santos",
    email: "ana@example.test",
    phone: "09171234567",
    analysisStatus: "PENDING",
    consentGivenAt: new Date(),
    consentNoticeVersion: "2026-01",
  });
  const rows = await db.select({ id: jobApplication.id }).from(jobApplication);
  assert.equal(rows.length, 1);
});
