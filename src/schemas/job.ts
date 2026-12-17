import { z } from "zod";
import { id, jobStatus, shortText } from "@/schemas/common";

const fileType = z.enum(["image", "pdf"]);
const description = z.string().trim().max(2_000).optional();

const qualification = z.object({
  name: shortText,
  description,
  weight: z.number().min(0).max(100).optional(),
});

const scoringBand = z.object({
  minScore: z.number().int().min(0).max(100),
  maxScore: z.number().int().min(0).max(100),
  label: shortText,
  description: z.string().trim().max(1_000),
});

const postingRequirement = z.object({
  name: shortText,
  description,
  isMandatory: z.boolean().optional(),
  acceptsMultiple: z.boolean().optional(),
  fileType: fileType.optional(),
  fileTypes: z.array(fileType).max(2).optional(),
});

const formItem = z.object({
  id: z.string().max(64).default(""),
  label: z.string().max(300),
  fieldKey: z.string().max(100),
  type: z.enum(["text", "textarea", "radio", "consent", "multiCheckbox"]).catch("text"),
  isEnabled: z.boolean().optional(),
  isMandatory: z.boolean().default(false),
  description,
  placeholder: z.string().max(300).optional(),
  aiIndicators: z.array(z.string().max(300)).max(20).optional(),
  options: z.array(z.string().max(200)).max(50).optional(),
  allowOther: z.boolean().optional(),
  autoFillEnabled: z.boolean().optional(),
  autoFillRequirementName: z.string().max(200).optional(),
});

const formGroup = z.object({
  id: z.string().max(64).default(""),
  title: z.string().max(200),
  description,
  pageTitle: z.string().max(200).optional(),
  order: z.number().default(0),
  items: z.array(formItem).max(100),
});

// Fields an admin edits on the job form. The storage code still normalises keys, labels and order.
const jobFields = {
  title: shortText,
  description: z.string().trim().max(20_000),
  qualifications: z.array(qualification).max(50),
  postingRequirements: z.array(postingRequirement).max(30),
  applicationFormSchema: z.array(formGroup).max(30),
  passingScore: z.number().min(0).max(100),
  deadline: z.coerce.date().nullable(),
  status: jobStatus,
  scoringBands: z.array(scoringBand).max(20),
};

export const createJobSchema = z.object({
  ...jobFields,
  qualifications: jobFields.qualifications.default([]),
  postingRequirements: jobFields.postingRequirements.default([]),
  applicationFormSchema: jobFields.applicationFormSchema.default([]),
  passingScore: jobFields.passingScore.default(75),
  status: jobStatus.default("DRAFT"),
  scoringBands: jobFields.scoringBands.optional(),
});

export const updateJobSchema = z.object(jobFields).partial().extend({ jobId: id });

export const jobIdInput = z.object({ jobId: id });
export const slugInput = z.object({ slug: z.string().trim().min(1).max(200) });
