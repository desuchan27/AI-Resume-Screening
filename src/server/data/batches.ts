import "server-only";
import { cache } from "react";
import { and, desc, eq, like, min, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { hiringBatch, jobApplication } from "@/db/schema";
import type { ApplicationStatus } from "@/lib/application-status-config";
import { parseBatchUrl, parseClosedAtFromUrl } from "@/lib/batch-url";
import { requireRole } from "@/server/auth/guards";

export type BatchSummary = {
  id: string;
  jobSlugSnapshot: string;
  jobTitleSnapshot: string;
  closedAt: Date;
  applicationCount: number;
  firstApplicationDate: Date | null;
  interviewCount: number;
  qualifiedCount: number;
  waitlistedCount: number;
  unqualifiedCount: number;
};

export type BatchApplicationRow = {
  id: string;
  rank: number;
  name: string;
  email: string;
  image: string | null;
  grade: number | null;
  gradeLabel: string;
  remarks: string;
  status: ApplicationStatus;
  submittedAt: Date;
  interviewDate?: Date;
};

const slugSchema = z.string().trim().min(1).max(200);
// YYYY-MM-DD-<id suffix>; the suffix goes into a LIKE pattern, so only letters, digits and hyphens.
const batchKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}-[A-Za-z0-9-]{1,40}$/);

export const listBatches = cache(async (slug?: string): Promise<BatchSummary[]> => {
  await requireRole("ADMIN");
  const query = db
    .select({
      id: hiringBatch.id,
      jobSlugSnapshot: hiringBatch.jobSlugSnapshot,
      jobTitleSnapshot: hiringBatch.jobTitleSnapshot,
      closedAt: hiringBatch.closedAt,
      applicationCount: sql<number>`count(${jobApplication.id})::int`,
      firstApplicationDate: min(jobApplication.createdAt),
      interviewCount: sql<number>`count(case when ${jobApplication.status} = 'INTERVIEW' then 1 end)::int`,
      qualifiedCount: sql<number>`count(case when ${jobApplication.status} = 'QUALIFIED' then 1 end)::int`,
      waitlistedCount: sql<number>`count(case when ${jobApplication.status} = 'WAITLISTED' then 1 end)::int`,
      unqualifiedCount: sql<number>`count(case when ${jobApplication.status} = 'UNQUALIFIED' then 1 end)::int`,
    })
    .from(hiringBatch)
    .leftJoin(jobApplication, eq(hiringBatch.id, jobApplication.batchId))
    .groupBy(hiringBatch.id)
    .orderBy(desc(hiringBatch.closedAt))
    .$dynamic();
  if (slug === undefined) return query;
  const parsed = slugSchema.safeParse(slug);
  return parsed.success ? query.where(eq(hiringBatch.jobSlugSnapshot, parsed.data)) : [];
});

function historyGradeLabel(score: number | null): string {
  if (score === null) return "Not Analyzed";
  if (score >= 80) return "Excellent";
  if (score >= 60) return "Good";
  if (score >= 40) return "Fair";
  return "Low Relevance";
}

export const getBatch = cache(async (slug: string, batchKey: string) => {
  await requireRole("ADMIN");
  const parsedSlug = slugSchema.safeParse(slug);
  const parsedKey = batchKeySchema.safeParse(batchKey);
  if (!parsedSlug.success || !parsedKey.success) return null;

  const { dateStr, suffix } = parseBatchUrl(parsedKey.data);
  const { start, end } = parseClosedAtFromUrl(dateStr);
  // The id suffix alone could collide; together with the closing date it practically can't.
  const [batch] = await db
    .select({
      id: hiringBatch.id,
      jobTitleSnapshot: hiringBatch.jobTitleSnapshot,
      closedAt: hiringBatch.closedAt,
    })
    .from(hiringBatch)
    .where(
      and(
        eq(hiringBatch.jobSlugSnapshot, parsedSlug.data),
        sql`${hiringBatch.closedAt} >= ${start} AND ${hiringBatch.closedAt} <= ${end}`,
        like(hiringBatch.id, `%${suffix}`),
      ),
    )
    .limit(1);
  if (!batch) return null;

  const applications = await db.query.jobApplication.findMany({
    columns: {
      id: true,
      firstName: true,
      middleInitial: true,
      lastName: true,
      email: true,
      image: true,
      status: true,
      createdAt: true,
    },
    where: eq(jobApplication.batchId, batch.id),
    with: {
      aiAnalysis: { columns: { score: true, analysis: true } },
      interviews: { columns: { date: true } },
    },
    orderBy: (app, { desc }) => [desc(app.createdAt)],
  });

  const rows: BatchApplicationRow[] = applications
    .map((app) => ({
      id: app.id,
      rank: 0,
      name: `${app.firstName} ${app.middleInitial ? `${app.middleInitial}.` : ""} ${app.lastName}`,
      email: app.email,
      image: app.image,
      grade: app.aiAnalysis?.score ?? null,
      gradeLabel: historyGradeLabel(app.aiAnalysis?.score ?? null),
      remarks: app.aiAnalysis?.analysis?.substring(0, 200) || "No AI analysis available",
      status: app.status as ApplicationStatus,
      submittedAt: app.createdAt,
      interviewDate: app.interviews[0]?.date ? new Date(app.interviews[0].date) : undefined,
    }))
    .sort((a, b) => (b.grade ?? 0) - (a.grade ?? 0))
    .map((row, index) => ({ ...row, rank: index + 1 }));

  return { batch, applications: rows };
});
