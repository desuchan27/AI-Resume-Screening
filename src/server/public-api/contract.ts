import { z } from "zod";

// Shared contract: identical in ai-resume-screening (src/server/public-api/contract.ts) and
// job-screening-portal (src/server/api-contract.ts). scripts/check-shared-files.ts compares them; change both together.

export const PUBLIC_API_ERROR_CODES = [
  "UNAUTHORIZED",
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "JOB_CLOSED",
  "EMAIL_NOT_VERIFIED",
  "RATE_LIMITED",
  "INTERNAL",
] as const;

export const publicApiError = z.object({
  code: z.enum(PUBLIC_API_ERROR_CODES),
  message: z.string(),
  fields: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});

export function responseEnvelope<T extends z.ZodType>(data: T) {
  return z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), data }),
    z.object({ ok: z.literal(false), error: publicApiError }),
  ]);
}

const id = z.string().trim().min(1).max(100);

// UploadThing file keys (`file.key` from the upload result); the server builds every download URL itself.
// Written out rather than imported from FILE_KEY_PATTERN so the portal's copy stays self-contained.
const fileKey = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/, "Invalid file key.");

const uploadedDocument = z.object({ requirementId: id, fileKey });

export const jobSlugParam = z.string().min(1).max(200);

export const fileKeyParam = fileKey;

export const registerUploadInput = z.object({
  key: fileKey,
  name: z.string().trim().min(1).max(300),
  size: z
    .number()
    .int()
    .min(0)
    .max(16 * 1024 * 1024),
  kind: z.enum(["photo", "document"]),
});

export const prefillInput = z.object({
  jobId: id,
  documents: z.array(uploadedDocument).min(1).max(10),
  mode: z.enum(["first-group", "all-groups"]).default("first-group"),
});

const email = z.email().max(254);

export const emailVerificationInput = z.object({ jobId: id, email });

export const emailVerificationConfirmInput = z.object({
  jobId: id,
  email,
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

// `responses` is keyed by the fieldKey values in the job's formSchema; the server checks each answer
// against that job's form, so unknown keys, missing mandatory answers and invalid options fail.
export const submitInput = z.object({
  jobId: id,
  verificationToken: z.string().min(1).max(2_000),
  photoKey: fileKey.nullish(),
  documents: z.array(uploadedDocument).max(50).default([]),
  responses: z.record(z.string().max(100), z.unknown()),
  // Both boxes must be ticked by the applicant (RA 10173); the notice version records which text they agreed to.
  consent: z.object({
    dataPrivacy: z.literal(true, "You must agree to the Privacy Notice to apply."),
    accuracy: z.literal(true, "You must confirm that your information is true and correct."),
    noticeVersion: z.string().trim().min(1).max(20),
  }),
});

export const publicFormItem = z.object({
  id: z.string(),
  label: z.string(),
  fieldKey: z.string(),
  type: z.enum(["text", "textarea", "radio", "consent", "multiCheckbox"]),
  isMandatory: z.boolean(),
  description: z.string(),
  placeholder: z.string(),
  options: z.array(z.string()),
  allowOther: z.boolean(),
  autoFillEnabled: z.boolean(),
  autoFillRequirementName: z.string(),
});

export const publicFormGroup = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  pageTitle: z.string(),
  order: z.number(),
  items: z.array(publicFormItem),
});

export const publicDocumentRequirement = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isMandatory: z.boolean(),
  acceptsMultiple: z.boolean(),
  fileTypes: z.array(z.enum(["image", "pdf"])),
});

export const publicJobSummary = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  deadline: z.iso.datetime().nullable(),
  postedAt: z.iso.datetime(),
  isClosed: z.boolean(),
  qualifications: z.array(z.string()),
});

export const publicJobDetail = publicJobSummary.extend({
  description: z.string(),
  formSchema: z.array(publicFormGroup),
  documentRequirements: z.array(publicDocumentRequirement),
});

export const publicJobList = z.array(publicJobSummary);

export const prefillResult = z.object({
  values: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
});

export const submitResult = z.object({
  applicationId: z.string(),
});

export const uploadAllowanceResult = z.object({ allowed: z.literal(true) });
export const registerUploadResult = z.object({ registered: z.literal(true) });
export const removeUploadResult = z.object({ removed: z.literal(true) });

export const emailVerificationResult = z.object({
  expiresInSeconds: z.number(),
  resendAfterSeconds: z.number(),
});

export const emailVerificationConfirmResult = z.object({
  verificationToken: z.string(),
  hasExistingApplication: z.boolean(),
});

export type PublicApiErrorCode = (typeof PUBLIC_API_ERROR_CODES)[number];
export type PrefillInput = z.infer<typeof prefillInput>;
export type SubmitInput = z.infer<typeof submitInput>;
export type PublicFormItem = z.infer<typeof publicFormItem>;
export type PublicFormGroup = z.infer<typeof publicFormGroup>;
export type PublicDocumentRequirement = z.infer<typeof publicDocumentRequirement>;
export type PublicJobSummary = z.infer<typeof publicJobSummary>;
export type PublicJobDetail = z.infer<typeof publicJobDetail>;
export type PrefillResult = z.infer<typeof prefillResult>;
export type SubmitResult = z.infer<typeof submitResult>;
export type RegisterUploadInput = z.infer<typeof registerUploadInput>;
export type EmailVerificationInput = z.infer<typeof emailVerificationInput>;
export type EmailVerificationConfirmInput = z.infer<typeof emailVerificationConfirmInput>;
export type EmailVerificationResult = z.infer<typeof emailVerificationResult>;
export type EmailVerificationConfirmResult = z.infer<typeof emailVerificationConfirmResult>;
