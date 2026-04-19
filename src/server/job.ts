"use server";

import { headers } from "next/headers";
import { db } from "@/db/drizzle";
import {
  jobPosting,
  jobQualification,
  jobRequirement,
  hiringBatch,
  jobApplication,
  applicationAttachment,
  applicationFormGroup,
  applicationFormItem,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { eq, like, and, isNull, inArray } from "drizzle-orm";
import { generateSlug, generateUniqueSlug } from "@/lib/utils";
import type { ApplicationFormGroup } from "@/types/application-form";
import {
  ensureAnalysisPromptTemplateSet,
  normalizeAnalysisPromptTemplate,
} from "@/lib/analysis-prompt-template";

const clampPassingScore = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 75;

const normalizeFieldKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");

const CONTACT_FIELD_CANONICAL_MAP: Record<string, "email" | "phone"> = {
  email: "email",
  email_address: "email",
  e_mail: "email",
  phone: "phone",
  phone_number: "phone",
  mobile: "phone",
  mobile_number: "phone",
  contact: "phone",
  contact_number: "phone",
};

const SYSTEM_FIELD_LABELS: Record<string, string> = {
  first_name: "First Name",
  middle_initial: "Middle Initial",
  last_name: "Last Name",
  email: "Email",
  phone: "Phone Number",
};

const SYSTEM_FIELD_KEYS = new Set(Object.keys(SYSTEM_FIELD_LABELS));
const LOCKED_NAME_FIELD_KEYS = new Set(["first_name", "middle_initial", "last_name"]);
const FIRST_GROUP_FIXED_FIELD_ORDER = [
  "first_name",
  "middle_initial",
  "last_name",
  "email",
  "phone",
] as const;

const toCanonicalFieldKey = (value: string) => {
  const normalized = normalizeFieldKey(value);
  return CONTACT_FIELD_CANONICAL_MAP[normalized] || normalized;
};

const normalizeAndDedupeFirstGroupSystemFields = (
  schema: ApplicationFormGroup[],
): ApplicationFormGroup[] => {
  if (schema.length === 0) return schema;

  const firstGroup = schema[0];
  const seenSystemKeys = new Set<string>();
  const fixedOrderMap: Map<string, number> = new Map(
    FIRST_GROUP_FIXED_FIELD_ORDER.map((fieldKey, index) => [fieldKey, index]),
  );

  const normalizedItems: ApplicationFormGroup["items"] = [];

  for (const item of firstGroup.items || []) {
    const canonicalFieldKey = toCanonicalFieldKey(item.fieldKey || item.label || "");
    if (!canonicalFieldKey) continue;

    const normalizedItem: ApplicationFormGroup["items"][number] = {
      ...item,
      fieldKey: canonicalFieldKey,
      label: SYSTEM_FIELD_LABELS[canonicalFieldKey] || item.label,
      isEnabled: LOCKED_NAME_FIELD_KEYS.has(canonicalFieldKey)
        ? true
        : item.isEnabled === undefined
          ? true
          : Boolean(item.isEnabled),
    };

    if (SYSTEM_FIELD_KEYS.has(normalizedItem.fieldKey)) {
      if (seenSystemKeys.has(normalizedItem.fieldKey)) {
        continue;
      }
      seenSystemKeys.add(normalizedItem.fieldKey);
    }

    normalizedItems.push(normalizedItem);
  }

  normalizedItems.sort((a, b) => {
    const aOrder = fixedOrderMap.get(a.fieldKey);
    const bOrder = fixedOrderMap.get(b.fieldKey);
    if (aOrder === undefined && bOrder === undefined) return 0;
    if (aOrder === undefined) return 1;
    if (bOrder === undefined) return -1;
    return aOrder - bOrder;
  });

  return [
    {
      ...firstGroup,
      items: normalizedItems,
    },
    ...schema.slice(1),
  ];
};

const normalizeApplicationFormSchemaForStorage = (
  value: ApplicationFormGroup[] | undefined,
): ApplicationFormGroup[] => {
  if (!Array.isArray(value)) return [];

  const normalized: ApplicationFormGroup[] = [];

  for (const [groupIndex, group] of value.entries()) {
    const title = String(group.title || "").trim();
    if (!title) continue;

    const items: ApplicationFormGroup["items"] = [];

    for (const item of group.items || []) {
      const label = String(item.label || "").trim();
      const fieldKey = toCanonicalFieldKey(String(item.fieldKey || item.label || ""));
      if (!label || !fieldKey) continue;

      const type: ApplicationFormGroup["items"][number]["type"] =
        item.type === "textarea" ||
        item.type === "radio" ||
        item.type === "consent" ||
        item.type === "multiCheckbox"
          ? item.type
          : "text";

      items.push({
        id: String(item.id || crypto.randomUUID()),
        label,
        fieldKey,
        type,
        isEnabled: LOCKED_NAME_FIELD_KEYS.has(fieldKey)
          ? true
          : item.isEnabled === undefined
            ? true
            : Boolean(item.isEnabled),
        isMandatory: Boolean(item.isMandatory),
        description: String(item.description || "").trim(),
        placeholder: String(item.placeholder || "").trim(),
        aiIndicators: Array.isArray(item.aiIndicators)
          ? item.aiIndicators.map((indicator) => String(indicator || "").trim()).filter(Boolean)
          : [],
        options: Array.isArray(item.options)
          ? item.options.map((option) => String(option || "").trim()).filter(Boolean)
          : [],
        allowOther: Boolean(item.allowOther),
        autoFillEnabled: Boolean(item.autoFillEnabled),
        autoFillRequirementName: String(item.autoFillRequirementName || "").trim(),
      });
    }

    if (items.length === 0) continue;

    normalized.push({
      id: String(group.id || crypto.randomUUID()),
      title,
      description: String(group.description || "").trim(),
      pageTitle: String(group.pageTitle || "").trim(),
      order: groupIndex,
      items,
    });
  }

  return normalizeAndDedupeFirstGroupSystemFields(normalized);
};

export const createJob = async (
  title: string,
  description: string,
  qualifications: { name: string; description?: string; weight?: number }[] = [],
  postingRequirements: { name: string; description?: string; isMandatory?: boolean; acceptsMultiple?: boolean; fileType?: "image" | "pdf"; fileTypes?: ("image" | "pdf")[] }[] = [],
  applicationFormSchema: ApplicationFormGroup[] = [],
  passingScore: number = 75,
  deadline: Date | null,
  status: "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED" = "DRAFT",
  analysisPromptTemplate?: string,
  analysisPromptTemplateDraft?: string,
  analysisPromptTemplates?: Array<{ id?: string; name?: string; template?: string }>,
  activeAnalysisPromptTemplateId?: string | null,
) => {
  try {
    const normalizedPassingScore = clampPassingScore(passingScore);
    const normalizedFormSchema = normalizeApplicationFormSchemaForStorage(applicationFormSchema);

    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in to create a job");
    }

    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can create job postings");
    }

    // Use transaction to ensure all-or-nothing operation
    const result = await db.transaction(async (tx) => {
      // 1. Generate unique slug from title
      const baseSlug = generateSlug(title);
      
      // Check for existing slugs with similar pattern
      const existingJobs = await tx
        .select({ slug: jobPosting.slug })
        .from(jobPosting)
        .where(like(jobPosting.slug, `${baseSlug}%`));
      
      const existingSlugs = existingJobs.map(job => job.slug);
      const uniqueSlug = generateUniqueSlug(baseSlug, existingSlugs);

      // 2. Create job posting
      const jobId = crypto.randomUUID();
      const promptSet = ensureAnalysisPromptTemplateSet({
        templates: analysisPromptTemplates,
        activeTemplateId: activeAnalysisPromptTemplateId,
        fallbackTemplate: analysisPromptTemplate,
      });

      const normalizedDraftPromptTemplate = normalizeAnalysisPromptTemplate(
        analysisPromptTemplateDraft ?? promptSet.activeTemplate,
      );
      const [newJob] = await tx
        .insert(jobPosting)
        .values({
          id: jobId,
          title,
          slug: uniqueSlug,
          description,
          aiPromptTemplate: promptSet.activeTemplate,
          aiPromptTemplateDraft: normalizedDraftPromptTemplate,
          aiPromptTemplates: promptSet.templates,
          activeAiPromptTemplateId: promptSet.activeTemplateId,
          status,
          deadline,
          passingScore: normalizedPassingScore,
          createdBy: session.user.id,
        })
        .returning();

      // 2. Insert weighted qualifications
      if (qualifications.length > 0) {
        let qOrder = 0;
        await tx.insert(jobQualification).values(
          qualifications.map((q) => ({
            id: crypto.randomUUID(),
            jobPostingId: jobId,
            name: q.name,
            description: q.description,
            weight: q.weight ?? 0,
            order: qOrder++,
          })),
        );
      }

      // 3. Insert posting requirements
      if (postingRequirements.length > 0) {
        let order = 0;
        for (const req of postingRequirements) {
          const newReqId = crypto.randomUUID();
          const nextFileTypes = req.fileTypes && req.fileTypes.length > 0
            ? req.fileTypes
            : [req.fileType ?? "pdf"];
          await tx.insert(jobRequirement).values({
            id: newReqId,
            jobPostingId: jobId,
            name: req.name,
            description: req.description,
            isMandatory: req.isMandatory ?? true,
            acceptsMultiple: req.acceptsMultiple ?? false,
            fileType: nextFileTypes[0] ?? "pdf",
            fileTypes: nextFileTypes,
            order: order++,
          });
        }
      }

      // 4. Insert normalized application form schema
      if (normalizedFormSchema.length > 0) {
        await tx.insert(applicationFormGroup).values(
          normalizedFormSchema.map((group, groupIndex) => ({
            id: group.id,
            jobPostingId: jobId,
            title: group.title,
            description: group.description,
            pageTitle: group.pageTitle,
            order: groupIndex,
          })),
        );

        const itemRows = normalizedFormSchema.flatMap((group) =>
          (group.items || []).map((item, itemIndex) => ({
            id: item.id,
            groupId: group.id,
            label: item.label,
            fieldKey: item.fieldKey,
            type: item.type,
            isEnabled: item.isEnabled === undefined ? true : Boolean(item.isEnabled),
            isMandatory: Boolean(item.isMandatory),
            description: item.description,
            placeholder: item.placeholder,
            aiIndicators: item.aiIndicators || [],
            options: item.options || [],
            allowOther: Boolean(item.allowOther),
            autoFillEnabled: Boolean(item.autoFillEnabled),
            autoFillRequirementName: item.autoFillRequirementName || null,
            order: itemIndex,
          })),
        );

        if (itemRows.length > 0) {
          await tx.insert(applicationFormItem).values(itemRows);
        }
      }

      // Note: Batches are created when the job is CLOSED, not when ACTIVE
      // Applications submitted while job is ACTIVE have null batchId

      return newJob;
    });

    return { success: true, job: result };
  } catch (error) {
    console.error("Error creating job:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to create job posting. Please try again.",
    };
  }
};

export const updateJob = async (
  jobId: string,
  data: {
    title?: string;
    description?: string;
    analysisPromptTemplate?: string;
    analysisPromptTemplateDraft?: string;
    analysisPromptTemplates?: Array<{ id?: string; name?: string; template?: string }>;
    activeAnalysisPromptTemplateId?: string | null;
    qualifications?: { name: string; description?: string; weight?: number }[];
    postingRequirements?: { name: string; description?: string; isMandatory?: boolean; acceptsMultiple?: boolean; fileType?: "image" | "pdf"; fileTypes?: ("image" | "pdf")[] }[];
    applicationFormSchema?: ApplicationFormGroup[];
    passingScore?: number;
    deadline?: Date | null;
    status?: "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED";
  }
) => {
  try {
    const normalizedFormSchema =
      data.applicationFormSchema === undefined
        ? undefined
        : normalizeApplicationFormSchemaForStorage(data.applicationFormSchema);

    // Check if user is authenticated
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in to update a job");
    }

    // Check if user is admin or superadmin
    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can update job postings");
    }

    // Use transaction to ensure all-or-nothing operation
    const updatedJob = await db.transaction(async (tx) => {
      // 0. Get current job to check status change
      const [currentJob] = await tx
        .select()
        .from(jobPosting)
        .where(eq(jobPosting.id, jobId))
        .limit(1);

      if (!currentJob) {
        throw new Error("Job posting not found");
      }

      // 1. Update job posting
      const postingPatch: {
        title?: string;
        description?: string;
        aiPromptTemplate?: string;
        aiPromptTemplateDraft?: string;
        aiPromptTemplates?: Array<{ id: string; name: string; template: string }>;
        activeAiPromptTemplateId?: string;
        deadline?: Date | null;
        passingScore?: number;
        status?: "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED";
      } = {
        title: data.title,
        description: data.description,
        deadline: data.deadline,
        passingScore:
          data.passingScore === undefined
            ? undefined
            : clampPassingScore(data.passingScore),
        status: data.status,
      };

      const shouldUpdatePromptSet =
        data.analysisPromptTemplate !== undefined ||
        data.analysisPromptTemplateDraft !== undefined ||
        data.analysisPromptTemplates !== undefined ||
        data.activeAnalysisPromptTemplateId !== undefined;

      if (shouldUpdatePromptSet) {
        const promptSet = ensureAnalysisPromptTemplateSet({
          templates:
            data.analysisPromptTemplates === undefined
              ? currentJob.aiPromptTemplates
              : data.analysisPromptTemplates,
          activeTemplateId:
            data.activeAnalysisPromptTemplateId === undefined
              ? currentJob.activeAiPromptTemplateId
              : data.activeAnalysisPromptTemplateId,
          fallbackTemplate:
            data.analysisPromptTemplate === undefined
              ? currentJob.aiPromptTemplate
              : data.analysisPromptTemplate,
        });

        postingPatch.aiPromptTemplate = promptSet.activeTemplate;
        postingPatch.aiPromptTemplates = promptSet.templates;
        postingPatch.activeAiPromptTemplateId = promptSet.activeTemplateId;
        postingPatch.aiPromptTemplateDraft =
          data.analysisPromptTemplateDraft === undefined
            ? promptSet.activeTemplate
            : normalizeAnalysisPromptTemplate(data.analysisPromptTemplateDraft);
      }

      const [job] = await tx
        .update(jobPosting)
        .set(postingPatch)
        .where(eq(jobPosting.id, jobId))
        .returning();

      // Handle Batch Logic on Status Change
      if (data.status && data.status !== currentJob.status) {
        // Closing: Create batch, assign all unbatched applications, mark PENDING as FAILED
        if (data.status === "CLOSED") {
          const closedAt = new Date();
          
          // Auto-update deadline to today if deadline is in the future
          const currentDeadline = data.deadline || currentJob.deadline;
          if (currentDeadline && new Date(currentDeadline) > closedAt) {
            await tx
              .update(jobPosting)
              .set({ deadline: closedAt })
              .where(eq(jobPosting.id, jobId));
          }

          // 1. Create a new batch for this closing
          const newBatchId = crypto.randomUUID();
          await tx.insert(hiringBatch).values({
            id: newBatchId,
            jobPostingId: jobId,
            jobSlugSnapshot: currentJob.slug, // For URL routing even if job is deleted
            name: `Batch - ${closedAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
            jobTitleSnapshot: data.title || currentJob.title,
            jobDescriptionSnapshot: data.description || currentJob.description,
            closedAt: closedAt,
          });

          // 2. Assign all applications with null batchId to this new batch
          await tx
            .update(jobApplication)
            .set({ batchId: newBatchId })
            .where(
              and(
                eq(jobApplication.jobPostingId, jobId),
                isNull(jobApplication.batchId)
              )
            );

          // 3. Mark all PENDING applications as UNQUALIFIED
          await tx
            .update(jobApplication)
            .set({ status: "UNQUALIFIED" })
            .where(
              and(
                eq(jobApplication.jobPostingId, jobId),
                eq(jobApplication.status, "PENDING")
              )
            );
        }
        // Archiving: No special batch handling needed (batches are created on CLOSED)
        // Activating: No batch creation needed - applications start unbatched
      }

      // 2. Update qualifications
      if (data.qualifications) {
        await tx.delete(jobQualification).where(eq(jobQualification.jobPostingId, jobId));
        if (data.qualifications.length > 0) {
          let qOrder = 0;
          await tx.insert(jobQualification).values(
            data.qualifications.map((q) => ({
              id: crypto.randomUUID(),
              jobPostingId: jobId,
              name: q.name,
              description: q.description,
              weight: q.weight ?? 0,
              order: qOrder++,
            })),
          );
        }
      }

      // 3. Update posting requirements
      if (data.postingRequirements) {
        const existingRequirementRows = await tx
          .select({ id: jobRequirement.id })
          .from(jobRequirement)
          .where(eq(jobRequirement.jobPostingId, jobId));

        const existingRequirementIds = existingRequirementRows.map((row) => row.id);

        if (existingRequirementIds.length > 0) {
          // Preserve historical applications by detaching requirement links before replacing requirements.
          await tx
            .update(applicationAttachment)
            .set({ jobRequirementId: null })
            .where(inArray(applicationAttachment.jobRequirementId, existingRequirementIds));
        }

        await tx.delete(jobRequirement).where(eq(jobRequirement.jobPostingId, jobId));
        
        if (data.postingRequirements.length > 0) {
          let order = 0;
          for (const req of data.postingRequirements) {
            const newReqId = crypto.randomUUID();
            const nextFileTypes = req.fileTypes && req.fileTypes.length > 0
              ? req.fileTypes
              : [req.fileType ?? "pdf"];
            await tx.insert(jobRequirement).values({
              id: newReqId,
              jobPostingId: jobId,
              name: req.name,
              description: req.description,
              isMandatory: req.isMandatory ?? true,
              acceptsMultiple: req.acceptsMultiple ?? false,
              fileType: nextFileTypes[0] ?? "pdf",
              fileTypes: nextFileTypes,
              order: order++,
            });
          }
        }
      }

      // 4. Update normalized application form schema tables
      if (normalizedFormSchema !== undefined) {
        await tx
          .delete(applicationFormGroup)
          .where(eq(applicationFormGroup.jobPostingId, jobId));

        if (normalizedFormSchema.length > 0) {
          await tx.insert(applicationFormGroup).values(
            normalizedFormSchema.map((group, groupIndex) => ({
              id: group.id,
              jobPostingId: jobId,
              title: group.title,
              description: group.description,
              pageTitle: group.pageTitle,
              order: groupIndex,
            })),
          );

          const itemRows = normalizedFormSchema.flatMap((group) =>
            (group.items || []).map((item, itemIndex) => ({
              id: item.id,
              groupId: group.id,
              label: item.label,
              fieldKey: item.fieldKey,
              type: item.type,
              isEnabled: item.isEnabled === undefined ? true : Boolean(item.isEnabled),
              isMandatory: Boolean(item.isMandatory),
              description: item.description,
              placeholder: item.placeholder,
              aiIndicators: item.aiIndicators || [],
              options: item.options || [],
              allowOther: Boolean(item.allowOther),
              autoFillEnabled: Boolean(item.autoFillEnabled),
              autoFillRequirementName: item.autoFillRequirementName || null,
              order: itemIndex,
            })),
          );

          if (itemRows.length > 0) {
            await tx.insert(applicationFormItem).values(itemRows);
          }
        }
      }

      return job;
    });

    return { success: true, job: updatedJob };
  } catch (error) {
    console.error("Error updating job:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to update job posting. Please try again.",
    };
  }
};

export const getJobs = async () => {
  try {
    // Get all job postings with creator information and application counts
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
          }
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
      // Only count current applicants (batchId is null)
      applicationCount: job.applications.filter(app => app.batchId === null).length,
      updatedBy: job.creator
        ? `${job.creator.firstName} ${job.creator.lastName}`
        : "Unknown",
      latestBatchClosedAt: job.batches[0]?.closedAt || null,
      latestBatchSlug: job.batches[0]?.jobSlugSnapshot || null,
      latestBatchId: job.batches[0]?.id || null,
    }));

    return { success: true, jobs: jobsWithCount };
  } catch (error) {
    console.error("Error fetching jobs:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch job postings. Please try again.",
    };
  }
};

export const getJobBySlug = async (slug: string) => {
  try {
    // Get job posting by slug
    const [job] = await db
      .select()
      .from(jobPosting)
      .where(eq(jobPosting.slug, slug))
      .limit(1);

    if (!job) {
      return { success: false, message: "Job not found" };
    }

    // Get qualifications
    const qualifications = await db
      .select()
      .from(jobQualification)
      .where(eq(jobQualification.jobPostingId, job.id))
      .orderBy(jobQualification.order);

    // Get posting requirements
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
          .where(inArray(applicationFormItem.groupId, formGroups.map((group) => group.id)))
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

    const normalizedSchema = normalizeAndDedupeFirstGroupSystemFields(
      normalizedSchemaFromTables,
    );

    return {
      success: true,
      job: {
        ...job,
        ...(() => {
          const promptSet = ensureAnalysisPromptTemplateSet({
            templates: job.aiPromptTemplates,
            activeTemplateId: job.activeAiPromptTemplateId,
            fallbackTemplate: job.aiPromptTemplate,
          });

          return {
            aiPromptTemplate: promptSet.activeTemplate,
            aiPromptTemplateDraft: normalizeAnalysisPromptTemplate(
              job.aiPromptTemplateDraft || promptSet.activeTemplate,
            ),
            aiPromptTemplates: promptSet.templates,
            activeAiPromptTemplateId: promptSet.activeTemplateId,
          };
        })(),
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
          fileTypes:
            (Array.isArray(req.fileTypes) && req.fileTypes.length > 0
              ? req.fileTypes
              : [req.fileType]) as ("image" | "pdf")[],
          fileType: req.fileType,
        })),
        applicationFormSchema: normalizedSchema,
      },
    };
  } catch (error) {
    console.error("Error fetching job:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch job posting. Please try again.",
    };
  }
};

export const deleteJob = async (jobId: string) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in to delete a job");
    }

    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can delete job postings");
    }

    // Use transaction to ensure all-or-nothing operation
    await db.transaction(async (tx) => {
      // jobRequirement cascade handles files; jobPosting cascade handles requirements
      await tx.delete(jobQualification).where(eq(jobQualification.jobPostingId, jobId));
      await tx.delete(jobRequirement).where(eq(jobRequirement.jobPostingId, jobId));
      await tx.delete(jobPosting).where(eq(jobPosting.id, jobId));
    });

    return { success: true, message: "Job deleted successfully" };
  } catch (error) {
    console.error("Error deleting job:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to delete job",
    };
  }
};

// ========== PIN/UNPIN JOBS ==========

import { pinnedJob } from "@/db/schema";

export async function pinJob(jobId: string): Promise<{
  success: boolean;
  message?: string;
}> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return { success: false, message: "Unauthorized" };
    }

    // Check if already pinned
    const existing = await db.query.pinnedJob.findFirst({
      where: and(
        eq(pinnedJob.userId, session.user.id),
        eq(pinnedJob.jobPostingId, jobId)
      ),
    });

    if (existing) {
      return { success: true, message: "Job already pinned" };
    }

    await db.insert(pinnedJob).values({
      id: crypto.randomUUID(),
      userId: session.user.id,
      jobPostingId: jobId,
    });

    return { success: true, message: "Job pinned successfully" };
  } catch (error) {
    console.error("Error pinning job:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to pin job.",
    };
  }
}

export async function unpinJob(jobId: string): Promise<{
  success: boolean;
  message?: string;
}> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return { success: false, message: "Unauthorized" };
    }

    await db
      .delete(pinnedJob)
      .where(
        and(
          eq(pinnedJob.userId, session.user.id),
          eq(pinnedJob.jobPostingId, jobId)
        )
      );

    return { success: true, message: "Job unpinned successfully" };
  } catch (error) {
    console.error("Error unpinning job:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to unpin job.",
    };
  }
}
