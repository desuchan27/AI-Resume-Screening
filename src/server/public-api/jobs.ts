import "server-only";
import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { applicationFormGroup, applicationFormItem, jobPosting, jobQualification, jobRequirement } from "@/db/schema";
import { toCanonicalFieldKey } from "@/lib/applicant-fields";
import { isPastDeadline } from "@/lib/dates";
import type { ApplicationFormGroup } from "@/types/application-form";
import type {
  PublicDocumentRequirement,
  PublicFormGroup,
  PublicJobDetail,
  PublicJobSummary,
} from "./contract";
import { PublicApiError } from "./errors";

const SUMMARY_LENGTH = 300;

const SYSTEM_FIELD_LABELS: Record<string, string> = {
  first_name: "First Name",
  middle_initial: "Middle Initial",
  last_name: "Last Name",
  email: "Email",
  phone: "Phone Number",
};

const FIRST_GROUP_FIELD_ORDER = ["first_name", "middle_initial", "last_name", "email", "phone"];

const publicJobColumns = {
  id: jobPosting.id,
  slug: jobPosting.slug,
  title: jobPosting.title,
  description: jobPosting.description,
  deadline: jobPosting.deadline,
  createdAt: jobPosting.createdAt,
};

type PublicJobRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  deadline: Date | null;
  createdAt: Date;
};

async function qualificationsByJob(jobIds: string[]): Promise<Map<string, string[]>> {
  const byJob = new Map<string, string[]>();
  if (jobIds.length === 0) return byJob;

  const rows = await db
    .select({ jobId: jobQualification.jobPostingId, name: jobQualification.name })
    .from(jobQualification)
    .where(inArray(jobQualification.jobPostingId, jobIds))
    .orderBy(asc(jobQualification.order));

  for (const row of rows) {
    byJob.set(row.jobId, [...(byJob.get(row.jobId) ?? []), row.name]);
  }
  return byJob;
}

function toSummary(job: PublicJobRow, qualifications: string[]): PublicJobSummary {
  return {
    id: job.id,
    slug: job.slug,
    title: job.title,
    summary: job.description.slice(0, SUMMARY_LENGTH).trimEnd(),
    deadline: job.deadline ? job.deadline.toISOString() : null,
    postedAt: job.createdAt.toISOString(),
    isClosed: isPastDeadline(job.deadline),
    qualifications,
  };
}

export async function listPublicJobs(): Promise<PublicJobSummary[]> {
  const jobs = await db
    .select(publicJobColumns)
    .from(jobPosting)
    .where(eq(jobPosting.status, "ACTIVE"))
    .orderBy(desc(jobPosting.createdAt));

  const qualifications = await qualificationsByJob(jobs.map((job) => job.id));
  return jobs.map((job) => toSummary(job, qualifications.get(job.id) ?? []));
}

/** Every form group with at least one item, items in admin order, as stored (disabled items included). */
export async function loadFormSchema(jobId: string): Promise<ApplicationFormGroup[]> {
  const groups = await db
    .select()
    .from(applicationFormGroup)
    .where(eq(applicationFormGroup.jobPostingId, jobId))
    .orderBy(asc(applicationFormGroup.order));

  const items = groups.length
    ? await db
        .select()
        .from(applicationFormItem)
        .where(inArray(applicationFormItem.groupId, groups.map((group) => group.id)))
        .orderBy(asc(applicationFormItem.order))
    : [];

  return groups
    .map((group, groupIndex): ApplicationFormGroup => ({
      id: group.id,
      title: group.title,
      description: group.description || "",
      pageTitle: group.pageTitle || "",
      order: Number.isFinite(group.order) ? Number(group.order) : groupIndex,
      items: items
        .filter((item) => item.groupId === group.id)
        .map((item) => ({
          id: item.id,
          label: item.label,
          fieldKey: item.fieldKey,
          type: item.type,
          isEnabled: item.isEnabled,
          isMandatory: item.isMandatory,
          description: item.description || "",
          placeholder: item.placeholder || "",
          aiIndicators: Array.isArray(item.aiIndicators) ? item.aiIndicators : [],
          options: Array.isArray(item.options) ? item.options : [],
          allowOther: item.allowOther,
          autoFillEnabled: item.autoFillEnabled,
          autoFillRequirementName: item.autoFillRequirementName || "",
        })),
    }))
    .filter((group) => group.items.length > 0);
}

// The first group always holds the applicant's name and contact fields: one of each, in a fixed
// order, with fixed labels, whatever the admin called them.
function normalizeFirstGroup(group: PublicFormGroup): PublicFormGroup {
  const seen = new Set<string>();
  const items = group.items.filter((item) => {
    if (!item.fieldKey) return false;
    if (!(item.fieldKey in SYSTEM_FIELD_LABELS)) return true;
    if (seen.has(item.fieldKey)) return false;
    seen.add(item.fieldKey);
    return true;
  });

  const rank = (fieldKey: string) => {
    const index = FIRST_GROUP_FIELD_ORDER.indexOf(fieldKey);
    return index === -1 ? FIRST_GROUP_FIELD_ORDER.length : index;
  };

  return {
    ...group,
    items: items
      .map((item) => ({ ...item, label: SYSTEM_FIELD_LABELS[item.fieldKey] || item.label }))
      .sort((a, b) => rank(a.fieldKey) - rank(b.fieldKey)),
  };
}

function toPublicFormSchema(schema: ApplicationFormGroup[]): PublicFormGroup[] {
  const groups = schema
    .map((group): PublicFormGroup => ({
      id: group.id,
      title: group.title,
      description: group.description ?? "",
      pageTitle: group.pageTitle ?? "",
      order: group.order,
      items: group.items
        .filter((item) => item.isEnabled !== false)
        .map((item) => ({
          id: item.id,
          label: item.label,
          fieldKey: toCanonicalFieldKey(item.fieldKey || item.label || ""),
          type: item.type,
          isMandatory: item.isMandatory,
          description: item.description ?? "",
          placeholder: item.placeholder ?? "",
          options: item.options ?? [],
          allowOther: item.allowOther ?? false,
          autoFillEnabled: item.autoFillEnabled ?? false,
          autoFillRequirementName: item.autoFillRequirementName ?? "",
        })),
    }))
    .filter((group) => group.items.length > 0);

  const [first, ...rest] = groups;
  return first ? [normalizeFirstGroup(first), ...rest] : [];
}

export async function loadDocumentRequirements(jobId: string): Promise<PublicDocumentRequirement[]> {
  const rows = await db
    .select({
      id: jobRequirement.id,
      name: jobRequirement.name,
      description: jobRequirement.description,
      isMandatory: jobRequirement.isMandatory,
      acceptsMultiple: jobRequirement.acceptsMultiple,
      fileTypes: jobRequirement.fileTypes,
      fileType: jobRequirement.fileType,
    })
    .from(jobRequirement)
    .where(eq(jobRequirement.jobPostingId, jobId))
    .orderBy(asc(jobRequirement.order));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    isMandatory: row.isMandatory ?? true,
    acceptsMultiple: row.acceptsMultiple ?? false,
    fileTypes: Array.isArray(row.fileTypes) && row.fileTypes.length > 0 ? row.fileTypes : [row.fileType],
  }));
}

async function findActiveJob(where: SQL): Promise<PublicJobRow> {
  const [job] = await db
    .select(publicJobColumns)
    .from(jobPosting)
    .where(and(where, eq(jobPosting.status, "ACTIVE")))
    .limit(1);

  if (!job) throw new PublicApiError("NOT_FOUND");
  return job;
}

async function toDetail(job: PublicJobRow): Promise<PublicJobDetail> {
  const [qualifications, schema, documentRequirements] = await Promise.all([
    qualificationsByJob([job.id]),
    loadFormSchema(job.id),
    loadDocumentRequirements(job.id),
  ]);

  return {
    ...toSummary(job, qualifications.get(job.id) ?? []),
    description: job.description,
    formSchema: toPublicFormSchema(schema),
    documentRequirements,
  };
}

export async function getPublicJob(slug: string): Promise<PublicJobDetail> {
  return toDetail(await findActiveJob(eq(jobPosting.slug, slug)));
}

export async function getPublicJobById(jobId: string): Promise<PublicJobDetail> {
  return toDetail(await findActiveJob(eq(jobPosting.id, jobId)));
}

// Drafts were never public, so they look missing; jobs that were public but have ended say so.
export async function requireOpenJob(jobId: string): Promise<PublicJobRow> {
  const [job] = await db
    .select({ ...publicJobColumns, status: jobPosting.status })
    .from(jobPosting)
    .where(eq(jobPosting.id, jobId))
    .limit(1);

  if (!job || job.status === "DRAFT") throw new PublicApiError("NOT_FOUND");
  if (job.status !== "ACTIVE" || isPastDeadline(job.deadline)) throw new PublicApiError("JOB_CLOSED");
  return job;
}

export async function loadPublicFormSchema(jobId: string): Promise<PublicFormGroup[]> {
  return toPublicFormSchema(await loadFormSchema(jobId));
}
