"use server";

import { headers } from "next/headers";
import { db } from "@/db/drizzle";
import { jobPosting, jobQualifications, mandatoryCriteria, softSkills } from "@/db/schema";
import { auth } from "@/lib/auth";
import { eq } from "drizzle-orm";

export const createJob = async (
  title: string,
  description: string,
  qualifications: string[],
  mandatoryCriteriaList: string[],
  softSkillsList: string[],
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
      // 1. Create job posting
      const jobId = crypto.randomUUID();
      const [newJob] = await tx
        .insert(jobPosting)
        .values({
          id: jobId,
          title,
          description,
          status,
          deadline,
          postedAt: status === "ACTIVE" ? new Date() : null,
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

    // Update postedAt if status is changing to ACTIVE
    const updateData = {
      ...data,
      postedAt: data.status === "ACTIVE" ? new Date() : undefined,
    };

    const [updatedJob] = await db
      .update(jobPosting)
      .set(updateData)
      .where(eq(jobPosting.id, jobId))
      .returning();

    if (!updatedJob) {
      throw new Error("Job posting not found");
    }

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
