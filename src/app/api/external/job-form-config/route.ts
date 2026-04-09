import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { applicationFormGroup, applicationFormItem, jobPosting, jobRequirement } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import type { ApplicationFormGroup } from "@/types/application-form";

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
            fieldKey: item.fieldKey,
            type: item.type,
            isMandatory: item.isMandatory,
            description: item.description || "",
            placeholder: item.placeholder || "",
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

    return NextResponse.json(
      {
        success: true,
        job: {
          ...job,
          applicationFormSchema: schemaFromTables,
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
