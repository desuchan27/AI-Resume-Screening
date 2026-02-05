"use server";

import { db } from "@/db/drizzle";
import { hiringBatch, jobApplication } from "@/db/schema";
import { eq, desc, sql, and, min } from "drizzle-orm";
import { parseClosedAtFromUrl } from "@/lib/batch-utils";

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
 * Get a single batch by ID (used for unique routing)
 */
export async function getBatchById(id: string) {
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
    console.error("Error fetching batch:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to fetch batch",
    };
  }
}

/**
 * Get a single batch by slug and closedAt date
 * @deprecated Use getBatchById instead
 */
export async function getBatchBySlugAndDate(slug: string, closedAtStr: string) {
  try {
    const { start, end } = parseClosedAtFromUrl(closedAtStr);
    
    // Find batch with matching slug and closedAt date
    const [batch] = await db
      .select()
      .from(hiringBatch)
      .where(
        and(
          eq(hiringBatch.jobSlugSnapshot, slug),
          sql`${hiringBatch.closedAt} >= ${start} AND ${hiringBatch.closedAt} <= ${end}`
        )
      )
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
