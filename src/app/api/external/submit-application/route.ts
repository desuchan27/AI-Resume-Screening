import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import {
  jobApplication,
  applicationAttachment,
  applicationFormGroup,
  applicationFormItem,
  applicationFormResponse,
  jobPosting,
  jobQualification,
  jobRequirement,
  jobScoringBand,
  aiAnalysis,
} from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { analyzeApplication, GeminiNotConfiguredError } from "@/lib/gemini";
import { AIScreeningResult } from "@/types/job";
import { recomputeAndPersistSawScoresForJob } from "@/server/saw";

type Step2Payload = {
  firstName?: unknown;
  middleName?: unknown;
  lastName?: unknown;
  email?: unknown;
  phone?: unknown;
};

type Step1Payload = {
  applicantImage?: unknown;
  requirements?: Record<string, unknown>;
};

type DynamicPayload = Record<string, unknown>;

function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

function toCleanString(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim();
}

function normalizeResponseMap(
  responses: Record<string, unknown> | null,
): Record<string, unknown> {
  if (!responses) return {};

  const map: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(responses)) {
    const normalized = normalizeFieldKey(key);
    if (!normalized) continue;
    map[normalized] = value;
  }

  return map;
}

const PERSONAL_FIELD_KEYS = new Set([
  "first_name",
  "middle_name",
  "middle_initial",
  "last_name",
  "email",
  "phone",
]);

function normalizeDynamicPayload(payload: unknown): DynamicPayload {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {};
  }

  const normalized: DynamicPayload = {};
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    const normalizedKey = normalizeFieldKey(key);
    if (!normalizedKey) continue;
    normalized[normalizedKey] = value;
  }

  return normalized;
}

function resolveDynamicScreeningPayload(
  step3: unknown,
  responseMap: Record<string, unknown>,
): DynamicPayload {
  const fromStep3 = normalizeDynamicPayload(step3);

  const fromDynamicResponses = Object.fromEntries(
    Object.entries(responseMap).filter(([key]) => !PERSONAL_FIELD_KEYS.has(key)),
  );

  return {
    ...fromDynamicResponses,
    ...fromStep3,
  };
}

function pickResponseString(
  responseMap: Record<string, unknown>,
  fieldKey: string,
): string {
  return toCleanString(responseMap[normalizeFieldKey(fieldKey)]);
}

function resolveStep2Payload(
  step2: Step2Payload | null,
  responseMap: Record<string, unknown>,
) {
  const firstName =
    toCleanString(step2?.firstName) ||
    pickResponseString(responseMap, "first_name");
  const middleName =
    toCleanString(step2?.middleName) ||
    pickResponseString(responseMap, "middle_name") ||
    pickResponseString(responseMap, "middle_initial");
  const lastName =
    toCleanString(step2?.lastName) ||
    pickResponseString(responseMap, "last_name");
  const email =
    toCleanString(step2?.email) ||
    pickResponseString(responseMap, "email");
  const phone =
    toCleanString(step2?.phone) ||
    pickResponseString(responseMap, "phone");

  return {
    firstName,
    middleName,
    lastName,
    email,
    phone,
  };
}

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
    const { jobId, step1, step2, step3, applicationFormResponses } = body;
    const step1Payload: Step1Payload =
      step1 && typeof step1 === "object" && !Array.isArray(step1)
        ? (step1 as Step1Payload)
        : {};
    const applicantImage =
      typeof step1Payload.applicantImage === "string"
        ? step1Payload.applicantImage.trim()
        : "";

    const normalizedFormResponses =
      applicationFormResponses &&
      typeof applicationFormResponses === "object" &&
      !Array.isArray(applicationFormResponses)
        ? (applicationFormResponses as Record<string, unknown>)
        : null;

    const responseMap = normalizeResponseMap(normalizedFormResponses);
    const resolvedStep2 = resolveStep2Payload(
      step2 && typeof step2 === "object" ? (step2 as Step2Payload) : null,
      responseMap,
    );
    const resolvedStep3 = resolveDynamicScreeningPayload(step3, responseMap);
    const persistedResponseMap: Record<string, unknown> = {
      ...responseMap,
      ...resolvedStep3,
    };

    if (!persistedResponseMap.first_name && resolvedStep2.firstName) {
      persistedResponseMap.first_name = resolvedStep2.firstName;
    }
    if (!persistedResponseMap.middle_initial && resolvedStep2.middleName) {
      persistedResponseMap.middle_initial = resolvedStep2.middleName;
    }
    if (!persistedResponseMap.last_name && resolvedStep2.lastName) {
      persistedResponseMap.last_name = resolvedStep2.lastName;
    }
    if (!persistedResponseMap.email && resolvedStep2.email) {
      persistedResponseMap.email = resolvedStep2.email;
    }
    if (!persistedResponseMap.phone && resolvedStep2.phone) {
      persistedResponseMap.phone = resolvedStep2.phone;
    }

    // Basic Validation
    if (!jobId || !step1) {
      return NextResponse.json(
        { error: "Missing required fields (jobId, step1)" },
        { status: 400, headers: corsHeaders() }
      );
    }

    if (!resolvedStep2.firstName || !resolvedStep2.lastName || !resolvedStep2.email || !resolvedStep2.phone) {
      return NextResponse.json(
        { error: "Missing required personal details (first_name, last_name, email, phone)." },
        { status: 400, headers: corsHeaders() }
      );
    }

    // --- 1. PREP DATA ---
    const applicationId = crypto.randomUUID();

    // --- 2. DB INSERTION ---
    await db.transaction(async (tx) => {
      const formItems = await tx
        .select({
          id: applicationFormItem.id,
          fieldKey: applicationFormItem.fieldKey,
          isEnabled: applicationFormItem.isEnabled,
        })
        .from(applicationFormItem)
        .innerJoin(
          applicationFormGroup,
          eq(applicationFormItem.groupId, applicationFormGroup.id),
        )
        .where(eq(applicationFormGroup.jobPostingId, jobId));

      const formItemIdByFieldKey = new Map(
        formItems
          .filter((item) => item.isEnabled !== false)
          .map((item) => [normalizeFieldKey(item.fieldKey), item.id]),
      );

      // Check for existing application with same email for this job IN THE CURRENT BATCH
      // (batchId is null = not yet archived, meaning it's part of the current open cycle)
      const [existingApplication] = await tx
        .select({ id: jobApplication.id })
        .from(jobApplication)
        .where(
          and(
            eq(jobApplication.jobPostingId, jobId),
            eq(jobApplication.email, resolvedStep2.email),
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
        firstName: resolvedStep2.firstName,
        middleInitial: resolvedStep2.middleName ? resolvedStep2.middleName.charAt(0).toUpperCase() : null,
        lastName: resolvedStep2.lastName,
        email: resolvedStep2.email,
        phone: resolvedStep2.phone,
        image: applicantImage || null,
      });

      const responseRows = Object.entries(persistedResponseMap)
        .map(([rawFieldKey, value]) => {
          const fieldKey = normalizeFieldKey(rawFieldKey);
          if (!fieldKey) return null;

          const itemId = formItemIdByFieldKey.get(fieldKey);
          if (!itemId) return null;

          return {
            id: crypto.randomUUID(),
            jobApplicationId: applicationId,
            applicationFormItemId: itemId,
            fieldKey,
            value,
          };
        })
        .filter(
          (
            row,
          ): row is {
            id: string;
            jobApplicationId: string;
            applicationFormItemId: string;
            fieldKey: string;
            value: unknown;
          } => Boolean(row),
        );

      if (responseRows.length > 0) {
        await tx.insert(applicationFormResponse).values(responseRows);
      }

      // Insert Attachments
      if (step1Payload.requirements) {
        for (const [requirementId, value] of Object.entries(step1Payload.requirements)) {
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
             
             if (step1Payload.requirements) {
               for (const [reqId, value] of Object.entries(step1Payload.requirements)) {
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
                // Fetch form item labels so the email can show human-readable field names
                const formItemsForEmail = await db
                  .select({ fieldKey: applicationFormItem.fieldKey, label: applicationFormItem.label })
                  .from(applicationFormItem)
                  .innerJoin(applicationFormGroup, eq(applicationFormItem.groupId, applicationFormGroup.id))
                  .where(eq(applicationFormGroup.jobPostingId, jobId));

                const fieldLabels: Record<string, string> = {};
                for (const item of formItemsForEmail) {
                  fieldLabels[normalizeFieldKey(item.fieldKey)] = item.label;
                }

                const { sendApplicationConfirmation } = await import("@/server/services/email/applicant");
                await sendApplicationConfirmation(resolvedStep2.email, job.title, {
                    documents: emailDocuments,
                    step2: resolvedStep2,
                    step3: resolvedStep3,
                    fieldLabels,
                });
             } catch (emailErr) {
                 console.error("Failed to send confirmation email:", emailErr);
             }

             const [qualifications, requirements] = await Promise.all([
               db
                 .select()
                 .from(jobQualification)
                 .where(eq(jobQualification.jobPostingId, jobId))
                 .orderBy(jobQualification.order),
               db
                 .select()
                 .from(jobRequirement)
                 .where(eq(jobRequirement.jobPostingId, jobId))
                 .orderBy(jobRequirement.order),
             ]);

            // Construct Applicant Data for AI
            const documents = [];
            
            if (step1Payload.requirements) {
                  // Group files by requirement to handle multiple files per requirement
                  const filesByRequirement = new Map<string, string[]>();
                  
              for (const [reqId, value] of Object.entries(step1Payload.requirements)) {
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

            // Process requirement preferences/context
            const processedPreferences: { requirementName: string }[] = [];
            const expectedDocuments: string[] = [];
            const documentRequirements: { name: string; description?: string; isMandatory: boolean }[] = [];

            for (const req of requirements) {
                 expectedDocuments.push(req.name);
                 documentRequirements.push({
                     name: req.name,
                   description: req.description || undefined,
                     isMandatory: req.isMandatory || false,
                 });
                 processedPreferences.push({
                     requirementName: req.name,
                 });
            }

            // Perform Analysis
            const analysisResult: AIScreeningResult = await analyzeApplication({
                jobDescription: job.description,
              qualifications: qualifications.map((q) => ({
                id: q.id,
                name: q.name,
                description: q.description || undefined,
                weight: q.weight || 0,
              })),
                expectedDocuments,
                documentRequirements,
                applicantData: {
                    personalInfo: {
                        firstName: resolvedStep2.firstName,
                        lastName: resolvedStep2.lastName,
                        email: resolvedStep2.email,
                        phone: resolvedStep2.phone
                    },
                    screeningAnswers: {
                      ...resolvedStep3,
                      dynamicFormResponses: normalizedFormResponses || undefined,
                    },
                    documents
                },
                applicantPhotoUrl: applicantImage || undefined,
                jobRequirementPreferences: processedPreferences,
                scoringBands: await db
                  .select()
                  .from(jobScoringBand)
                  .where(eq(jobScoringBand.jobPostingId, job.id))
                  .orderBy(jobScoringBand.order)
                  .then((bands) => bands.map((b) => ({ minScore: b.minScore, maxScore: b.maxScore, label: b.label, description: b.description }))),
            });

            // SAVE ANALYSIS TO DB
            await db.insert(aiAnalysis).values({
                id: crypto.randomUUID(),
                jobApplicationId: applicationId,
              score: 0,
                analysis: analysisResult.description + "\n\n" + analysisResult.overallAnalysis,
                resultJson: analysisResult,
            });

            await recomputeAndPersistSawScoresForJob(job.id);
        }

    } catch (analysisError) {
        if (analysisError instanceof GeminiNotConfiguredError) {
          console.warn(`Auto-analysis skipped for ${applicationId}: ${analysisError.message}`);
        } else {
          console.error("Auto-analysis failed (application was still saved):", analysisError);
        }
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
