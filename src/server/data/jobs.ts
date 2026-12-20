import { toCanonicalFieldKey } from "@/lib/form-fields";
import "server-only";
import { cache } from "react";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db/drizzle";
import {
  applicationFormGroup,
  applicationFormItem,
  jobPosting,
  jobQualification,
  jobRequirement,
  jobScoringBand,
} from "@/db/schema";
import { DEFAULT_BARS_SCORING_BANDS } from "@/lib/scoring-bands";
import { clampPassingScore, normalizeAndDedupeFirstGroupSystemFields } from "@/lib/job-form-schema";
import { requireRole } from "@/server/auth/guards";
import type { ApplicationFormGroup } from "@/types/application-form";

export const listJobs = cache(async () => {
  await requireRole("ADMIN");

  const jobs = await db.query.jobPosting.findMany({
    columns: {
      id: true,
      title: true,
      slug: true,
      description: true,
      status: true,
      deadline: true,
      passingScore: true,
      createdBy: true,
      createdAt: true,
      updatedAt: true,
    },
    with: {
      creator: {
        columns: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
      applications: {
        columns: {
          id: true,
          batchId: true,
        },
      },
      batches: {
        orderBy: (batch, { desc }) => [desc(batch.closedAt)],
        limit: 1,
        columns: {
          closedAt: true,
          jobSlugSnapshot: true,
          id: true,
        },
      },
    },
    orderBy: (jobPosting, { desc }) => [desc(jobPosting.updatedAt)],
  });

  const jobsWithCount = jobs.map((job) => ({
    id: job.id,
    title: job.title,
    slug: job.slug,
    description: job.description,
    passingScore: job.passingScore,
    status: job.status,
    deadline: job.deadline,
    createdBy: job.createdBy,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    applicationCount: job.applications.filter((app) => app.batchId === null).length,
    updatedBy: job.creator ? `${job.creator.firstName} ${job.creator.lastName}` : "Unknown",
    latestBatchClosedAt: job.batches[0]?.closedAt || null,
    latestBatchSlug: job.batches[0]?.jobSlugSnapshot || null,
    latestBatchId: job.batches[0]?.id || null,
  }));

  return jobsWithCount;
});

export type JobListItem = Awaited<ReturnType<typeof listJobs>>[number];

export const getJobBySlug = cache(async (slug: string) => {
  await requireRole("ADMIN");
  if (!slug || slug.length > 200) return null;

  const [job] = await db
    .select({
      id: jobPosting.id,
      title: jobPosting.title,
      slug: jobPosting.slug,
      description: jobPosting.description,
      status: jobPosting.status,
      deadline: jobPosting.deadline,
      passingScore: jobPosting.passingScore,
      createdBy: jobPosting.createdBy,
      createdAt: jobPosting.createdAt,
      updatedAt: jobPosting.updatedAt,
    })
    .from(jobPosting)
    .where(eq(jobPosting.slug, slug))
    .limit(1);

  if (!job) return null;

  const qualifications = await db
    .select()
    .from(jobQualification)
    .where(eq(jobQualification.jobPostingId, job.id))
    .orderBy(jobQualification.order);

  const requirements = await db
    .select()
    .from(jobRequirement)
    .where(eq(jobRequirement.jobPostingId, job.id))
    .orderBy(jobRequirement.order);

  const formGroups = await db
    .select()
    .from(applicationFormGroup)
    .where(eq(applicationFormGroup.jobPostingId, job.id))
    .orderBy(applicationFormGroup.order);

  const formItems = formGroups.length
    ? await db
        .select()
        .from(applicationFormItem)
        .where(
          inArray(
            applicationFormItem.groupId,
            formGroups.map((group) => group.id),
          ),
        )
        .orderBy(applicationFormItem.order)
    : [];

  const itemsByGroup = new Map<string, typeof formItems>();
  for (const item of formItems) {
    const current = itemsByGroup.get(item.groupId) || [];
    current.push(item);
    itemsByGroup.set(item.groupId, current);
  }

  const normalizedSchemaFromTables: ApplicationFormGroup[] = formGroups
    .map((group, groupIndex) => {
      const items = (itemsByGroup.get(group.id) || [])
        .sort((a, b) => (a.order || 0) - (b.order || 0))
        .map((item) => ({
          id: item.id,
          label: item.label,
          fieldKey: toCanonicalFieldKey(item.fieldKey),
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
        }));

      if (items.length === 0) return null;

      return {
        id: group.id,
        title: group.title,
        description: group.description || "",
        pageTitle: group.pageTitle || "",
        order: Number.isFinite(group.order) ? Number(group.order) : groupIndex,
        items,
      } as ApplicationFormGroup;
    })
    .filter((group): group is ApplicationFormGroup => Boolean(group));

  const normalizedSchema = normalizeAndDedupeFirstGroupSystemFields(normalizedSchemaFromTables);

  const storedBands = await db
    .select()
    .from(jobScoringBand)
    .where(eq(jobScoringBand.jobPostingId, job.id))
    .orderBy(jobScoringBand.order);

  const scoringBands =
    storedBands.length > 0
      ? storedBands.map((b) => ({
          id: b.id,
          minScore: b.minScore,
          maxScore: b.maxScore,
          label: b.label,
          description: b.description,
          order: b.order,
        }))
      : DEFAULT_BARS_SCORING_BANDS.map((b, i) => ({ ...b, id: "", order: i }));

  return {
    ...job,
    scoringBands,
    passingScore: clampPassingScore(job.passingScore),
    qualifications: qualifications.map((q) => ({
      id: q.id,
      name: q.name,
      description: q.description,
      weight: q.weight,
    })),
    postingRequirements: requirements.map((req) => ({
      id: req.id,
      name: req.name,
      description: req.description,
      isMandatory: req.isMandatory,
      acceptsMultiple: req.acceptsMultiple,
      fileTypes: (Array.isArray(req.fileTypes) && req.fileTypes.length > 0
        ? req.fileTypes
        : [req.fileType]) as ("image" | "pdf")[],
      fileType: req.fileType,
    })),
    applicationFormSchema: normalizedSchema,
  };
});

export type JobDetail = NonNullable<Awaited<ReturnType<typeof getJobBySlug>>>;
