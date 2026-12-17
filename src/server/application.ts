"use server";

import { db } from "@/db/drizzle";
import {
  jobApplication,
  aiAnalysis,
  applicationAttachment,
  applicationQualificationScore,
  applicationFormResponse,
  jobRequirement,
  jobQualification,
  jobPosting,
  jobScoringBand,
} from "@/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { recomputeAndPersistSawScoresForJob } from "@/server/saw";
import { requireRole } from "@/server/auth/guards";
import { extractTextFromKey } from "@/server/services/document-extraction";
import { fileUrlFromKey, keyFromFileUrl } from "@/server/services/storage";

export const getApplicationsByJobId = async (jobPostingId: string) => {
  await requireRole("ADMIN");

  try {
    const { isNull } = await import("drizzle-orm");
    
    // A null batchId means the application is in the open hiring round, not an archived batch.
    const interviewsImport = await import("@/db/schema");
    const interviewsTable = interviewsImport.interviews;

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
        interviewDate: interviewsTable.date,
      })
      .from(jobApplication)
      .leftJoin(aiAnalysis, eq(aiAnalysis.jobApplicationId, jobApplication.id))
      .leftJoin(interviewsTable, eq(interviewsTable.jobApplicationId, jobApplication.id))
      .where(
        and(
          eq(jobApplication.jobPostingId, jobPostingId),
          isNull(jobApplication.batchId) // Only current applicants (not archived)
        )
      )
      .orderBy(desc(jobApplication.createdAt));

    // The interview join can return several rows per application; keep one.
    const uniqueApps = new Map();
    results.forEach(row => {
        if (!uniqueApps.has(row.id)) {
            uniqueApps.set(row.id, row);
        } else {
            const existing = uniqueApps.get(row.id);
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
  await requireRole("ADMIN");

  try {
    const [currentApp] = await db
      .select({ status: jobApplication.status })
      .from(jobApplication)
      .where(eq(jobApplication.id, applicationId))
      .limit(1);

    if (!currentApp) {
      throw new Error("Application not found");
    }

    // Leaving INTERVIEW cancels the scheduled interview.
    if (currentApp.status === "INTERVIEW" && status !== "INTERVIEW") {
      const interviewsImport = await import("@/db/schema");
      const interviewsTable = interviewsImport.interviews;
      
      await db
        .delete(interviewsTable)
        .where(eq(interviewsTable.jobApplicationId, applicationId));
    }

    const [updatedApplication] = await db
      .update(jobApplication)
      .set({ status })
      .where(eq(jobApplication.id, applicationId))
      .returning();

    if (!updatedApplication) {
      throw new Error("Application not found"); // Should not happen given check above
    }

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
  await requireRole("ADMIN");

  try {
    const { hiringBatch } = await import("@/db/schema");
    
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

    if (result.length === 0) {
      return {
        success: false,
        message: "Application not found",
      };
    }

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


export const reAnalyzeApplication = async (applicationId: string, revalidatePathUrl?: string) => {
  await requireRole("ADMIN");

  try {
    const [app] = await db
      .select()
      .from(jobApplication)
      .where(eq(jobApplication.id, applicationId))
      .limit(1);

    if (!app) {
      throw new Error("Application not found");
    }

    const jobId = app.jobPostingId;

    if (!jobId) {
      throw new Error("Job ID missing from application");
    }

    const [job] = await db
      .select()
      .from(jobPosting)
      .where(eq(jobPosting.id, jobId))
      .limit(1);

    if (!job) {
      throw new Error("Job posting not found");
    }

    const jobQualificationsList = await db
      .select()
      .from(jobQualification)
      .where(eq(jobQualification.jobPostingId, jobId))
      .orderBy(jobQualification.order);
    const jobRequirementsList = await db
      .select()
      .from(jobRequirement)
      .where(eq(jobRequirement.jobPostingId, jobId))
      .orderBy(jobRequirement.order);

    const processedPreferences: { requirementName: string }[] = [];
    const expectedDocuments: string[] = [];
    const documentRequirements: { name: string; description?: string; isMandatory: boolean }[] = [];

    const { 
        analyzeApplication 
    } = await import("@/lib/gemini"); 

    for (const reqDef of jobRequirementsList) {
        expectedDocuments.push(reqDef.name);
        documentRequirements.push({
            name: reqDef.name,
          description: reqDef.description || undefined,
            isMandatory: reqDef.isMandatory || false,
        });
        processedPreferences.push({
            requirementName: reqDef.name,
        });
    }

    const attachments = await db
      .select({
         url: applicationAttachment.fileUrl,
         fileKey: applicationAttachment.fileKey,
         fileName: applicationAttachment.fileName,
         reqId: applicationAttachment.jobRequirementId
      })
      .from(applicationAttachment)
      .where(eq(applicationAttachment.jobApplicationId, applicationId));

    const applicantDocuments: { fileName: string; text: string; fileUrl: string }[] = [];

    const responseRows = await db
      .select({
        fieldKey: applicationFormResponse.fieldKey,
        value: applicationFormResponse.value,
      })
      .from(applicationFormResponse)
      .where(eq(applicationFormResponse.jobApplicationId, applicationId));

    const dynamicFormResponses = responseRows.reduce<Record<string, unknown>>((acc, row) => {
      if (!row.fieldKey) return acc;
      acc[row.fieldKey] = row.value;
      return acc;
    }, {});

    const attachmentsByRequirement = new Map<string, typeof attachments>();
    
    for (const att of attachments) {
        const reqId = att.reqId || 'no-requirement';
        if (!attachmentsByRequirement.has(reqId)) {
            attachmentsByRequirement.set(reqId, []);
        }
        attachmentsByRequirement.get(reqId)!.push(att);
    }

    for (const att of attachments) {
         let docLabel = att.fileName || "Document";
         if (att.reqId) {
             const jr = await db.query.jobRequirement.findFirst({ where: (r, { eq }) => eq(r.id, att.reqId!) });
             if (jr) {
                 const filesInSameReq = attachmentsByRequirement.get(att.reqId) || [];
                 if (filesInSameReq.length > 1 && att.fileName) {
                     docLabel = `${jr.name} - ${att.fileName}`;
                 } else {
                     docLabel = jr.name;
                 }
             }
         }

         // Rows saved before file keys were stored only have a URL; only URLs on our own UploadThing
         // host are downloaded, anything else is noted in the analysis instead.
         let fileKey: string | null = null;
         let text = "";
         try {
             fileKey = att.fileKey ?? keyFromFileUrl(att.url);
             text = fileKey
               ? await extractTextFromKey(fileKey)
               : "[File not analyzed: it is not stored in this system's file storage.]";
         } catch {
             console.error("Failed to extract text from attachment:", att.url);
             text = "Failed to extract text.";
         }

         if (text) {
             applicantDocuments.push({
                 fileName: docLabel,
                 text,
                 fileUrl: fileKey ? fileUrlFromKey(fileKey) : att.url,
             });
         }
    }

    // Gemini only scores each qualification; the weighted SAW ranking is computed in code.
    const result = await analyzeApplication({
        jobDescription: job.description,
      qualifications: jobQualificationsList.map((q) => ({
        id: q.id,
        name: q.name,
        description: q.description || undefined,
        weight: q.weight || 0,
      })),
        expectedDocuments,
        documentRequirements,
        applicantData: {
            personalInfo: {
                firstName: app.firstName,
                lastName: app.lastName,
                email: app.email,
                phone: app.phone
            },
          screeningAnswers: {
            dynamicFormResponses,
          },
            documents: applicantDocuments
        },
        applicantPhotoUrl: app.image || undefined,
        jobRequirementPreferences: processedPreferences,
        scoringBands: await db
          .select()
          .from(jobScoringBand)
          .where(eq(jobScoringBand.jobPostingId, job.id))
          .orderBy(jobScoringBand.order)
          .then((bands) => bands.map((b) => ({ minScore: b.minScore, maxScore: b.maxScore, label: b.label, description: b.description }))),
    });

    const existingAnalysis = await db.query.aiAnalysis.findFirst({
        where: (a, { eq }) => eq(a.jobApplicationId, applicationId)
    });

    if (existingAnalysis) {
        await db
          .update(aiAnalysis)
          .set({
              score: 0,
              analysis: result.description + "\n\n" + result.overallAnalysis,
              resultJson: result,
              updatedAt: new Date()
          })
          .where(eq(aiAnalysis.id, existingAnalysis.id));
    } else {
        await db.insert(aiAnalysis).values({
            id: crypto.randomUUID(),
            jobApplicationId: applicationId,
          score: 0,
            analysis: result.description + "\n\n" + result.overallAnalysis,
            resultJson: result,
        });
    }

      await recomputeAndPersistSawScoresForJob(jobId);

    if (revalidatePathUrl) {
      const { revalidatePath } = await import("next/cache");
      revalidatePath(revalidatePathUrl);
    }

    return { success: true, message: "Analysis completed successfully" };

  } catch (error) {
    console.error("Error re-analyzing application:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to re-analyze application"
    };
  }
};
