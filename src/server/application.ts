"use server";

import { db } from "@/db/drizzle";
import { jobApplication, aiAnalysis, applicationAttachment, jobRequirement } from "@/db/schema";
import { eq, desc } from "drizzle-orm";

export const getApplicationsByJobId = async (jobPostingId: string) => {
  try {
    // Fetch applications with left join to aiAnalysis
    // Explicitly select columns to avoid issues with schema mismatches
    const results = await db
      .select({
        id: jobApplication.id,
        firstName: jobApplication.firstName,
        middleInitial: jobApplication.middleInitial,
        lastName: jobApplication.lastName,
        email: jobApplication.email,
        status: jobApplication.status,
        applicantImage: jobApplication.applicantImage,
        createdAt: jobApplication.createdAt,
        analysisScore: aiAnalysis.score,
        analysisText: aiAnalysis.analysis,
      })
      .from(jobApplication)
      .leftJoin(aiAnalysis, eq(aiAnalysis.jobApplicationId, jobApplication.id))
      .where(eq(jobApplication.jobPostingId, jobPostingId))
      .orderBy(desc(jobApplication.createdAt));

    // Transform applications to include ranking and formatted data
    const applicationsWithRanking = results
      .map((row, index) => {
        const score = row.analysisScore || null;
        
        // Determine grade label based on score
        let gradeLabel = "Not scored";
        if (score !== null) {
          if (score >= 90) gradeLabel = "Excellent";
          else if (score >= 80) gradeLabel = "Strong Alignment";
          else if (score >= 70) gradeLabel = "Qualified";
          else if (score >= 60) gradeLabel = "Conditional";
          else gradeLabel = "Low Relevance";
        }

        return {
          id: row.id,
          rank: index + 1, // Will be re-ranked after sorting by score
          name: `${row.firstName} ${row.lastName}`,
          email: row.email,
          image: row.applicantImage,
          grade: score,
          gradeLabel,
          remarks: row.analysisText || "No AI analysis available yet",
          status: row.status,
          submittedAt: row.createdAt,
        };
      })
      // Sort by score (highest first), then by submission date
      .sort((a, b) => {
        if (a.grade === null && b.grade === null) {
          return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
        }
        if (a.grade === null) return 1;
        if (b.grade === null) return -1;
        return b.grade - a.grade;
      })
      // Re-assign ranks after sorting
      .map((app, index) => ({
        ...app,
        rank: index + 1,
      }));

    return { success: true, applications: applicationsWithRanking };
  } catch (error) {
    console.error("Error fetching applications:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch applications. Please try again.",
    };
  }
};

export const updateApplicationStatus = async (
  applicationId: string,
  status: "PENDING" | "QUALIFIED" | "UNQUALIFIED" | "WAITLISTED" | "INTERVIEW",
  revalidatePath?: string
) => {
  "use server";
  
  try {
    const [updatedApplication] = await db
      .update(jobApplication)
      .set({ status })
      .where(eq(jobApplication.id, applicationId))
      .returning();

    if (!updatedApplication) {
      throw new Error("Application not found");
    }

    // Revalidate the path if provided
    if (revalidatePath) {
      const { revalidatePath: revalidate } = await import("next/cache");
      revalidate(revalidatePath);
    }

    return { success: true, application: updatedApplication };
  } catch (error) {
    console.error("Error updating application status:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to update application status. Please try again.",
    };
  }
};

export const getApplicationById = async (applicationId: string) => {
  try {
    // Fetch single application with AI analysis
    const result = await db
      .select({
        // Application fields
        id: jobApplication.id,
        jobPostingId: jobApplication.jobPostingId,
        status: jobApplication.status,
        firstName: jobApplication.firstName,
        middleInitial: jobApplication.middleInitial,
        lastName: jobApplication.lastName,
        email: jobApplication.email,
        phone: jobApplication.phone,
        applicantImage: jobApplication.applicantImage,
        willingToBeAssignedInButuan: jobApplication.willingToBeAssignedInButuan,
        willingToStartASAP: jobApplication.willingToStartASAP,
        whyShouldWeHireYou: jobApplication.whyShouldWeHireYou,
        dataPrivacyConsent: jobApplication.dataPrivacyConsent,
        resumeUrl: jobApplication.resumeUrl,
        createdAt: jobApplication.createdAt,
        updatedAt: jobApplication.updatedAt,
        // AI Analysis fields
        analysisScore: aiAnalysis.score,
        analysisText: aiAnalysis.analysis,
        analysisResultJson: aiAnalysis.resultJson,
      })
      .from(jobApplication)
      .leftJoin(aiAnalysis, eq(aiAnalysis.jobApplicationId, jobApplication.id))
      .where(eq(jobApplication.id, applicationId))
      .limit(1);

    if (result.length === 0) {
      return {
        success: false,
        message: "Application not found",
      };
    }

    const app = result[0];
    const score = app.analysisScore || null;

    // Determine grade label based on score
    let gradeLabel = "Not scored";
    if (score !== null) {
      if (score >= 90) gradeLabel = "Excellent";
      else if (score >= 80) gradeLabel = "Strong Alignment";
      else if (score >= 70) gradeLabel = "Qualified";
      else if (score >= 60) gradeLabel = "Conditional";
      else gradeLabel = "Low Relevance";
    }

    // Fetch all attachments for this application
    const attachments = await db
      .select({
        id: applicationAttachment.id,
        fileUrl: applicationAttachment.fileUrl,
        fileName: applicationAttachment.fileName,
        requirementId: applicationAttachment.jobRequirementId,
        requirementName: jobRequirement.name,
        createdAt: applicationAttachment.createdAt,
      })
      .from(applicationAttachment)
      .leftJoin(
        jobRequirement,
        eq(applicationAttachment.jobRequirementId, jobRequirement.id)
      )
      .where(eq(applicationAttachment.jobApplicationId, applicationId))
      .orderBy(applicationAttachment.createdAt);

    const application = {
      id: app.id,
      jobPostingId: app.jobPostingId,
      status: app.status,
      firstName: app.firstName,
      middleInitial: app.middleInitial,
      lastName: app.lastName,
      name: `${app.firstName} ${app.lastName}`,
      email: app.email,
      phone: app.phone,
      image: app.applicantImage,
      willingToBeAssignedInButuan: app.willingToBeAssignedInButuan,
      willingToStartASAP: app.willingToStartASAP,
      whyShouldWeHireYou: app.whyShouldWeHireYou,
      dataPrivacyConsent: app.dataPrivacyConsent,
      resumeUrl: app.resumeUrl,
      grade: score,
      gradeLabel,
      analysis: app.analysisText || "No AI analysis available yet",
      analysisResultJson: app.analysisResultJson,
      submittedAt: app.createdAt,
      updatedAt: app.updatedAt,
      attachments: attachments.map((att) => ({
        id: att.id,
        fileUrl: att.fileUrl,
        fileName: att.fileName || "Unnamed Document",
        requirementName: att.requirementName || "Other Document",
        createdAt: att.createdAt,
      })),
    };

    return { success: true, application };
  } catch (error) {
    console.error("Error fetching application:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch application. Please try again.",
    };
  }
};

