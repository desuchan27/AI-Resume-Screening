"use server";

import { db } from "@/db/drizzle";
import {
  jobPosting,
  jobQualification,
  jobScoringBand,
  jobRequirement,
  hiringBatch,
  jobApplication,
  applicationAttachment,
  applicationFormGroup,
  applicationFormItem,
  pinnedJob,
} from "@/db/schema";
import { createJobSchema, jobIdInput, updateJobSchema } from "@/schemas/job";
import { ActionError, defineAction } from "@/server/actions/define-action";
import { eq, like, and, isNull, inArray } from "drizzle-orm";
import { generateSlug, generateUniqueSlug } from "@/lib/utils";
import { DEFAULT_BARS_SCORING_BANDS } from "@/lib/analysis-prompt-template";
import { clampPassingScore, normalizeApplicationFormSchemaForStorage } from "@/lib/job-form-schema";


export const createJob = defineAction({
  name: "createJob",
  access: "ADMIN",
  input: createJobSchema,
  handler: async (
    { title, description, qualifications, postingRequirements, applicationFormSchema, passingScore, deadline, status, scoringBands },
    { session },
  ) => {
    const normalizedPassingScore = clampPassingScore(passingScore);
    const normalizedFormSchema = normalizeApplicationFormSchemaForStorage(applicationFormSchema);

    const result = await db.transaction(async (tx) => {
      const baseSlug = generateSlug(title);
      
      const existingJobs = await tx
        .select({ slug: jobPosting.slug })
        .from(jobPosting)
        .where(like(jobPosting.slug, `${baseSlug}%`));
      
      const existingSlugs = existingJobs.map(job => job.slug);
      const uniqueSlug = generateUniqueSlug(baseSlug, existingSlugs);

      const jobId = crypto.randomUUID();
      const [newJob] = await tx
        .insert(jobPosting)
        .values({
          id: jobId,
          title,
          slug: uniqueSlug,
          description,
          status,
          deadline,
          passingScore: normalizedPassingScore,
          createdBy: session.user.id,
        })
        .returning();

      const bands = scoringBands && scoringBands.length > 0 ? scoringBands : DEFAULT_BARS_SCORING_BANDS;
      await tx.insert(jobScoringBand).values(
        bands.map((band, index) => ({
          id: crypto.randomUUID(),
          jobPostingId: jobId,
          minScore: band.minScore,
          maxScore: band.maxScore,
          label: band.label,
          description: band.description,
          order: index,
        })),
      );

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

      // Applications to an ACTIVE job have no batch; the batch is created when the job is CLOSED.

      return newJob;
    });

    return result;
  },
});

export const updateJob = defineAction({
  name: "updateJob",
  access: "ADMIN",
  input: updateJobSchema,
  handler: async ({ jobId, ...data }) => {
    const normalizedFormSchema =
      data.applicationFormSchema === undefined
        ? undefined
        : normalizeApplicationFormSchemaForStorage(data.applicationFormSchema);

    const updatedJob = await db.transaction(async (tx) => {
      const [currentJob] = await tx
        .select()
        .from(jobPosting)
        .where(eq(jobPosting.id, jobId))
        .limit(1);

      if (!currentJob) {
        throw new ActionError("NOT_FOUND", "Job posting not found.");
      }

      const [job] = await tx
        .update(jobPosting)
        .set({
          title: data.title,
          description: data.description,
          deadline: data.deadline,
          passingScore:
            data.passingScore === undefined
              ? undefined
              : clampPassingScore(data.passingScore),
          status: data.status,
        })
        .where(eq(jobPosting.id, jobId))
        .returning();

      if (data.scoringBands) {
        await tx.delete(jobScoringBand).where(eq(jobScoringBand.jobPostingId, jobId));
        const bands = data.scoringBands.length > 0 ? data.scoringBands : DEFAULT_BARS_SCORING_BANDS;
        await tx.insert(jobScoringBand).values(
          bands.map((band, index) => ({
            id: crypto.randomUUID(),
            jobPostingId: jobId,
            minScore: band.minScore,
            maxScore: band.maxScore,
            label: band.label,
            description: band.description,
            order: index,
          })),
        );
      }

      if (data.status && data.status !== currentJob.status) {
        // Closing archives the open applications into a new batch and marks the PENDING ones UNQUALIFIED.
        if (data.status === "CLOSED") {
          const closedAt = new Date();
          
          // A job closed before its deadline gets today as its deadline.
          const currentDeadline = data.deadline || currentJob.deadline;
          if (currentDeadline && new Date(currentDeadline) > closedAt) {
            await tx
              .update(jobPosting)
              .set({ deadline: closedAt })
              .where(eq(jobPosting.id, jobId));
          }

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

          await tx
            .update(jobApplication)
            .set({ batchId: newBatchId })
            .where(
              and(
                eq(jobApplication.jobPostingId, jobId),
                isNull(jobApplication.batchId)
              )
            );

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
      }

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

    return updatedJob;
  },
});

export const deleteJob = defineAction({
  name: "deleteJob",
  access: "ADMIN",
  input: jobIdInput,
  handler: async ({ jobId }) => {
    await db.transaction(async (tx) => {
      // jobRequirement cascade handles files; jobPosting cascade handles requirements
      await tx.delete(jobQualification).where(eq(jobQualification.jobPostingId, jobId));
      await tx.delete(jobRequirement).where(eq(jobRequirement.jobPostingId, jobId));
      await tx.delete(jobPosting).where(eq(jobPosting.id, jobId));
    });


  },
});

export const pinJob = defineAction({
  name: "pinJob",
  access: "ADMIN",
  input: jobIdInput,
  handler: async ({ jobId }, { session }) => {
    const existing = await db.query.pinnedJob.findFirst({
      where: and(
        eq(pinnedJob.userId, session.user.id),
        eq(pinnedJob.jobPostingId, jobId)
      ),
    });

    if (existing) return;

    await db.insert(pinnedJob).values({
      id: crypto.randomUUID(),
      userId: session.user.id,
      jobPostingId: jobId,
    });


  },
});

export const unpinJob = defineAction({
  name: "unpinJob",
  access: "ADMIN",
  input: jobIdInput,
  handler: async ({ jobId }, { session }) => {
    await db
      .delete(pinnedJob)
      .where(
        and(
          eq(pinnedJob.userId, session.user.id),
          eq(pinnedJob.jobPostingId, jobId)
        )
      );


  },
});
