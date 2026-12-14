import { z } from "zod";

// The portal keeps a copy of this file (server/screening-api-contract.ts). Change both in the same pair of PRs.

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
const fileUrl = z.string().trim().max(2048);

export const jobSlugParam = z.string().min(1).max(200);

export const prefillInput = z.object({
  jobId: id,
  documents: z
    .array(z.object({ requirementName: z.string().trim().max(200).default(""), fileUrl: fileUrl.min(1) }))
    .min(1)
    .max(10),
  mode: z.enum(["first-group", "all-groups"]).default("first-group"),
});

export const submitInput = z.object({
  jobId: id,
  step1: z.object({
    applicantImage: fileUrl.nullish(),
    requirements: z.record(z.string().max(100), z.union([fileUrl, z.array(fileUrl).max(20), z.null()])).default({}),
  }),
  step2: z.record(z.string(), z.unknown()).nullish(),
  step3: z.record(z.string(), z.unknown()).nullish(),
  applicationFormResponses: z.record(z.string(), z.unknown()).nullish(),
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
