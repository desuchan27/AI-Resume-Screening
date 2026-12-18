import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { count, eq } from "drizzle-orm";
import { test, vi } from "vitest";
import { db } from "@/db/drizzle";
import {
  applicationAttachment,
  applicationQualificationScore,
  jobApplication,
  jobPosting,
  jobRequirement,
  user,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { createFirstOwner, deleteAdminAccount } from "@/server/services/admin-accounts";
import {
  insertAdmin,
  insertApplication,
  insertJob,
  insertQualification,
} from "../support/fixtures";

// The four findings the audit kit proved against a throwaway database (verification log #1, #2, #3, #11).
// #3 (migrations build a usable database) is tests/integration/baseline-migration.test.ts.

async function userCount() {
  const [{ total }] = await db.select({ total: count() }).from(user);
  return total;
}

test("#1: public sign-up is refused and creates no account, whatever role the body asks for", async () => {
  const before = await userCount();
  const response = await auth.handler(
    new Request("http://localhost:3001/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3001" },
      body: JSON.stringify({
        email: "intruder@example.test",
        password: "a-long-enough-password",
        name: "Intruder",
        role: "SUPERADMIN",
      }),
    }),
  );
  assert.ok(response.status >= 400, `sign-up answered ${response.status}`);
  assert.equal(await userCount(), before);
});

test("#2: no route can run a data migration", () => {
  const routes = (function walk(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
    );
  })(path.resolve("src/app"));
  const migrationRoutes = routes.filter((file) => /migrat/i.test(file));
  assert.deepEqual(migrationRoutes, []);
});

test("#11: deleting an admin keeps their jobs, applications, files and scores", async () => {
  const admin = await insertAdmin("ADMIN");
  const job = await insertJob({ createdBy: admin.id });
  const qualification = await insertQualification(job.id, "Education", 100);
  const [requirement] = await db
    .insert(jobRequirement)
    .values({ id: crypto.randomUUID(), jobPostingId: job.id, name: "Resume" })
    .returning();
  const application = await insertApplication(job.id);
  await db.insert(applicationAttachment).values({
    id: crypto.randomUUID(),
    jobApplicationId: application.id,
    jobRequirementId: requirement.id,
    fileUrl: "https://testapp.ufs.sh/f/resume-key",
    fileKey: "resume-key",
  });
  await db.insert(applicationQualificationScore).values({
    id: crypto.randomUUID(),
    jobApplicationId: application.id,
    jobQualificationId: qualification.id,
    rawScore: 80,
  });

  await deleteAdminAccount(admin.id);

  const [kept] = await db.select().from(jobPosting).where(eq(jobPosting.id, job.id));
  assert.equal(kept.createdBy, null);
  const remaining = await Promise.all([
    db.select().from(jobApplication).where(eq(jobApplication.id, application.id)),
    db
      .select()
      .from(applicationAttachment)
      .where(eq(applicationAttachment.jobApplicationId, application.id)),
    db
      .select()
      .from(applicationQualificationScore)
      .where(eq(applicationQualificationScore.jobApplicationId, application.id)),
  ]);
  assert.deepEqual(
    remaining.map((rows) => rows.length),
    [1, 1, 1],
  );
  assert.equal((await db.select().from(user).where(eq(user.id, admin.id))).length, 0);
});

test("first-run setup creates exactly one owner even when two requests race", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await db.delete(user);
  const owner = (email: string) =>
    createFirstOwner({
      email,
      firstName: "First",
      middleInitial: null,
      lastName: "Owner",
      password: "a-long-enough-password-1",
    });

  const results = await Promise.allSettled([owner("one@example.test"), owner("two@example.test")]);

  assert.deepEqual(results.map((result) => result.status).sort(), ["fulfilled", "rejected"]);
  const owners = await db.select({ role: user.role }).from(user);
  assert.deepEqual(owners, [{ role: "OWNER" }]);
});
