import { NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { jobPosting, jobApplication, hiringBatch } from "@/db/schema";
import { eq, isNull } from "drizzle-orm";

/**
 * MIGRATION SCRIPT: Run this ONCE after pushing the new schema.
 * 
 * This creates "Legacy Batches" for existing applications that have null batchId.
 * Under the new logic:
 * - Applications start with null batchId when job is OPEN
 * - When job is CLOSED, a batch is created and all null-batch apps are assigned to it
 * 
 * For existing data, we treat them as if the job was just closed, creating a legacy batch.
 */
export async function GET() {
  try {
    // 1. Get all jobs
    const jobs = await db.select().from(jobPosting);
    let batchesCreated = 0;
    let appsUpdated = 0;

    for (const job of jobs) {
      // Find applications for this job
      const unbatchedApps = await db
        .select({ id: jobApplication.id })
        .from(jobApplication)
        .where(eq(jobApplication.jobPostingId, job.id));
      
      // Only process if there are applications
      if (unbatchedApps.length > 0) {
        // Check if we need to create a legacy batch
        const existingBatches = await db
          .select()
          .from(hiringBatch)
          .where(eq(hiringBatch.jobPostingId, job.id));
        
        let targetBatchId = "";
        
        if (existingBatches.length > 0) {
          // Use existing batch
          targetBatchId = existingBatches[0].id;
        } else {
          // Create legacy batch with all required fields
          targetBatchId = crypto.randomUUID();
          const closedAt = job.createdAt || new Date();
          await db.insert(hiringBatch).values({
            id: targetBatchId,
            jobPostingId: job.id,
            jobSlugSnapshot: job.slug, // New field for URL routing
            name: `Legacy Batch - ${closedAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
            jobTitleSnapshot: job.title,
            jobDescriptionSnapshot: job.description,
            closedAt: closedAt, // Now required
            createdAt: job.createdAt,
          });
          batchesCreated++;
        }
        
        // Update applications that have null batchId
        await db
          .update(jobApplication)
          .set({ batchId: targetBatchId })
          .where(eq(jobApplication.jobPostingId, job.id));
        
        appsUpdated += unbatchedApps.length;
      }
    }

    return NextResponse.json({ 
      success: true, 
      message: `Migration complete. Created ${batchesCreated} batches. Updated ${appsUpdated} applications.` 
    });

  } catch (error) {
    console.error("Migration error:", error);
    return NextResponse.json({ 
      success: false, 
      error: String(error) 
    }, { status: 500 });
  }
}
