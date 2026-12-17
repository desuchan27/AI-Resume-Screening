"use server";

import { db } from "@/db/drizzle";
import { hiringBatch, jobApplication } from "@/db/schema";
import { eq, desc, sql, and, min, like } from "drizzle-orm";
import { parseClosedAtFromUrl, parseBatchUrl } from "@/lib/batch-utils";
import { z } from "zod";
import { defineAction, ActionError } from "@/server/actions/define-action";
import { noInput } from "@/schemas/common";

export type BatchWithCount = {
  id: string;
  name: string;
  jobPostingId: string | null;
  jobSlugSnapshot: string;
  jobTitleSnapshot: string;
  jobDescriptionSnapshot: string;
  closedAt: Date;
  createdAt: Date;
  applicationCount: number;
  firstApplicationDate: Date | null; // Earliest application date in batch
  interviewCount: number;
  qualifiedCount: number;
  waitlistedCount: number;
  unqualifiedCount: number;
};

const slug = z.string().trim().min(1).max(200);

// YYYY-MM-DD-<id suffix>; the suffix goes into a LIKE pattern, so only letters, digits and hyphens.
const batchKey = z.string().regex(/^\d{4}-\d{2}-\d{2}-[A-Za-z0-9-]{1,40}$/, "Not a batch link.");

function batchesWithCounts() {
  return db
      .select({
        id: hiringBatch.id,
        name: hiringBatch.name,
        jobPostingId: hiringBatch.jobPostingId,
        jobSlugSnapshot: hiringBatch.jobSlugSnapshot,
        jobTitleSnapshot: hiringBatch.jobTitleSnapshot,
        jobDescriptionSnapshot: hiringBatch.jobDescriptionSnapshot,
        closedAt: hiringBatch.closedAt,
        createdAt: hiringBatch.createdAt,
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
}

export const getAllBatches = defineAction({
  name: "getAllBatches",
  access: "ADMIN",
  input: noInput,
  handler: async (): Promise<BatchWithCount[]> => batchesWithCounts(),
});

export const getBatchesBySlug = defineAction({
  name: "getBatchesBySlug",
  access: "ADMIN",
  input: z.object({ slug }),
  handler: async ({ slug }): Promise<BatchWithCount[]> =>
    batchesWithCounts().where(eq(hiringBatch.jobSlugSnapshot, slug)),
});

export const getBatchByUrl = defineAction({
  name: "getBatchByUrl",
  access: "ADMIN",
  input: z.object({ slug, batchKey }),
  handler: async ({ slug, batchKey }) => {
    const { dateStr, suffix } = parseBatchUrl(batchKey);
    const { start, end } = parseClosedAtFromUrl(dateStr);

    // The id suffix alone could collide; together with the closing date it practically can't.
    const [batch] = await db
      .select()
      .from(hiringBatch)
      .where(
        and(
          eq(hiringBatch.jobSlugSnapshot, slug),
          sql`${hiringBatch.closedAt} >= ${start} AND ${hiringBatch.closedAt} <= ${end}`,
          like(hiringBatch.id, `%${suffix}`),
        ),
      )
      .limit(1);
    if (!batch) throw new ActionError("NOT_FOUND", "Batch not found.");

    const applications = await db.query.jobApplication.findMany({
      where: eq(jobApplication.batchId, batch.id),
      with: { aiAnalysis: true, interviews: true },
      orderBy: (app, { desc }) => [desc(app.createdAt)],
    });

    return { batch, applications };
  },
});
