"use server";

import { db } from "@/db/drizzle";
import { hiringBatch, jobApplication } from "@/db/schema";
import { eq, desc, sql, and, min, like } from "drizzle-orm";
import { parseClosedAtFromUrl, parseBatchUrl } from "@/lib/batch-utils";
import { requireRole } from "@/server/auth/guards";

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

/**
 * Get all batches, sorted by date (newest first)
 */
export async function getAllBatches(): Promise<{ success: boolean; batches?: BatchWithCount[]; message?: string }> {
  await requireRole("ADMIN");

  try {
    const batches = await db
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
      .orderBy(desc(hiringBatch.closedAt));

    return { success: true, batches };
  } catch (error) {
    console.error("Error fetching batches:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to fetch batches",
    };
  }
}

/**
 * Get a single batch by ID
 */
export async function getBatchById(id: string) {
     await requireRole("ADMIN");

    // ... existing implementation ...
     try {
    const [batch] = await db
      .select()
      .from(hiringBatch)
      .where(eq(hiringBatch.id, id))
      .limit(1);

    if (!batch) {
        return { success: false, message: "Batch not found" };
    }
     // Get applications for this batch
    const applications = await db.query.jobApplication.findMany({
      where: eq(jobApplication.batchId, batch.id),
      with: {
        aiAnalysis: true,
      },
      orderBy: (app, { desc }) => [desc(app.createdAt)],
    });

    return { success: true, batch, applications };
     } catch (error) {
         return { success: false, message: String(error) };
     }
}

/**
 * Get a single batch by Composite URL (Date + Suffix)
 */
export async function getBatchByUrl(slug: string, urlParam: string) {
  await requireRole("ADMIN");

  try {
    const { dateStr, suffix } = parseBatchUrl(urlParam);
    const { start, end } = parseClosedAtFromUrl(dateStr);
    
    // Find batch with matching slug and closedAt date, AND id ending with suffix
    const batches = await db
      .select()
      .from(hiringBatch)
      .where(
        and(
          eq(hiringBatch.jobSlugSnapshot, slug),
          sql`${hiringBatch.closedAt} >= ${start} AND ${hiringBatch.closedAt} <= ${end}`,
          like(hiringBatch.id, `%${suffix}`) // Check suffix
        )
      );
      
    // There might be collision on suffix (1/16^3 chance), strictly we should rely on suffix being unique enough contextually
    // With Date + Suffix, collision is near impossible.
    
    const batch = batches[0];

    if (!batch) {
      return { success: false, message: "Batch not found" };
    }

    // Get applications for this batch
    const applications = await db.query.jobApplication.findMany({
      where: eq(jobApplication.batchId, batch.id),
      with: {
        aiAnalysis: true,
        interviews: true,
      },
      orderBy: (app, { desc }) => [desc(app.createdAt)],
    });

    return { success: true, batch, applications };
  } catch (error) {
    console.error("Error fetching batch:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to fetch batch",
    };
  }
}

/**
 * Get all batches for a specific job slug
 */
export async function getBatchesBySlug(slug: string): Promise<{ success: boolean; batches?: BatchWithCount[]; message?: string }> {
  await requireRole("ADMIN");

  try {
    const batches = await db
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
      .where(eq(hiringBatch.jobSlugSnapshot, slug))
      .groupBy(hiringBatch.id)
      .orderBy(desc(hiringBatch.closedAt));

    return { success: true, batches };
  } catch (error) {
    console.error("Error fetching batches by slug:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to fetch batches",
    };
  }
}
