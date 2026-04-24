import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { applicationFormGroup, applicationFormItem, jobPosting, jobRequirement } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import type { ApplicationFormGroup } from "@/types/application-form";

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
const FIRST_GROUP_FIXED_FIELD_ORDER = [
  "first_name",
  "middle_initial",
  "last_name",
  "email",
  "phone",
] as const;

function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

function toCanonicalFieldKey(value: string): string {
  const normalized = normalizeFieldKey(value);
  return CONTACT_FIELD_CANONICAL_MAP[normalized] || normalized;
}

function normalizeAndDedupeFirstGroupSystemFields(
  schema: ApplicationFormGroup[],
): ApplicationFormGroup[] {
  if (schema.length === 0) return schema;

  const firstGroup = schema[0];
  const seenSystemKeys = new Set<string>();
  const fixedOrderMap: Map<string, number> = new Map(
    FIRST_GROUP_FIXED_FIELD_ORDER.map((fieldKey, index) => [fieldKey, index]),
  );

  const normalizedItems: ApplicationFormGroup["items"] = [];
  for (const item of firstGroup.items || []) {
    if (item.isEnabled === false) continue;

    const canonicalFieldKey = toCanonicalFieldKey(item.fieldKey || item.label || "");
    if (!canonicalFieldKey) continue;

    if (SYSTEM_FIELD_KEYS.has(canonicalFieldKey)) {
      if (seenSystemKeys.has(canonicalFieldKey)) continue;
      seenSystemKeys.add(canonicalFieldKey);
    }

    normalizedItems.push({
      ...item,
      fieldKey: canonicalFieldKey,
      isEnabled: item.isEnabled === undefined ? true : Boolean(item.isEnabled),
      label: SYSTEM_FIELD_LABELS[canonicalFieldKey] || item.label,
    });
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
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders() });
}

export async function GET(req: NextRequest) {
  try {
    const jobId = req.nextUrl.searchParams.get("jobId");

    if (!jobId) {
      return NextResponse.json(
        { error: "Missing required query param: jobId" },
        { status: 400, headers: corsHeaders() },
      );
    }

    const [job] = await db
      .select({
        id: jobPosting.id,
        title: jobPosting.title,
        description: jobPosting.description,
        passingScore: jobPosting.passingScore,
        deadline: jobPosting.deadline,
        status: jobPosting.status,
      })
      .from(jobPosting)
      .where(eq(jobPosting.id, jobId))
      .limit(1);

    if (!job) {
      return NextResponse.json(
        { error: "Job posting not found" },
        { status: 404, headers: corsHeaders() },
      );
    }

    const requirements = await db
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
      .orderBy(jobRequirement.order);

    const formGroups = await db
      .select()
      .from(applicationFormGroup)
      .where(eq(applicationFormGroup.jobPostingId, jobId))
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

    const schemaFromTables: ApplicationFormGroup[] = formGroups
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
          }))
          .filter((item) => item.isEnabled !== false);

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

    const normalizedSchema = normalizeAndDedupeFirstGroupSystemFields(schemaFromTables);

    return NextResponse.json(
      {
        success: true,
        job: {
          ...job,
          applicationFormSchema: normalizedSchema,
          documentRequirements: requirements.map((requirement) => ({
            ...requirement,
            fileTypes:
              (Array.isArray(requirement.fileTypes) && requirement.fileTypes.length > 0
                ? requirement.fileTypes
                : [requirement.fileType]) as ("image" | "pdf")[],
          })),
        },
      },
      { headers: corsHeaders() },
    );
  } catch (error) {
    console.error("Error in job-form-config API:", error);
    return NextResponse.json(
      {
        error: "Internal Server Error",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500, headers: corsHeaders() },
    );
  }
}
