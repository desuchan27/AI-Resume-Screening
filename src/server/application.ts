"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import {
  aiAnalysis,
  applicationAttachment,
  applicationFormResponse,
  applicationQualificationScore,
  hiringBatch,
  interviews,
  jobApplication,
  jobQualification,
  jobRequirement,
} from "@/db/schema";
import { applicationStatus, id, pathname } from "@/schemas/common";
import { ActionError, defineAction } from "@/server/actions/define-action";
import { GeminiNotConfiguredError } from "@/server/services/gemini";
import { analyzeStoredApplication, ScreeningError } from "@/server/services/screening";

// Applications in the open hiring round only: archived ones have a batch.
export const getApplicationsByJobId = defineAction({
  name: "getApplicationsByJobId",
  access: "ADMIN",
  input: z.object({ jobPostingId: id }),
  handler: async ({ jobPostingId }) => {
    const results = await db
      .select({
        id: jobApplication.id,
        firstName: jobApplication.firstName,
        middleInitial: jobApplication.middleInitial,
        lastName: jobApplication.lastName,
        email: jobApplication.email,
        image: jobApplication.image,
        status: jobApplication.status,
        createdAt: jobApplication.createdAt,
        analysisScore: aiAnalysis.score,
        analysisText: aiAnalysis.analysis,
        interviewDate: interviews.date,
      })
      .from(jobApplication)
      .leftJoin(aiAnalysis, eq(aiAnalysis.jobApplicationId, jobApplication.id))
      .leftJoin(interviews, eq(interviews.jobApplicationId, jobApplication.id))
      .where(
        and(
          eq(jobApplication.jobPostingId, jobPostingId),
          isNull(jobApplication.batchId),
        )
      )
      .orderBy(desc(jobApplication.createdAt));

    // The interview join can return several rows per application; keep one.
    const uniqueApps = new Map<string, (typeof results)[number]>();
    results.forEach(row => {
        if (!uniqueApps.has(row.id)) {
            uniqueApps.set(row.id, row);
        } else {
            const existing = uniqueApps.get(row.id)!;
            if (!existing.interviewDate && row.interviewDate) {
                uniqueApps.set(row.id, row);
            }
        }
    });

    const applicationsWithRanking = Array.from(uniqueApps.values())
      .map((row, index) => {
        const score = row.analysisScore ?? null;
        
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
          image: row.image || null,
          grade: score,
          gradeLabel,
          remarks: row.analysisText || "No AI analysis available yet",
          status: row.status,
          submittedAt: row.createdAt,
          interviewDate: row.interviewDate ? new Date(row.interviewDate) : undefined,
        };
      })
      .sort((a, b) => {
        if (a.grade === null && b.grade === null) {
          return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
        }
        if (a.grade === null) return 1;
        if (b.grade === null) return -1;
        return b.grade - a.grade;
      })
      .map((app, index) => ({
        ...app,
        rank: index + 1,
      }));

    return applicationsWithRanking;
  },
});

export const updateApplicationStatus = defineAction({
  name: "updateApplicationStatus",
  access: "ADMIN",
  input: z.object({ applicationId: id, status: applicationStatus, revalidatePath: pathname.optional() }),
  handler: async ({ applicationId, status, revalidatePath: path }) => {
    const [currentApp] = await db
      .select({ status: jobApplication.status })
      .from(jobApplication)
      .where(eq(jobApplication.id, applicationId))
      .limit(1);
    if (!currentApp) throw new ActionError("NOT_FOUND", "Application not found.");

    // Leaving INTERVIEW cancels the scheduled interview.
    if (currentApp.status === "INTERVIEW" && status !== "INTERVIEW") {
      await db.delete(interviews).where(eq(interviews.jobApplicationId, applicationId));
    }

    const [updatedApplication] = await db
      .update(jobApplication)
      .set({ status })
      .where(eq(jobApplication.id, applicationId))
      .returning();

    if (path) revalidatePath(path);
    return updatedApplication;
  },
});

export const getApplicationById = defineAction({
  name: "getApplicationById",
  access: "ADMIN",
  input: z.object({ applicationId: id }),
  handler: async ({ applicationId }) => {
    const result = await db
      .select({
        id: jobApplication.id,
        jobPostingId: jobApplication.jobPostingId,
        batchId: jobApplication.batchId,
        status: jobApplication.status,
        firstName: jobApplication.firstName,
        middleInitial: jobApplication.middleInitial,
        lastName: jobApplication.lastName,
        email: jobApplication.email,
        phone: jobApplication.phone,
        image: jobApplication.image,
        analysisStatus: jobApplication.analysisStatus,
        consentGivenAt: jobApplication.consentGivenAt,
        consentNoticeVersion: jobApplication.consentNoticeVersion,
        createdAt: jobApplication.createdAt,
        updatedAt: jobApplication.updatedAt,
        analysisScore: aiAnalysis.score,
        analysisText: aiAnalysis.analysis,
        analysisResultJson: aiAnalysis.resultJson,
        batchClosedAt: hiringBatch.closedAt,
        batchJobSlugSnapshot: hiringBatch.jobSlugSnapshot,
      })
      .from(jobApplication)
      .leftJoin(aiAnalysis, eq(aiAnalysis.jobApplicationId, jobApplication.id))
      .leftJoin(hiringBatch, eq(hiringBatch.id, jobApplication.batchId))
      .where(eq(jobApplication.id, applicationId))
      .limit(1);

    if (result.length === 0) throw new ActionError("NOT_FOUND", "Application not found.");

    const app = result[0];
    const score = app.analysisScore ?? null;

    let gradeLabel = "Not scored";
    if (score !== null) {
      if (score >= 90) gradeLabel = "Excellent";
      else if (score >= 80) gradeLabel = "Strong Alignment";
      else if (score >= 70) gradeLabel = "Qualified";
      else if (score >= 60) gradeLabel = "Conditional";
      else gradeLabel = "Low Relevance";
    }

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

    const responseRows = await db
      .select({
        fieldKey: applicationFormResponse.fieldKey,
        value: applicationFormResponse.value,
      })
      .from(applicationFormResponse)
      .where(eq(applicationFormResponse.jobApplicationId, applicationId));

    const qualificationScores = await db
      .select({
        qualificationId: applicationQualificationScore.jobQualificationId,
        qualification: jobQualification.name,
        weight: jobQualification.weight,
        rawScore: applicationQualificationScore.rawScore,
        normalizedScore: applicationQualificationScore.normalizedScore,
        weightedScore: applicationQualificationScore.weightedScore,
        evidence: applicationQualificationScore.evidence,
      })
      .from(applicationQualificationScore)
      .leftJoin(
        jobQualification,
        eq(applicationQualificationScore.jobQualificationId, jobQualification.id),
      )
      .where(eq(applicationQualificationScore.jobApplicationId, applicationId))
      .orderBy(jobQualification.order);

    const responseMap = responseRows.reduce<Record<string, unknown>>((acc, row) => {
      if (!row.fieldKey) return acc;
      acc[row.fieldKey] = row.value;
      return acc;
    }, {});

    const application = {
      id: app.id,
      jobPostingId: app.jobPostingId,
      batchId: app.batchId,
      batchClosedAt: app.batchClosedAt,
      batchJobSlugSnapshot: app.batchJobSlugSnapshot,
      status: app.status,
      firstName: app.firstName,
      middleInitial: app.middleInitial,
      lastName: app.lastName,
      name: `${app.firstName} ${app.lastName}`,
      email: app.email,
      phone: app.phone,
      image: app.image || null,
      applicationFormResponses:
        Object.keys(responseMap).length > 0 ? responseMap : null,
      grade: score,
      gradeLabel,
      analysis: app.analysisText || "No AI analysis available yet",
      analysisResultJson: app.analysisResultJson,
      analysisStatus: app.analysisStatus,
      consentGivenAt: app.consentGivenAt,
      consentNoticeVersion: app.consentNoticeVersion,
      submittedAt: app.createdAt,
      updatedAt: app.updatedAt,
      attachments: attachments.map((att) => ({
        id: att.id,
        fileUrl: att.fileUrl,
        fileName: att.fileName || "Unnamed Document",
        requirementName: att.requirementName || "Other Document",
        createdAt: att.createdAt,
      })),
      qualificationScores: qualificationScores.map((row) => ({
        qualificationId: row.qualificationId,
        qualification: row.qualification || "Unknown Qualification",
        weight: row.weight,
        rawScore: row.rawScore,
        normalizedScore: row.normalizedScore,
        weightedScore: row.weightedScore,
        evidence: row.evidence || "",
      })),
    };

    return application;
  },
});

export const reAnalyzeApplication = defineAction({
  name: "reAnalyzeApplication",
  access: "ADMIN",
  input: z.object({ applicationId: id, revalidatePath: pathname.optional() }),
  handler: async ({ applicationId, revalidatePath: path }) => {
    try {
      await analyzeStoredApplication(applicationId);
    } catch (error) {
      if (error instanceof ScreeningError || error instanceof GeminiNotConfiguredError) {
        throw new ActionError("UNAVAILABLE", error.message);
      }
      throw error;
    }
    if (path) revalidatePath(path);
  },
});
