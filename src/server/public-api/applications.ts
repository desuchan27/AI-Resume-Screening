import { toCanonicalFieldKey } from "@/lib/form-fields";
import "server-only";
import { after } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { applicationAttachment, applicationFormResponse, jobApplication } from "@/db/schema";

import { StorageError, type AllowedMimeType } from "@/lib/uploaded-files";
import { runScreening } from "@/server/services/screening";
import { downloadUploadedFile, fileUrlFromKey } from "@/server/services/storage";
import { enforceLimit } from "@/server/services/rate-limit";
import type { ApplicantContext } from "@/server/public-api/auth";
import type { SubmitInput, SubmitResult } from "@/server/public-api/contract";
import { readVerificationToken } from "@/server/public-api/email-verification";
import { claimUploads, requireOwnedUploads } from "@/server/public-api/uploads";
import { PublicApiError, type FieldError } from "@/server/public-api/errors";
import { buildResponsesSchema } from "@/server/public-api/form-validation";
import {
  loadDocumentRequirements,
  loadFormSchema,
  loadPublicFormSchema,
  requireOpenJob,
} from "@/server/public-api/jobs";
import { bindLogContext, logger } from "@/lib/logger";

const ACCEPTED_TYPES: Record<"pdf" | "image", AllowedMimeType[]> = {
  pdf: ["application/pdf"],
  image: ["image/png", "image/jpeg", "image/webp"],
};

type Attachment = { requirementId: string; fileKey: string };

type PersonalDetails = {
  firstName: string;
  middleInitial: string | null;
  lastName: string;
  email: string;
  phone: string;
};

function validationError(fields: FieldError[]): PublicApiError {
  return new PublicApiError("VALIDATION_FAILED", fields);
}

// The bytes decide the type (API-05), so a renamed HTML or executable file can't pass as a PDF.
async function requireFileType(
  key: string,
  accepted: AllowedMimeType[],
  path: string,
): Promise<void> {
  let mimeType: AllowedMimeType;
  try {
    ({ mimeType } = await downloadUploadedFile(key));
  } catch (error) {
    if (error instanceof StorageError && error.code !== "NOT_CONFIGURED") {
      throw validationError([{ path, message: "This file could not be read." }]);
    }
    throw error;
  }
  if (!accepted.includes(mimeType))
    throw validationError([{ path, message: "This file type isn't accepted here." }]);
}

async function validateDocuments(jobId: string, input: SubmitInput): Promise<Attachment[]> {
  const requirements = await loadDocumentRequirements(jobId);
  const byId = new Map(requirements.map((requirement) => [requirement.id, requirement]));
  const counts = new Map<string, number>();
  const errors: FieldError[] = [];

  input.documents.forEach((document, index) => {
    if (!byId.has(document.requirementId)) {
      errors.push({
        path: `documents.${index}.requirementId`,
        message: "Not a requirement of this job.",
      });
    }
    counts.set(document.requirementId, (counts.get(document.requirementId) ?? 0) + 1);
  });
  for (const requirement of requirements) {
    const count = counts.get(requirement.id) ?? 0;
    if (requirement.isMandatory && count === 0)
      errors.push({ path: "documents", message: `${requirement.name} is required.` });
    if (!requirement.acceptsMultiple && count > 1)
      errors.push({ path: "documents", message: `${requirement.name} takes one file.` });
  }
  if (errors.length > 0) throw validationError(errors);

  await Promise.all([
    ...input.documents.map((document, index) => {
      const accepted = byId
        .get(document.requirementId)!
        .fileTypes.flatMap((type) => ACCEPTED_TYPES[type]);
      return requireFileType(document.fileKey, accepted, `documents.${index}.fileKey`);
    }),
    input.photoKey ? requireFileType(input.photoKey, ACCEPTED_TYPES.image, "photoKey") : undefined,
  ]);

  return input.documents.map(({ requirementId, fileKey }) => ({ requirementId, fileKey }));
}

function personalDetails(responses: Record<string, unknown>): PersonalDetails {
  const text = (key: string) =>
    typeof responses[key] === "string" ? (responses[key] as string).trim() : "";
  const missing = ["first_name", "last_name", "email", "phone"].filter((key) => !text(key));
  if (missing.length > 0) {
    throw validationError(
      missing.map((key) => ({ path: `responses.${key}`, message: "Required." })),
    );
  }

  return {
    firstName: text("first_name"),
    middleInitial: text("middle_initial").charAt(0).toUpperCase() || null,
    lastName: text("last_name"),
    email: text("email").toLowerCase(),
    phone: text("phone"),
  };
}

async function formItemIds(jobId: string): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const item of (await loadFormSchema(jobId)).flatMap((group) => group.items)) {
    const key = toCanonicalFieldKey(item.fieldKey || item.label || "");
    if (item.isEnabled !== false && key && !ids.has(key)) ids.set(key, item.id);
  }
  return ids;
}

export async function submitApplication(
  input: SubmitInput,
  applicant: ApplicantContext,
): Promise<SubmitResult> {
  await enforceLimit("submit-ip", applicant.ip ?? "unknown");
  const verified = readVerificationToken(input.verificationToken);
  if (!verified || verified.jobId !== input.jobId) throw new PublicApiError("EMAIL_NOT_VERIFIED");
  await enforceLimit("submit-email-job", `${verified.email}:${verified.jobId}`);

  const job = await requireOpenJob(input.jobId);

  const responsesSchema = z.object({
    responses: buildResponsesSchema(await loadPublicFormSchema(job.id)),
  });
  const { responses } = responsesSchema.parse({ responses: input.responses }) as {
    responses: Record<string, unknown>;
  };
  const personal = personalDetails(responses);
  if (personal.email !== verified.email) throw new PublicApiError("EMAIL_NOT_VERIFIED");

  const uploadedKeys = [
    ...(input.photoKey ? [{ key: input.photoKey, path: "photoKey" }] : []),
    ...input.documents.map((document, index) => ({
      key: document.fileKey,
      path: `documents.${index}.fileKey`,
    })),
  ];
  await requireOwnedUploads(uploadedKeys, applicant);
  const attachments = await validateDocuments(job.id, input);
  const itemIds = await formItemIds(job.id);
  const applicationId = crypto.randomUUID();

  const replaced = await db.transaction(async (tx) => {
    // Serialises submissions for the same job and email, so a double click or two tabs leave exactly
    // one application. The unique index on (job, lower(email)) backs this up.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`${job.id}:${personal.email}`}, 0))`,
    );

    // The email is verified, so replacing the applicant's own earlier application is allowed.
    const previous = await tx
      .delete(jobApplication)
      .where(
        and(
          eq(jobApplication.jobPostingId, job.id),
          sql`lower(${jobApplication.email}) = ${personal.email}`,
          isNull(jobApplication.batchId),
        ),
      )
      .returning({ id: jobApplication.id });

    await tx.insert(jobApplication).values({
      id: applicationId,
      jobPostingId: job.id,
      ...personal,
      image: input.photoKey ? fileUrlFromKey(input.photoKey) : null,
      imageKey: input.photoKey ?? null,
      analysisStatus: "PENDING",
      consentGivenAt: new Date(),
      consentNoticeVersion: input.consent.noticeVersion,
    });

    // Claimed inside the transaction, so two submissions can't both take the same files.
    await claimUploads(
      tx,
      uploadedKeys.map((entry) => entry.key),
      applicant,
      applicationId,
    );

    const responseRows = Object.entries(responses).flatMap(([fieldKey, value]) => {
      const itemId = itemIds.get(fieldKey);
      return itemId !== undefined && value !== undefined
        ? [
            {
              id: crypto.randomUUID(),
              jobApplicationId: applicationId,
              applicationFormItemId: itemId,
              fieldKey,
              value,
            },
          ]
        : [];
    });
    if (responseRows.length > 0) await tx.insert(applicationFormResponse).values(responseRows);

    const attachmentRows = attachments.map(({ requirementId, fileKey }) => ({
      id: crypto.randomUUID(),
      jobApplicationId: applicationId,
      jobRequirementId: requirementId,
      fileUrl: fileUrlFromKey(fileKey),
      fileKey,
      fileName: fileKey,
    }));
    if (attachmentRows.length > 0) await tx.insert(applicationAttachment).values(attachmentRows);
    return previous.map((row) => row.id);
  });

  logger.info(replaced.length > 0 ? "submission.replaced" : "submission.created", {
    applicationId,
    jobId: job.id,
    ...(replaced.length > 0 && { replacedApplicationIds: replaced }),
  });
  after(bindLogContext(() => runScreening(applicationId)));

  return { applicationId };
}
