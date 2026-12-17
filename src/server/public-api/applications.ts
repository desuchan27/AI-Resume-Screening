import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db/drizzle";
import {
  aiAnalysis,
  applicationAttachment,
  applicationFormGroup,
  applicationFormItem,
  applicationFormResponse,
  jobApplication,
  jobQualification,
  jobRequirement,
  jobScoringBand,
} from "@/db/schema";
import { normalizeFieldKey, normalizeRecordKeys } from "@/lib/applicant-fields";
import { analyzeApplication, extractTextFromURL, GeminiNotConfiguredError } from "@/lib/gemini";
import { sendApplicationConfirmation } from "@/server/services/email/applicant";
import { recomputeAndPersistSawScoresForJob } from "@/server/saw";
import type { SubmitInput, SubmitResult } from "./contract";
import { PublicApiError } from "./errors";
import { requireOpenJob } from "./jobs";

type PersonalDetails = {
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  phone: string;
};

type Attachment = { requirementId: string; urls: string[] };

type Submission = {
  applicationId: string;
  job: { id: string; title: string; description: string };
  personal: PersonalDetails;
  screeningAnswers: Record<string, unknown>;
  rawFormResponses: Record<string, unknown> | undefined;
  applicantImage: string | null;
  attachments: Attachment[];
};

const PERSONAL_RESPONSE_KEYS = new Set(["first_name", "middle_name", "middle_initial", "last_name", "email", "phone"]);

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function resolvePersonalDetails(
  step2: Record<string, unknown> | null | undefined,
  responses: Record<string, unknown>,
): PersonalDetails {
  const fromResponses = (...keys: string[]) => keys.map((key) => cleanString(responses[key])).find(Boolean) ?? "";

  return {
    firstName: cleanString(step2?.firstName) || fromResponses("first_name"),
    middleName: cleanString(step2?.middleName) || fromResponses("middle_name", "middle_initial"),
    lastName: cleanString(step2?.lastName) || fromResponses("last_name"),
    email: cleanString(step2?.email) || fromResponses("email"),
    phone: cleanString(step2?.phone) || fromResponses("phone"),
  };
}

function toAttachments(requirements: SubmitInput["step1"]["requirements"]): Attachment[] {
  return Object.entries(requirements)
    .map(([requirementId, value]) => ({
      requirementId,
      urls: (Array.isArray(value) ? value : [value]).filter((url): url is string => Boolean(url)),
    }))
    .filter((attachment) => attachment.urls.length > 0);
}

async function saveApplication(submission: Submission, storedResponses: Record<string, unknown>): Promise<void> {
  const { applicationId, job, personal } = submission;

  await db.transaction(async (tx) => {
    const formItems = await tx
      .select({ id: applicationFormItem.id, fieldKey: applicationFormItem.fieldKey })
      .from(applicationFormItem)
      .innerJoin(applicationFormGroup, eq(applicationFormItem.groupId, applicationFormGroup.id))
      .where(and(eq(applicationFormGroup.jobPostingId, job.id), eq(applicationFormItem.isEnabled, true)));
    const formItemIdByKey = new Map(formItems.map((item) => [normalizeFieldKey(item.fieldKey), item.id]));

    // Applying again to the same open job replaces the earlier application. Applications from a
    // previous hiring round already have a batch and are kept.
    await tx
      .delete(jobApplication)
      .where(
        and(
          eq(jobApplication.jobPostingId, job.id),
          eq(jobApplication.email, personal.email),
          isNull(jobApplication.batchId),
        ),
      );

    await tx.insert(jobApplication).values({
      id: applicationId,
      jobPostingId: job.id,
      batchId: null,
      status: "PENDING",
      firstName: personal.firstName,
      middleInitial: personal.middleName ? personal.middleName.charAt(0).toUpperCase() : null,
      lastName: personal.lastName,
      email: personal.email,
      phone: personal.phone,
      image: submission.applicantImage,
    });

    const responseRows = Object.entries(storedResponses).flatMap(([fieldKey, value]) => {
      const itemId = formItemIdByKey.get(fieldKey);
      return itemId
        ? [{ id: crypto.randomUUID(), jobApplicationId: applicationId, applicationFormItemId: itemId, fieldKey, value }]
        : [];
    });
    if (responseRows.length > 0) await tx.insert(applicationFormResponse).values(responseRows);

    const attachmentRows = submission.attachments.flatMap(({ requirementId, urls }) =>
      urls.map((fileUrl) => ({
        id: crypto.randomUUID(),
        jobApplicationId: applicationId,
        jobRequirementId: requirementId,
        fileUrl,
        fileName: fileUrl.split("/").pop() || "Unknown File",
      })),
    );
    if (attachmentRows.length > 0) await tx.insert(applicationAttachment).values(attachmentRows);
  });
}

async function sendConfirmation(submission: Submission, requirementNames: Map<string, string>): Promise<void> {
  const formItems = await db
    .select({ fieldKey: applicationFormItem.fieldKey, label: applicationFormItem.label })
    .from(applicationFormItem)
    .innerJoin(applicationFormGroup, eq(applicationFormItem.groupId, applicationFormGroup.id))
    .where(eq(applicationFormGroup.jobPostingId, submission.job.id));
  const fieldLabels = Object.fromEntries(formItems.map((item) => [normalizeFieldKey(item.fieldKey), item.label]));

  const documents = submission.attachments.flatMap(({ requirementId, urls }) => {
    const name = requirementNames.get(requirementId) || "Document";
    return urls.map((url, index) => ({ name: urls.length > 1 ? `${name} ${index + 1}` : name, url }));
  });

  await sendApplicationConfirmation(submission.personal.email, submission.job.title, {
    documents,
    step2: submission.personal,
    step3: submission.screeningAnswers,
    fieldLabels,
  });
}

async function analyzeSubmission(
  submission: Submission,
  requirements: Array<typeof jobRequirement.$inferSelect>,
): Promise<void> {
  const { job, personal } = submission;
  const requirementNames = new Map(requirements.map((requirement) => [requirement.id, requirement.name]));

  const documents: { fileName: string; text: string; fileUrl: string }[] = [];
  for (const { requirementId, urls } of submission.attachments) {
    const name = requirementNames.get(requirementId) || "Document";
    for (const url of urls) {
      // Same naming as re-analysis, so results from both read the same way.
      const fileName = urls.length > 1 ? `${name} - ${url.split("/").pop() || "file"}` : name;
      const text = await extractTextFromURL(url);
      if (text) {
        documents.push({ fileName, text, fileUrl: url });
      } else {
        console.warn(`[public-api] no text extracted from ${fileName} (${url})`);
      }
    }
  }

  const [qualifications, scoringBands] = await Promise.all([
    db.select().from(jobQualification).where(eq(jobQualification.jobPostingId, job.id)).orderBy(asc(jobQualification.order)),
    db.select().from(jobScoringBand).where(eq(jobScoringBand.jobPostingId, job.id)).orderBy(asc(jobScoringBand.order)),
  ]);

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
        firstName: personal.firstName,
        lastName: personal.lastName,
        email: personal.email,
        phone: personal.phone,
      },
      screeningAnswers: { ...submission.screeningAnswers, dynamicFormResponses: submission.rawFormResponses },
      documents,
    },
    applicantPhotoUrl: submission.applicantImage || undefined,
    jobRequirementPreferences: requirements.map((requirement) => ({ requirementName: requirement.name })),
    scoringBands: scoringBands.map((band) => ({
      minScore: band.minScore,
      maxScore: band.maxScore,
      label: band.label,
      description: band.description,
    })),
  });

  await db.insert(aiAnalysis).values({
    id: crypto.randomUUID(),
    jobApplicationId: submission.applicationId,
    score: 0,
    analysis: `${result.description}\n\n${result.overallAnalysis}`,
    resultJson: result,
  });

  await recomputeAndPersistSawScoresForJob(job.id);
}

// The application is already saved, so a failed email or analysis is logged, not returned: an admin
// can re-run the analysis from the applicant page.
async function runFollowUps(submission: Submission): Promise<void> {
  const requirements = await db
    .select()
    .from(jobRequirement)
    .where(eq(jobRequirement.jobPostingId, submission.job.id))
    .orderBy(asc(jobRequirement.order));

  try {
    await sendConfirmation(submission, new Map(requirements.map((requirement) => [requirement.id, requirement.name])));
  } catch (error) {
    console.error("[public-api] confirmation email failed:", error);
  }

  try {
    await analyzeSubmission(submission, requirements);
  } catch (error) {
    if (error instanceof GeminiNotConfiguredError) {
      console.warn(`[public-api] analysis skipped for ${submission.applicationId}: ${error.message}`);
    } else {
      console.error(`[public-api] analysis failed for ${submission.applicationId}:`, error);
    }
  }
}

export async function submitApplication(input: SubmitInput): Promise<SubmitResult> {
  const job = await requireOpenJob(input.jobId);

  const responses = normalizeRecordKeys(input.applicationFormResponses);
  const personal = resolvePersonalDetails(input.step2, responses);
  if (!personal.firstName || !personal.lastName || !personal.email || !personal.phone) {
    throw new PublicApiError("VALIDATION_FAILED", [
      { path: "step2", message: "First name, last name, email and phone are required." },
    ]);
  }

  const screeningAnswers = {
    ...Object.fromEntries(Object.entries(responses).filter(([key]) => !PERSONAL_RESPONSE_KEYS.has(key))),
    ...normalizeRecordKeys(input.step3),
  };

  const storedResponses: Record<string, unknown> = { ...responses, ...screeningAnswers };
  const personalResponses = {
    first_name: personal.firstName,
    middle_initial: personal.middleName,
    last_name: personal.lastName,
    email: personal.email,
    phone: personal.phone,
  };
  for (const [key, value] of Object.entries(personalResponses)) {
    if (value && !storedResponses[key]) storedResponses[key] = value;
  }

  const submission: Submission = {
    applicationId: crypto.randomUUID(),
    job,
    personal,
    screeningAnswers,
    rawFormResponses: input.applicationFormResponses ?? undefined,
    applicantImage: input.step1.applicantImage?.trim() || null,
    attachments: toAttachments(input.step1.requirements),
  };

  await saveApplication(submission, storedResponses);
  await runFollowUps(submission).catch((error) => console.error("[public-api] follow-ups failed:", error));

  return { applicationId: submission.applicationId };
}
