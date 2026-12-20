import "server-only";
import { cache } from "react";
import { and, desc, eq, isNull } from "drizzle-orm";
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
import { gradeLabel } from "@/lib/grade-label";
import { requireRole } from "@/server/auth/guards";

const MAX_ID = 64;

// Applications in the open hiring round only: archived ones have a batch.
export const listApplicationsForJob = cache(async (jobPostingId: string) => {
  await requireRole("ADMIN");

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

      return {
        id: row.id,
        rank: index + 1, // Will be re-ranked after sorting by score
        name: `${row.firstName} ${row.lastName}`,
        email: row.email,
        image: row.image || null,
        grade: score,
        gradeLabel: gradeLabel(score),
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
});

export type RankedApplication = Awaited<ReturnType<typeof listApplicationsForJob>>[number];

export const getApplicationDetail = cache(async (applicationId: string) => {
  await requireRole("ADMIN");
  if (!applicationId || applicationId.length > MAX_ID) return null;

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

  if (result.length === 0) return null;

  const app = result[0];
  const score = app.analysisScore ?? null;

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
    gradeLabel: gradeLabel(score),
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
});
