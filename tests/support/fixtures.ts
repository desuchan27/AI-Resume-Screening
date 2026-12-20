import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import {
  aiAnalysis,
  hiringBatch,
  jobApplication,
  jobPosting,
  jobQualification,
  user,
} from "@/db/schema";
import type { Role } from "@/lib/roles";

const DAY_MS = 24 * 60 * 60 * 1000;

export async function insertJob(overrides: Partial<typeof jobPosting.$inferInsert> = {}) {
  const id = overrides.id ?? crypto.randomUUID();
  const [job] = await db
    .insert(jobPosting)
    .values({
      id,
      title: "Registered Nurse",
      slug: `registered-nurse-${id.slice(0, 8)}`,
      description: "Ward nursing.",
      status: "ACTIVE",
      deadline: new Date(Date.now() + 7 * DAY_MS),
      ...overrides,
    })
    .returning();
  return job;
}

export async function insertAdmin(role: Role = "ADMIN") {
  // The schema allows one OWNER (user_single_owner), so tests share it.
  if (role === "OWNER") {
    const [owner] = await db.select().from(user).where(eq(user.role, "OWNER"));
    if (owner) return owner;
  }
  const id = crypto.randomUUID();
  const [row] = await db
    .insert(user)
    .values({
      id,
      name: `Test ${role}`,
      firstName: "Test",
      lastName: role,
      email: `${role.toLowerCase()}-${id.slice(0, 8)}@example.test`,
      emailVerified: true,
      role,
    })
    .returning();
  return row;
}

export async function insertQualification(jobId: string, name: string, weight: number) {
  const [row] = await db
    .insert(jobQualification)
    .values({ id: crypto.randomUUID(), jobPostingId: jobId, name, weight })
    .returning();
  return row;
}

export async function insertApplication(
  jobId: string,
  overrides: Partial<typeof jobApplication.$inferInsert> = {},
) {
  const id = overrides.id ?? crypto.randomUUID();
  const [row] = await db
    .insert(jobApplication)
    .values({
      id,
      jobPostingId: jobId,
      firstName: "Ana",
      lastName: "Santos",
      email: `applicant-${id.slice(0, 8)}@example.test`,
      phone: "09171234567",
      ...overrides,
    })
    .returning();
  return row;
}

export async function insertAnalysis(applicationId: string, resultJson: unknown) {
  const [row] = await db
    .insert(aiAnalysis)
    .values({
      id: crypto.randomUUID(),
      jobApplicationId: applicationId,
      resultJson,
      analysis: "",
      score: 0,
    })
    .returning();
  return row;
}

export async function insertBatch(jobId: string) {
  const [row] = await db
    .insert(hiringBatch)
    .values({
      id: crypto.randomUUID(),
      jobPostingId: jobId,
      jobSlugSnapshot: "earlier-round",
      jobTitleSnapshot: "Registered Nurse",
      jobDescriptionSnapshot: "Ward nursing.",
      name: "Earlier round",
      closedAt: new Date(),
    })
    .returning();
  return row;
}
