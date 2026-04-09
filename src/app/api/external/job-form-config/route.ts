import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { jobPosting, jobRequirement } from "@/db/schema";
import { eq } from "drizzle-orm";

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
        applicationFormSchema: jobPosting.applicationFormSchema,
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

    return NextResponse.json(
      {
        success: true,
        job: {
          ...job,
          applicationFormSchema:
            (job.applicationFormSchema as Record<string, unknown>[] | null) || [],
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
