"use server";

import { headers } from "next/headers";
import { db } from "@/db/drizzle";
import { jobPosting, jobQualifications, mandatoryCriteria, softSkills, redFlagTraits, jobRequirementPreference, jobRequirementPreferenceFile, hiringBatch, jobApplication } from "@/db/schema";
import { auth } from "@/lib/auth";
import { eq, like, and, isNull } from "drizzle-orm";
import { generateSlug, generateUniqueSlug } from "@/lib/utils";

export const createJob = async (
  title: string,
  description: string,
  qualifications: string[],
  mandatoryCriteriaList: string[],
  softSkillsList: string[],
  redFlagTraitsList: string[],
  postingRequirements: { requirementId: string; mustHave?: string[]; mustAvoid?: string[]; referenceFiles?: { url: string; name: string; type: "image" | "pdf"; analysis?: any }[] }[] = [],
  deadline: Date | null,
  status: "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED" = "DRAFT"
) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in to create a job");
    }

    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can create job postings");
    }

    // Use transaction to ensure all-or-nothing operation
    const result = await db.transaction(async (tx) => {
      // 1. Generate unique slug from title
      const baseSlug = generateSlug(title);
      
      // Check for existing slugs with similar pattern
      const existingJobs = await tx
        .select({ slug: jobPosting.slug })
        .from(jobPosting)
        .where(like(jobPosting.slug, `${baseSlug}%`));
      
      const existingSlugs = existingJobs.map(job => job.slug);
      const uniqueSlug = generateUniqueSlug(baseSlug, existingSlugs);

      // 2. Create job posting
      const jobId = crypto.randomUUID();
      const [newJob] = await tx
        .insert(jobPosting)
        .values({
          id: jobId,
          title,
          slug: uniqueSlug,
          description,
          status,
          deadline,
          createdBy: session.user.id,
        })
        .returning();

      // 2. Insert qualifications
      if (qualifications.length > 0) {
        await tx.insert(jobQualifications).values(
          qualifications.map((qual) => ({
            id: crypto.randomUUID(),
            jobPostingId: jobId,
            qualification: qual,
          }))
        );
      }

      // 3. Insert mandatory criteria
      if (mandatoryCriteriaList.length > 0) {
        await tx.insert(mandatoryCriteria).values(
          mandatoryCriteriaList.map((criteria) => ({
            id: crypto.randomUUID(),
            jobPostingId: jobId,
            criteria: criteria,
          }))
        );
      }

      // 4. Insert soft skills
      if (softSkillsList.length > 0) {
        await tx.insert(softSkills).values(
          softSkillsList.map((skill) => ({
            id: crypto.randomUUID(),
            jobPostingId: jobId,
            skill: skill,
          }))
        );
      }

      // 5. Insert red flag traits
      if (redFlagTraitsList.length > 0) {
        await tx.insert(redFlagTraits).values(
          redFlagTraitsList.map((trait) => ({
            id: crypto.randomUUID(),
            jobPostingId: jobId,
            trait: trait,
          }))
        );
      }
      

      // 6. Insert posting requirements (preferences)
      if (postingRequirements.length > 0) {
        for (const req of postingRequirements) {
          const prefId = crypto.randomUUID();
          await tx.insert(jobRequirementPreference).values({
            id: prefId,
            jobPostingId: jobId,
            jobRequirementId: req.requirementId,
            mustHave: req.mustHave || [],
            mustAvoid: req.mustAvoid || [],
          });

          if (req.referenceFiles && req.referenceFiles.length > 0) {
            await tx.insert(jobRequirementPreferenceFile).values(
              req.referenceFiles.map((file) => ({
                id: crypto.randomUUID(),
                jobRequirementPreferenceId: prefId,
                fileUrl: file.url,
                fileName: file.name,
                fileType: file.type,
                aiAnalysis: file.analysis,
              }))
            );
          }
        }
      }

      // Note: Batches are created when the job is CLOSED, not when ACTIVE
      // Applications submitted while job is ACTIVE have null batchId

      return newJob;
    });

    return { success: true, job: result };
  } catch (error) {
    console.error("Error creating job:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to create job posting. Please try again.",
    };
  }
};

export const updateJob = async (
  jobId: string,
  data: {
    title?: string;
    description?: string;
    qualifications?: string[];
    mandatoryCriteria?: string[];
    softSkills?: string[];
    redFlagTraits?: string[];
    postingRequirements?: { requirementId: string; mustHave?: string[]; mustAvoid?: string[]; referenceFiles?: { url: string; name: string; type: "image" | "pdf"; analysis?: any }[] }[];
    deadline?: Date | null;
    status?: "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED";
  }
) => {
  try {
    // Check if user is authenticated
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in to update a job");
    }

    // Check if user is admin or superadmin
    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can update job postings");
    }

    // Use transaction to ensure all-or-nothing operation
    const updatedJob = await db.transaction(async (tx) => {
      // 0. Get current job to check status change
      const [currentJob] = await tx
        .select()
        .from(jobPosting)
        .where(eq(jobPosting.id, jobId))
        .limit(1);

      if (!currentJob) {
        throw new Error("Job posting not found");
      }

      // 1. Update job posting
      const [job] = await tx
        .update(jobPosting)
        .set({
          ...data,
          status: data.status,
        })
        .where(eq(jobPosting.id, jobId))
        .returning();

      // Handle Batch Logic on Status Change
      if (data.status && data.status !== currentJob.status) {
        // Closing: Create batch, assign all unbatched applications, mark PENDING as FAILED
        if (data.status === "CLOSED") {
          const closedAt = new Date();
          
          // Auto-update deadline to today if deadline is in the future
          const currentDeadline = data.deadline || currentJob.deadline;
          if (currentDeadline && new Date(currentDeadline) > closedAt) {
            await tx
              .update(jobPosting)
              .set({ deadline: closedAt })
              .where(eq(jobPosting.id, jobId));
          }

          // 1. Create a new batch for this closing
          const newBatchId = crypto.randomUUID();
          await tx.insert(hiringBatch).values({
            id: newBatchId,
            jobPostingId: jobId,
            jobSlugSnapshot: currentJob.slug, // For URL routing even if job is deleted
            name: `Batch - ${closedAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
            jobTitleSnapshot: data.title || currentJob.title,
            jobDescriptionSnapshot: data.description || currentJob.description,
            closedAt: closedAt,
          });

          // 2. Assign all applications with null batchId to this new batch
          await tx
            .update(jobApplication)
            .set({ batchId: newBatchId })
            .where(
              and(
                eq(jobApplication.jobPostingId, jobId),
                isNull(jobApplication.batchId)
              )
            );

          // 3. Mark all PENDING applications as UNQUALIFIED
          await tx
            .update(jobApplication)
            .set({ status: "UNQUALIFIED" })
            .where(
              and(
                eq(jobApplication.jobPostingId, jobId),
                eq(jobApplication.status, "PENDING")
              )
            );
        }
        // Archiving: No special batch handling needed (batches are created on CLOSED)
        // Activating: No batch creation needed - applications start unbatched
      }

      // 2. Update qualifications
      if (data.qualifications) {
        await tx.delete(jobQualifications).where(eq(jobQualifications.jobPostingId, jobId));
        if (data.qualifications.length > 0) {
          await tx.insert(jobQualifications).values(
            data.qualifications.map((qual) => ({
              id: crypto.randomUUID(),
              jobPostingId: jobId,
              qualification: qual,
            }))
          );
        }
      }

      // 3. Update mandatory criteria
      if (data.mandatoryCriteria) {
        await tx.delete(mandatoryCriteria).where(eq(mandatoryCriteria.jobPostingId, jobId));
        if (data.mandatoryCriteria.length > 0) {
          await tx.insert(mandatoryCriteria).values(
            data.mandatoryCriteria.map((criteria) => ({
              id: crypto.randomUUID(),
              jobPostingId: jobId,
              criteria: criteria,
            }))
          );
        }
      }

      // 4. Update soft skills
      if (data.softSkills) {
        await tx.delete(softSkills).where(eq(softSkills.jobPostingId, jobId));
        if (data.softSkills.length > 0) {
          await tx.insert(softSkills).values(
            data.softSkills.map((skill) => ({
              id: crypto.randomUUID(),
              jobPostingId: jobId,
              skill: skill,
            }))
          );
        }
      }

      // 5. Update red flag traits
      if (data.redFlagTraits) {
        await tx.delete(redFlagTraits).where(eq(redFlagTraits.jobPostingId, jobId));
        if (data.redFlagTraits.length > 0) {
          await tx.insert(redFlagTraits).values(
            data.redFlagTraits.map((trait) => ({
              id: crypto.randomUUID(),
              jobPostingId: jobId,
              trait: trait,
            }))
          );
        }
      }

      // 6. Update posting requirements
      if (data.postingRequirements) {
        // Delete existing preferences (cascade will delete files)
        await tx.delete(jobRequirementPreference).where(eq(jobRequirementPreference.jobPostingId, jobId));
        
        if (data.postingRequirements.length > 0) {
          for (const req of data.postingRequirements) {
            const prefId = crypto.randomUUID();
            await tx.insert(jobRequirementPreference).values({
              id: prefId,
              jobPostingId: jobId,
              jobRequirementId: req.requirementId,
              mustHave: req.mustHave || [],
              mustAvoid: req.mustAvoid || [],
            });
  
            if (req.referenceFiles && req.referenceFiles.length > 0) {
              await tx.insert(jobRequirementPreferenceFile).values(
                req.referenceFiles.map((file) => ({
                  id: crypto.randomUUID(),
                  jobRequirementPreferenceId: prefId,
                  fileUrl: file.url,
                  fileName: file.name,
                  fileType: file.type,
                  aiAnalysis: file.analysis,
                }))
              );
            }
          }
        }
      }

      return job;
    });

    return { success: true, job: updatedJob };
  } catch (error) {
    console.error("Error updating job:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to update job posting. Please try again.",
    };
  }
};

export const getJobs = async () => {
  try {
    // Get all job postings with creator information and application counts
    const jobs = await db.query.jobPosting.findMany({
      with: {
        creator: {
          columns: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
        applications: {
          columns: {
            id: true,
            batchId: true,
          },
        },
        batches: {
          orderBy: (batch, { desc }) => [desc(batch.closedAt)],
          limit: 1,
          columns: {
            closedAt: true,
            jobSlugSnapshot: true,
            id: true,
          }
        },
      },
      orderBy: (jobPosting, { desc }) => [desc(jobPosting.updatedAt)],
    });

    const jobsWithCount = jobs.map((job) => ({
      id: job.id,
      title: job.title,
      slug: job.slug,
      description: job.description,
      status: job.status,
      deadline: job.deadline,
      createdBy: job.createdBy,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      // Only count current applicants (batchId is null)
      applicationCount: job.applications.filter(app => app.batchId === null).length,
      updatedBy: job.creator
        ? `${job.creator.firstName} ${job.creator.lastName}`
        : "Unknown",
      latestBatchClosedAt: job.batches[0]?.closedAt || null,
      latestBatchSlug: job.batches[0]?.jobSlugSnapshot || null,
      latestBatchId: job.batches[0]?.id || null,
    }));

    return { success: true, jobs: jobsWithCount };
  } catch (error) {
    console.error("Error fetching jobs:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch job postings. Please try again.",
    };
  }
};

export const getJobBySlug = async (slug: string) => {
  try {
    // Get job posting by slug
    const [job] = await db
      .select()
      .from(jobPosting)
      .where(eq(jobPosting.slug, slug))
      .limit(1);

    if (!job) {
      return { success: false, message: "Job not found" };
    }

    // Get qualifications
    const qualifications = await db
      .select()
      .from(jobQualifications)
      .where(eq(jobQualifications.jobPostingId, job.id));

    // Get mandatory criteria
    const criteria = await db
      .select()
      .from(mandatoryCriteria)
      .where(eq(mandatoryCriteria.jobPostingId, job.id));

    // Get soft skills
    const skills = await db
      .select()
      .from(softSkills)
      .where(eq(softSkills.jobPostingId, job.id));

    // Get red flag traits
    const redFlags = await db
      .select()
      .from(redFlagTraits)
      .where(eq(redFlagTraits.jobPostingId, job.id));

    // Get posting requirements (preferences)
    const preferences = await db
      .select()
      .from(jobRequirementPreference)
      .where(eq(jobRequirementPreference.jobPostingId, job.id));

    const requirementsWithFiles = await Promise.all(
      preferences.map(async (pref) => {
        const files = await db
          .select()
          .from(jobRequirementPreferenceFile)
          .where(eq(jobRequirementPreferenceFile.jobRequirementPreferenceId, pref.id));
        
        return {
          requirementId: pref.jobRequirementId,
          mustHave: pref.mustHave,
          mustAvoid: pref.mustAvoid,
          referenceFiles: files.map(f => ({
            url: f.fileUrl,
            name: f.fileName || "",
            type: f.fileType as "image" | "pdf",
            analysis: f.aiAnalysis
          }))
        };
      })
    );

    return {
      success: true,
      job: {
        ...job,
        qualifications: qualifications.map(q => q.qualification),
        mandatoryCriteria: criteria.map(c => c.criteria),
        softSkills: skills.map(s => s.skill),
        redFlagTraits: redFlags.map(r => r.trait),
        postingRequirements: requirementsWithFiles,
      },
    };
  } catch (error) {
    console.error("Error fetching job:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch job posting. Please try again.",
    };
  }
};

export const deleteJob = async (jobId: string) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in to delete a job");
    }

    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can delete job postings");
    }

    // Use transaction to ensure all-or-nothing operation
    await db.transaction(async (tx) => {
      // Delete related data first (foreign key constraints)
      await tx.delete(jobQualifications).where(eq(jobQualifications.jobPostingId, jobId));
      await tx.delete(mandatoryCriteria).where(eq(mandatoryCriteria.jobPostingId, jobId));
      await tx.delete(softSkills).where(eq(softSkills.jobPostingId, jobId));
      await tx.delete(redFlagTraits).where(eq(redFlagTraits.jobPostingId, jobId));
      await tx.delete(jobRequirementPreference).where(eq(jobRequirementPreference.jobPostingId, jobId));
      
      // Finally delete the job posting itself
      await tx.delete(jobPosting).where(eq(jobPosting.id, jobId));
    });

    return { success: true, message: "Job deleted successfully" };
  } catch (error) {
    console.error("Error deleting job:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to delete job",
    };
  }
};

// ========== PIN/UNPIN JOBS ==========

import { pinnedJob } from "@/db/schema";

export async function pinJob(jobId: string): Promise<{
  success: boolean;
  message?: string;
}> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return { success: false, message: "Unauthorized" };
    }

    // Check if already pinned
    const existing = await db.query.pinnedJob.findFirst({
      where: and(
        eq(pinnedJob.userId, session.user.id),
        eq(pinnedJob.jobPostingId, jobId)
      ),
    });

    if (existing) {
      return { success: true, message: "Job already pinned" };
    }

    await db.insert(pinnedJob).values({
      id: crypto.randomUUID(),
      userId: session.user.id,
      jobPostingId: jobId,
    });

    return { success: true, message: "Job pinned successfully" };
  } catch (error) {
    console.error("Error pinning job:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to pin job.",
    };
  }
}

export async function unpinJob(jobId: string): Promise<{
  success: boolean;
  message?: string;
}> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return { success: false, message: "Unauthorized" };
    }

    await db
      .delete(pinnedJob)
      .where(
        and(
          eq(pinnedJob.userId, session.user.id),
          eq(pinnedJob.jobPostingId, jobId)
        )
      );

    return { success: true, message: "Job unpinned successfully" };
  } catch (error) {
    console.error("Error unpinning job:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to unpin job.",
    };
  }
}
