import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { 
  jobApplication, 
  applicationAttachment, 
  jobPosting,
  jobQualifications,
  mandatoryCriteria,
  softSkills,
  redFlagTraits,
  jobRequirementPreference,
  jobRequirementPreferenceFile,
  aiAnalysis,
  hiringBatch
} from "@/db/schema";
import { eq, and, isNull, desc } from "drizzle-orm";
import { 
  analyzeApplication, 
  extractTextFromPDF, 
  extractTextFromImage 
} from "@/lib/gemini";
import { AIScreeningResult } from "@/types/job";

// CORS Helper
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
  };
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders() });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { jobId, step1, step2, step3 } = body;

    // Basic Validation
    if (!jobId || !step1 || !step2 || !step3) {
      return NextResponse.json(
        { error: "Missing required fields (jobId, step1, step2, step3)" },
        { status: 400, headers: corsHeaders() }
      );
    }

    // --- 1. PREP DATA ---
    const applicationId = crypto.randomUUID();

    const willingToBeAssignedInButuan =
      step3.willingToBeAssignedInButuan === "Other"
        ? step3.willingToBeAssignedInButuanDetails
        : step3.willingToBeAssignedInButuan;

    const willingToStartASAP =
      step3.willingToStartASAP === "Other"
        ? step3.willingToStartASAPDetails
        : step3.willingToStartASAP;

    let resumeUrl = "";
    if (step1.requirements) {
        for (const [_, value] of Object.entries(step1.requirements)) {
            if (typeof value === "string" && value) {
                resumeUrl = value; // Simple heuristic: first string is likely resume if not keyed properly
                break;
            }
        }
    }

    // --- 2. DB INSERTION ---
    await db.transaction(async (tx) => {
      // Check for existing application with same email for this job IN THE CURRENT BATCH
      // (batchId is null = not yet archived, meaning it's part of the current open cycle)
      const [existingApplication] = await tx
        .select({ id: jobApplication.id })
        .from(jobApplication)
        .where(
          and(
            eq(jobApplication.jobPostingId, jobId),
            eq(jobApplication.email, step2.email),
            // Only consider applications that haven't been batched yet (current cycle)
            // This allows reapplication when job is reopened after closing
            isNull(jobApplication.batchId)
          )
        )
        .limit(1);

      // If exists in current batch, delete it (cascade will handle attachments and analysis)
      if (existingApplication) {
        await tx.delete(jobApplication).where(eq(jobApplication.id, existingApplication.id));
      }

      // Insert Job Application (batchId is null - will be assigned when job is closed)
      await tx.insert(jobApplication).values({
        id: applicationId,
        jobPostingId: jobId,
        batchId: null, // Assigned when job is CLOSED
        status: "PENDING",
        firstName: step2.firstName,
        middleInitial: step2.middleName ? step2.middleName.charAt(0).toUpperCase() : null,
        lastName: step2.lastName,
        email: step2.email,
        phone: step2.phone,
        
        // New fields
        suffix: step2.suffix || null,
        address: step2.address || null,
        educationalAttainment: step2.educationalAttainment || null,
        courseDegree: step2.courseDegree || null,
        schoolGraduated: step2.schoolGraduated || null,
        hearAboutUs: step2.hearAboutUs || null,
        hearAboutUsDetails: step2.hearAboutUsDetails || null,

        applicantImage: step1.applicantImage || null,
        willingToBeAssignedInButuan,
        willingToStartASAP,
        whyShouldWeHireYou: step3.whyShouldWeHireYou,
        dataPrivacyConsent: Boolean(step3.dataPrivacyConsent),
        resumeUrl: resumeUrl || "",     
      });

      // Insert Attachments
      if (step1.requirements) {
        for (const [requirementId, value] of Object.entries(step1.requirements)) {
            if (!value) continue;
            const filesToInsert = [];
            
            if (Array.isArray(value)) {
                for (const fileUrl of value) {
                     if (typeof fileUrl === 'string') filesToInsert.push({ url: fileUrl });
                }
            } else if (typeof value === "string") {
                filesToInsert.push({ url: value });
            }

            for (const file of filesToInsert) {
                const fileName = file.url.split('/').pop() || "Unknown File";
                await tx.insert(applicationAttachment).values({
                    id: crypto.randomUUID(),
                    jobApplicationId: applicationId,
                    jobRequirementId: requirementId,
                    fileUrl: file.url,
                    fileName: fileName,
                });
            }
        }
      }
    });

    // --- 3. AUTO-TRIGGER AI ANALYSIS ---
    // We perform this *after* the transaction to ensure data is committed.
    // Ideally this would be a background job, but for now we await it or catch errors so submission doesn't fail.
    
    try {
        // Fetch Job Details for Analysis Context
        const [job] = await db.select().from(jobPosting).where(eq(jobPosting.id, jobId)).limit(1);
        
        if (job) {
             // 1. Fetch requirements to get proper names for the email
             const reqIds = step1.requirements ? Object.keys(step1.requirements) : [];
             const reqMap = new Map<string, string>();
             
             if (reqIds.length > 0) {
                 // Use db.select to avoid query builder issues if needed, or just use findMany with inArray
                 // check if reqIds has items to avoid empty array error in inArray
                 const requirements = await db.query.jobRequirement.findMany({
                     where: (jr, { inArray }) => inArray(jr.id, reqIds),
                 });
                 requirements.forEach(r => reqMap.set(r.id, r.name));
             }

             const emailDocuments: { name: string; url: string }[] = [];
             
             if (step1.requirements) {
                 for (const [reqId, value] of Object.entries(step1.requirements)) {
                     if (!value) continue;
                     const urls = Array.isArray(value) ? value : [value];
                     const reqName = reqMap.get(reqId) || "Document";
                     
                     urls.forEach((url, idx) => {
                         if (typeof url === 'string' && url) {
                             // If multiple files for same requirement, append number
                             const label = urls.length > 1 ? `${reqName} ${idx + 1}` : reqName;
                             emailDocuments.push({ name: label, url });
                         }
                     });
                 }
             }

             // --- SEND CONFIRMATION EMAIL ---
             try {
                const { sendApplicationConfirmationEmail } = await import("@/server/actions/email");
                await sendApplicationConfirmationEmail(step2.email, job.title, {
                    documents: emailDocuments,
                    step2,
                    step3
                });
             } catch (emailErr) {
                 console.error("Failed to send confirmation email:", emailErr);
             }

             const [qualifications, criteria, skills, redFlags, preferences] = await Promise.all([
                db.select().from(jobQualifications).where(eq(jobQualifications.jobPostingId, jobId)),
                db.select().from(mandatoryCriteria).where(eq(mandatoryCriteria.jobPostingId, jobId)),
                db.select().from(softSkills).where(eq(softSkills.jobPostingId, jobId)),
                db.select().from(redFlagTraits).where(eq(redFlagTraits.jobPostingId, jobId)),
                db.select().from(jobRequirementPreference).where(eq(jobRequirementPreference.jobPostingId, jobId)),
            ]);

            // Construct Applicant Data for AI
            const documents = [];
            
            if (step1.requirements) {
                  // Group files by requirement to handle multiple files per requirement
                  const filesByRequirement = new Map<string, string[]>();
                  
                  for (const [reqId, value] of Object.entries(step1.requirements)) {
                      const urls = Array.isArray(value) ? value : [value];
                      const validUrls = urls.filter(url => typeof url === 'string' && url);
                      if (validUrls.length > 0) {
                          filesByRequirement.set(reqId, validUrls);
                      }
                  }
                  
                  for (const [reqId, urls] of filesByRequirement.entries()) {
                      // Fetch Requirement Name from DB
                      const reqDef = await db.query.jobRequirement.findFirst({
                          where: (jr, { eq }) => eq(jr.id, reqId),
                      });
                      const reqName = reqDef ? reqDef.name : "Document";

                      for (const url of urls) {
                          // EXTRACT TEXT
                          // Use same naming logic as re-analysis for consistency
                          let fileName;
                          if (urls.length > 1) {
                              // Multiple files for same requirement - use requirement name + file identifier
                              const fileId = url.split('/').pop() || "file";
                              fileName = `${reqName} - ${fileId}`;
                          } else {
                              // Single file - use just requirement name
                              fileName = reqName;
                          }
                          
                          // Use the new unified extractor that handles Content-Type detection
                          const { extractTextFromURL } = await import("@/lib/gemini");
                          const text = await extractTextFromURL(url);
                          
                          if (text) {
                              documents.push({ fileName, text, fileUrl: url });
                          } else {
                              console.warn(`[API] Failed to extract text from ${fileName} (${url})`);
                          }
                      }
                  }
            }

            // Process Preferences & Reference Files (Similar to analyze-application route)
            const processedPreferences = [];
            const processedReferences = [];
            const expectedDocuments = [];
            const documentRequirements: { name: string; isMandatory: boolean }[] = []; // NEW: Track mandatory status

            for (const pref of preferences) {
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
                 // Fetch Ref Files
                 const refFiles = await db.select().from(jobRequirementPreferenceFile).where(eq(jobRequirementPreferenceFile.jobRequirementPreferenceId, pref.id));
                 for (const file of refFiles) {
                     let content = "";
                     if (file.aiAnalysis) {
                         const a = file.aiAnalysis as any;
                         content = `Summary: ${a.summary || ""}\nTraits: ${Array.isArray(a.traits) ? a.traits.join(", ") : ""}`;
                     }
                     // If no analysis, we skip extracting ref files here to save time/resources, usually they are pre-analyzed
                     processedReferences.push({
                         requirementName: reqDef?.name || "Requirement",
                         fileName: file.fileName || "Ref File",
                         content
                     });
                 }
            }

            // Perform Analysis
            const analysisResult: AIScreeningResult = await analyzeApplication({
                jobDescription: job.description,
                mandatoryCriteria: criteria.map(c => c.criteria),
                softSkills: skills.map(s => s.skill),
                redFlags: redFlags.map(r => r.trait), // NEW: Pass red flags
                expectedDocuments,
                documentRequirements, // NEW: Pass document requirements with mandatory status
                applicantData: {
                    personalInfo: {
                        firstName: step2.firstName,
                        lastName: step2.lastName,
                        email: step2.email,
                        phone: step2.phone
                    },
                    screeningAnswers: {
                         willingToBeAssignedInButuan,
                         willingToStartASAP,
                         whyShouldWeHireYou: step3.whyShouldWeHireYou
                    },
                    documents
                },
                applicantPhotoUrl: step1.applicantImage || undefined, // Pass applicant photo for identity verification
                jobRequirementPreferences: processedPreferences,
                referenceFileContexts: processedReferences
            });

            // SAVE ANALYSIS TO DB
            await db.insert(aiAnalysis).values({
                id: crypto.randomUUID(),
                jobApplicationId: applicationId,
                score: analysisResult.score,
                analysis: analysisResult.description + "\n\n" + analysisResult.overallAnalysis,
                resultJson: analysisResult,
            });
        }

    } catch (analysisError) {
        console.error("Auto-analysis failed (application was still saved):", analysisError);
        // We do NOT return error to client, as the application itself was successful.
        // The admin can manually trigger analysis later if needed.
    }

    return NextResponse.json({
      success: true,
      applicationId,
      message: "Application submitted successfully",
    }, { headers: corsHeaders() });

  } catch (error) {
    console.error("Error in submit-application API:", error);
    return NextResponse.json(
      { success: false, error: "Failed to submit application", details: String(error) },
      { status: 500, headers: corsHeaders() }
    );
  }
}
