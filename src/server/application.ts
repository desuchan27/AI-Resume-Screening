"use server";

import { db } from "@/db/drizzle";
import { 
  jobApplication, 
  aiAnalysis, 
  applicationAttachment, 
  jobRequirement,
  jobPosting,
  jobQualifications,
  mandatoryCriteria,
  softSkills,
  redFlagTraits,
  jobRequirementPreference,
  jobRequirementPreferenceFile
} from "@/db/schema";
import { eq, desc, and } from "drizzle-orm";

export const getApplicationsByJobId = async (jobPostingId: string) => {
  try {
    const { isNull } = await import("drizzle-orm");
    
    // Fetch CURRENT applications only (batchId is null = not archived)
    // Explicitly select columns to avoid issues with schema mismatches
    const interviewsImport = await import("@/db/schema");
    const interviewsTable = interviewsImport.interviews;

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

    // Dedup results (in case of multiple interviews, take the latest one or just one)
    const uniqueApps = new Map();
    results.forEach(row => {
        if (!uniqueApps.has(row.id)) {
            uniqueApps.set(row.id, row);
        } else {
            // If already exists, maybe check if this row has a newer interview? 
            // For now, first one (ordered by createdAt descending) is fine, but we joined interviews...
            // the order is by app.createdAt. Interviews order is undefined.
            // Let's assume one interview for now or just take the first found.
            const existing = uniqueApps.get(row.id);
            if (!existing.interviewDate && row.interviewDate) {
                uniqueApps.set(row.id, row);
            }
        }
    });

    // Transform applications to include ranking and formatted data
    const applicationsWithRanking = Array.from(uniqueApps.values())
      .map((row, index) => {
        const score = row.analysisScore ?? null;
        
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
          interviewDate: row.interviewDate ? new Date(row.interviewDate) : undefined,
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
    // Check current status before updating
    const [currentApp] = await db
      .select({ status: jobApplication.status })
      .from(jobApplication)
      .where(eq(jobApplication.id, applicationId))
      .limit(1);

    if (!currentApp) {
      throw new Error("Application not found");
    }

    // If changing FROM Interview TO something else, delete the interview record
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
    // Import hiringBatch for joining
    const { hiringBatch } = await import("@/db/schema");
    
    // Fetch single application with AI analysis and batch info
    const result = await db
      .select({
        // Application fields
        id: jobApplication.id,
        jobPostingId: jobApplication.jobPostingId,
        batchId: jobApplication.batchId,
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
        // Additional Personal Info
        suffix: jobApplication.suffix,
        address: jobApplication.address,
        educationalAttainment: jobApplication.educationalAttainment,
        courseDegree: jobApplication.courseDegree,
        schoolGraduated: jobApplication.schoolGraduated,
        hearAboutUs: jobApplication.hearAboutUs,
        hearAboutUsDetails: jobApplication.hearAboutUsDetails,
        // AI Analysis fields
        analysisScore: aiAnalysis.score,
        analysisText: aiAnalysis.analysis,
        analysisResultJson: aiAnalysis.resultJson,
        // Batch fields for history navigation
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
      suffix: app.suffix,
      address: app.address,
      educationalAttainment: app.educationalAttainment,
      courseDegree: app.courseDegree,
      schoolGraduated: app.schoolGraduated,
      hearAboutUs: app.hearAboutUs,
      hearAboutUsDetails: app.hearAboutUsDetails,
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


export const reAnalyzeApplication = async (applicationId: string, revalidatePathUrl?: string) => {
  "use server";
  
  try {
    // 1. Fetch Application & Job Details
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

    // 2. Fetch Criteria & Preferences
    const [jobQualificationsData, jobCriteria, jobSkills, jobRedFlags, jobPreferences] = await Promise.all([
       db.select().from(jobQualifications).where(eq(jobQualifications.jobPostingId, jobId)),
       db.select().from(mandatoryCriteria).where(eq(mandatoryCriteria.jobPostingId, jobId)),
       db.select().from(softSkills).where(eq(softSkills.jobPostingId, jobId)),
       db.select().from(redFlagTraits).where(eq(redFlagTraits.jobPostingId, jobId)),
       db.select().from(jobRequirementPreference).where(eq(jobRequirementPreference.jobPostingId, jobId)),
    ]);

    // 3. Process Preferences & Reference Files (Context Construction)
    const processedPreferences: any[] = [];
    const processedReferences: any[] = [];
    const expectedDocuments: string[] = [];
    const documentRequirements: { name: string; isMandatory: boolean }[] = []; // NEW: Track mandatory status

    const { 
        analyzeApplication 
    } = await import("@/lib/gemini"); 
    
    // We need jobRequirement table queries
    // const { jobRequirement, jobRequirementPreferenceFile } = await import("@/db/schema"); // Imported at top

    for (const pref of jobPreferences) {
        // Get Requirement Name
        const reqDef = await db.query.jobRequirement.findFirst({
           where: (jr, { eq }) => eq(jr.id, pref.jobRequirementId),
        });

        if (reqDef) {
            expectedDocuments.push(reqDef.name);
            documentRequirements.push({
                name: reqDef.name,
                isMandatory: reqDef.isMandatory || false
            });
            if ((pref.mustHave && pref.mustHave.length > 0) || (pref.mustAvoid && pref.mustAvoid.length > 0)) {
               processedPreferences.push({
                   requirementName: reqDef.name,
                   mustHave: pref.mustHave || [],
                   mustAvoid: pref.mustAvoid || [],
               });
            }
        }

        // Fetch Reference Files
        const refFiles = await db
          .select()
          .from(jobRequirementPreferenceFile)
          .where(eq(jobRequirementPreferenceFile.jobRequirementPreferenceId, pref.id));

        for (const file of refFiles) {
            let content = "";
            if (file.aiAnalysis) {
               const analysis = file.aiAnalysis as any;
               const summary = analysis.summary || "No summary.";
               const traits = Array.isArray(analysis.traits) ? analysis.traits.join(", ") : "";
               content = `Summary: ${summary}\nKey Traits: ${traits}`;
            } else {
               // Extract on-the-fly
               try {
                  const { extractTextFromURL } = await import("@/lib/gemini");
                  content = await extractTextFromURL(file.fileUrl);
                  
                  if (content.length > 5000) content = content.substring(0, 5000) + "... [Truncated]";
               } catch (e) {
                  // ignore
               }
            }
            
            processedReferences.push({
               requirementName: reqDef?.name || "Requirement",
               fileName: file.fileName || "Reference File",
               content: content || "No content available"
            });
        }
    }

    // 4. Fetch & Process Applicant Documents
    const attachments = await db
      .select({
         url: applicationAttachment.fileUrl,
         fileName: applicationAttachment.fileName,
         reqId: applicationAttachment.jobRequirementId
      })
      .from(applicationAttachment)
      .where(eq(applicationAttachment.jobApplicationId, applicationId));

    const applicantDocuments: { fileName: string; text: string; fileUrl: string }[] = [];

    // Group attachments by requirement to handle multiple files per requirement
    const attachmentsByRequirement = new Map<string, typeof attachments>();
    
    for (const att of attachments) {
        const reqId = att.reqId || 'no-requirement';
        if (!attachmentsByRequirement.has(reqId)) {
            attachmentsByRequirement.set(reqId, []);
        }
        attachmentsByRequirement.get(reqId)!.push(att);
    }

    for (const att of attachments) {
         // Determine name: use fileName or Requirement Name
         // For multiple files in same requirement, include original fileName as suffix
         let docLabel = att.fileName || "Document";
         if (att.reqId) {
             const jr = await db.query.jobRequirement.findFirst({ where: (r, { eq }) => eq(r.id, att.reqId!) });
             if (jr) {
                 const filesInSameReq = attachmentsByRequirement.get(att.reqId) || [];
                 if (filesInSameReq.length > 1 && att.fileName) {
                     // Multiple files for same requirement - use requirement name + original filename
                     docLabel = `${jr.name} - ${att.fileName}`;
                 } else {
                     // Single file - use requirement name only
                     docLabel = jr.name;
                 }
             }
         }

         let text = "";
         try {
             const { extractTextFromURL } = await import("@/lib/gemini");
             text = await extractTextFromURL(att.url);
         } catch (e) {
             console.error("Failed to extract text from attachment:", att.url);
             text = "Failed to extract text.";
         }
         
         if (text) {
             applicantDocuments.push({
                 fileName: docLabel,
                 text,
                 fileUrl: att.url // Include the actual file URL for multimodal analysis
             });
         }
    }

    // 5. Run Analysis
    const result = await analyzeApplication({
        jobDescription: job.description,
        mandatoryCriteria: jobCriteria.map(c => c.criteria),
        softSkills: jobSkills.map(s => s.skill),
        redFlags: jobRedFlags.map(r => r.trait), // NEW: Pass red flags
        expectedDocuments,
        documentRequirements, // NEW: Pass document requirements with mandatory status
        applicantData: {
            personalInfo: {
                firstName: app.firstName,
                lastName: app.lastName,
                email: app.email,
                phone: app.phone
            },
            screeningAnswers: {
                willingToBeAssignedInButuan: app.willingToBeAssignedInButuan,
                willingToStartASAP: app.willingToStartASAP,
                whyShouldWeHireYou: app.whyShouldWeHireYou
            },
            documents: applicantDocuments
        },
        applicantPhotoUrl: app.applicantImage || undefined, // Pass applicant photo for identity verification
        jobRequirementPreferences: processedPreferences,
        referenceFileContexts: processedReferences
    });

    // 6. Save Result (Update or Insert)
    // Check if analysis exists
    const existingAnalysis = await db.query.aiAnalysis.findFirst({
        where: (a, { eq }) => eq(a.jobApplicationId, applicationId)
    });

    if (existingAnalysis) {
        await db
          .update(aiAnalysis)
          .set({
              score: result.score,
              analysis: result.description + "\n\n" + result.overallAnalysis,
              resultJson: result,
              updatedAt: new Date()
          })
          .where(eq(aiAnalysis.id, existingAnalysis.id));
    } else {
        await db.insert(aiAnalysis).values({
            id: crypto.randomUUID(),
            jobApplicationId: applicationId,
            score: result.score,
            analysis: result.description + "\n\n" + result.overallAnalysis,
            resultJson: result,
        });
    }

    // 7. Revalidate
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
