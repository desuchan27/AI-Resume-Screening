import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { applicationFormGroup, applicationFormItem, jobPosting } from "@/db/schema";
import type { ApplicationFormGroup } from "@/types/application-form";

const APPLY = process.argv.includes("--apply");

function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

function normalizeSchema(value: ApplicationFormGroup[] | undefined): ApplicationFormGroup[] {
  if (!Array.isArray(value)) return [];

  const normalized: ApplicationFormGroup[] = [];

  for (const [groupIndex, group] of value.entries()) {
    const title = String(group.title || "").trim();
    if (!title) continue;

    const items: ApplicationFormGroup["items"] = [];

    for (const item of group.items || []) {
      const label = String(item.label || "").trim();
      const fieldKey = normalizeFieldKey(String(item.fieldKey || item.label || ""));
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
        isEnabled: item.isEnabled === undefined ? true : Boolean(item.isEnabled),
        isMandatory: Boolean(item.isMandatory),
        description: String(item.description || "").trim(),
        placeholder: String(item.placeholder || "").trim(),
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

  return normalized;
}

async function backfillApplicationFormBuilder(): Promise<void> {
  const jobs = await db
    .select({
      id: jobPosting.id,
      title: jobPosting.title,
      applicationFormSchema: jobPosting.applicationFormSchema,
    })
    .from(jobPosting);

  let scanned = 0;
  let migrated = 0;
  let skippedExisting = 0;
  let skippedNoSchema = 0;

  for (const job of jobs) {
    scanned += 1;

    const schema = normalizeSchema(
      Array.isArray(job.applicationFormSchema)
        ? (job.applicationFormSchema as ApplicationFormGroup[])
        : [],
    );

    if (schema.length === 0) {
      skippedNoSchema += 1;
      continue;
    }

    const [existingGroup] = await db
      .select({ id: applicationFormGroup.id })
      .from(applicationFormGroup)
      .where(eq(applicationFormGroup.jobPostingId, job.id))
      .limit(1);

    if (existingGroup) {
      skippedExisting += 1;
      continue;
    }

    if (!APPLY) {
      migrated += 1;
      console.log(`[dry-run] would migrate ${job.title} (${job.id})`);
      continue;
    }

    await db.transaction(async (tx) => {
      await tx.insert(applicationFormGroup).values(
        schema.map((group, groupIndex) => ({
          id: group.id,
          jobPostingId: job.id,
          title: group.title,
          description: group.description,
          pageTitle: group.pageTitle,
          order: groupIndex,
        })),
      );

      const itemRows = schema.flatMap((group) =>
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
    });

    migrated += 1;
    console.log(`[migrated] ${job.title} (${job.id})`);
  }

  console.log(
    APPLY
      ? "\nBackfill complete"
      : "\nDry run complete (no changes written; pass --apply to write)",
  );
  console.log(`scanned=${scanned}`);
  console.log(`${APPLY ? "migrated" : "wouldMigrate"}=${migrated}`);
  console.log(`skippedExisting=${skippedExisting}`);
  console.log(`skippedNoSchema=${skippedNoSchema}`);
}

backfillApplicationFormBuilder().catch((error) => {
  console.error("Backfill failed:", error);
  process.exitCode = 1;
});
