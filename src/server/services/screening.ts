import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import {
  aiAnalysis,
  applicationAttachment,
  applicationFormResponse,
  jobApplication,
  jobPosting,
  jobQualification,
  jobRequirement,
  jobScoringBand,
} from "@/db/schema";
import { analyzeApplication, GeminiNotConfiguredError } from "@/lib/gemini";
import { StorageError } from "@/lib/uploaded-files";
import { extractTextFromKey } from "@/server/services/document-extraction";
import { sendApplicationConfirmation } from "@/server/services/email/applicant";
import { fileUrlFromKey, keyFromFileUrl } from "@/server/services/storage";
import { recomputeAndPersistSawScoresForJob } from "@/server/saw";

export class ScreeningError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScreeningError";
  }
}

const NOT_STORED_HERE = "[File not analyzed: it is not stored in this system's file storage.]";

async function loadApplication(applicationId: string) {
  const [application] = await db.select().from(jobApplication).where(eq(jobApplication.id, applicationId)).limit(1);
  if (!application) throw new ScreeningError("Application not found.");
  if (!application.jobPostingId) throw new ScreeningError("The application's job no longer exists.");

  const [job] = await db.select().from(jobPosting).where(eq(jobPosting.id, application.jobPostingId)).limit(1);
  if (!job) throw new ScreeningError("The application's job no longer exists.");

  const [requirements, attachments] = await Promise.all([
    db.select().from(jobRequirement).where(eq(jobRequirement.jobPostingId, job.id)).orderBy(asc(jobRequirement.order)),
    db.select().from(applicationAttachment).where(eq(applicationAttachment.jobApplicationId, application.id)),
  ]);
  return { application, job, requirements, attachments };
}

type LoadedApplication = Awaited<ReturnType<typeof loadApplication>>;

// Same labels as before keys existed: the requirement name, plus the file name when a requirement has several files.
function documentLabels({ requirements, attachments }: LoadedApplication): Map<string, string> {
  const names = new Map(requirements.map((requirement) => [requirement.id, requirement.name]));
  const perRequirement = new Map<string, number>();
  for (const attachment of attachments) {
    const key = attachment.jobRequirementId ?? "";
    perRequirement.set(key, (perRequirement.get(key) ?? 0) + 1);
  }

  return new Map(
    attachments.map((attachment) => {
      const name = attachment.jobRequirementId ? names.get(attachment.jobRequirementId) : undefined;
      const several = (perRequirement.get(attachment.jobRequirementId ?? "") ?? 0) > 1;
      const label = !name ? attachment.fileName || "Document" : several && attachment.fileName ? `${name} - ${attachment.fileName}` : name;
      return [attachment.id, label];
    }),
  );
}

// Rows saved before keys were stored only have a URL; only URLs on our own UploadThing host are downloaded.
function attachmentKey(attachment: LoadedApplication["attachments"][number]): string | null {
  try {
    return attachment.fileKey ?? keyFromFileUrl(attachment.fileUrl);
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
    console.warn(`[screening] skipped attachment ${attachment.id}: ${error.code}`);
    return null;
  }
}

async function setAnalysisStatus(applicationId: string, status: "COMPLETED" | "FAILED"): Promise<void> {
  await db.update(jobApplication).set({ analysisStatus: status }).where(eq(jobApplication.id, applicationId));
}

async function analyze(loaded: LoadedApplication): Promise<void> {
  const { application, job, requirements, attachments } = loaded;
  const labels = documentLabels(loaded);

  const documents: { fileName: string; text: string; fileUrl: string }[] = [];
  for (const attachment of attachments) {
    const fileKey = attachmentKey(attachment);
    const text = fileKey ? await extractTextFromKey(fileKey) : NOT_STORED_HERE;
    if (text) {
      documents.push({
        fileName: labels.get(attachment.id) ?? "Document",
        text,
        fileUrl: fileKey ? fileUrlFromKey(fileKey) : attachment.fileUrl,
      });
    }
  }

  const [qualifications, scoringBands, responses] = await Promise.all([
    db.select().from(jobQualification).where(eq(jobQualification.jobPostingId, job.id)).orderBy(asc(jobQualification.order)),
    db.select().from(jobScoringBand).where(eq(jobScoringBand.jobPostingId, job.id)).orderBy(asc(jobScoringBand.order)),
    db
      .select({ fieldKey: applicationFormResponse.fieldKey, value: applicationFormResponse.value })
      .from(applicationFormResponse)
      .where(eq(applicationFormResponse.jobApplicationId, application.id)),
  ]);

  // Gemini only scores each qualification; the weighted SAW ranking is computed in code.
  const result = await analyzeApplication({
    jobDescription: job.description,
    qualifications: qualifications.map((qualification) => ({
      id: qualification.id,
      name: qualification.name,
      description: qualification.description || undefined,
      weight: qualification.weight || 0,
    })),
    expectedDocuments: requirements.map((requirement) => requirement.name),
    documentRequirements: requirements.map((requirement) => ({
      name: requirement.name,
      description: requirement.description || undefined,
      isMandatory: requirement.isMandatory || false,
    })),
    applicantData: {
      personalInfo: {
        firstName: application.firstName,
        lastName: application.lastName,
        email: application.email,
        phone: application.phone,
      },
      screeningAnswers: {
        dynamicFormResponses: Object.fromEntries(responses.map((response) => [response.fieldKey, response.value])),
      },
      documents,
    },
    applicantPhotoUrl: application.image || undefined,
    jobRequirementPreferences: requirements.map((requirement) => ({ requirementName: requirement.name })),
    scoringBands: scoringBands.map((band) => ({
      minScore: band.minScore,
      maxScore: band.maxScore,
      label: band.label,
      description: band.description,
    })),
  });

  const analysis = `${result.description}\n\n${result.overallAnalysis}`;
  await db
    .insert(aiAnalysis)
    .values({ id: crypto.randomUUID(), jobApplicationId: application.id, score: 0, analysis, resultJson: result })
    .onConflictDoUpdate({
      target: aiAnalysis.jobApplicationId,
      set: { score: 0, analysis, resultJson: result, updatedAt: new Date() },
    });

  await recomputeAndPersistSawScoresForJob(job.id);
}

// Runs the AI analysis for a saved application and records the outcome in analysis_status, so a
// failed or skipped run shows up in the admin list with a retry button.
export async function analyzeStoredApplication(applicationId: string): Promise<void> {
  const loaded = await loadApplication(applicationId);
  try {
    await analyze(loaded);
    await setAnalysisStatus(applicationId, "COMPLETED");
  } catch (error) {
    await setAnalysisStatus(applicationId, "FAILED");
    throw error;
  }
}

async function sendConfirmation(loaded: LoadedApplication): Promise<void> {
  const { application, job, requirements, attachments } = loaded;
  const names = new Map(requirements.map((requirement) => [requirement.id, requirement.name]));
  const counts = new Map<string, number>();

  const documentNames = attachments.map((attachment) => {
    const name = (attachment.jobRequirementId && names.get(attachment.jobRequirementId)) || "Document";
    const total = attachments.filter((other) => other.jobRequirementId === attachment.jobRequirementId).length;
    const index = (counts.get(name) ?? 0) + 1;
    counts.set(name, index);
    return total > 1 ? `${name} ${index}` : name;
  });

  await sendApplicationConfirmation(application.email, {
    firstName: application.firstName,
    jobTitle: job.title,
    submittedAt: application.createdAt,
    documentNames,
  });
}

// Work that follows a submission, run after the response is sent. Failures are logged and recorded;
// they never reach the applicant, whose application is already saved.
export async function runScreening(applicationId: string): Promise<void> {
  let loaded: LoadedApplication;
  try {
    loaded = await loadApplication(applicationId);
  } catch (error) {
    console.error(`[screening] could not load ${applicationId}:`, error);
    return;
  }

  try {
    await sendConfirmation(loaded);
  } catch (error) {
    console.error(`[screening] confirmation email failed for ${applicationId}:`, error);
  }

  try {
    await analyzeStoredApplication(applicationId);
  } catch (error) {
    if (error instanceof ScreeningError) {
      // Usually the applicant resubmitted meanwhile, which deleted this application.
      console.info(`[screening] analysis skipped for ${applicationId}: ${error.message}`);
    } else if (error instanceof GeminiNotConfiguredError) {
      console.warn(`[screening] analysis skipped for ${applicationId}: ${error.message}`);
    } else {
      console.error(`[screening] analysis failed for ${applicationId}:`, error);
    }
  }
}
