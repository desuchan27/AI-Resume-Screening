import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { 
  jobPosting, 
  jobQualification,
  jobRequirement 
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { 
  analyzeApplication 
} from "@/lib/gemini";
import { AIScreeningResult } from "@/types/job";
import type { ApplicationFormGroup } from "@/types/application-form";

function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

// CORS Helper
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

// Handle OPTIONS for Preflight
export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders() });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { jobId, applicantData } = body;

    if (!jobId || !applicantData) {
      return NextResponse.json(
        { error: "Missing required fields (jobId, applicantData)" },
        { status: 400, headers: corsHeaders() }
      );
    }

    const safeApplicantData = {
      personalInfo:
        applicantData && typeof applicantData.personalInfo === "object" && applicantData.personalInfo !== null
          ? (applicantData.personalInfo as Record<string, unknown>)
          : {},
      screeningAnswers:
        applicantData && typeof applicantData.screeningAnswers === "object" && applicantData.screeningAnswers !== null
          ? (applicantData.screeningAnswers as Record<string, unknown>)
          : {},
      documents: Array.isArray(applicantData?.documents)
        ? applicantData.documents
            .map((doc: unknown) => {
              const entry = doc as { text?: unknown; fileName?: unknown; fileUrl?: unknown };
              return {
                text: typeof entry.text === "string" ? entry.text : "",
                fileName: typeof entry.fileName === "string" ? entry.fileName : "Document",
                fileUrl: typeof entry.fileUrl === "string" ? entry.fileUrl : undefined,
              };
            })
            .filter((doc: { text: string; fileName: string; fileUrl?: string }) => doc.text || doc.fileName)
        : [],
    };

    // 1. Fetch Job
    const [job] = await db
      .select()
      .from(jobPosting)
      .where(eq(jobPosting.id, jobId))
      .limit(1);

    if (!job) {
      return NextResponse.json(
        { error: "Job posting not found" },
        { status: 404, headers: corsHeaders() }
      );
    }

    // 2. Fetch requirements (document submission rules)
    const [qualifications, requirements] = await Promise.all([
      db
        .select()
        .from(jobQualification)
        .where(eq(jobQualification.jobPostingId, jobId)),
      db
        .select()
        .from(jobRequirement)
        .where(eq(jobRequirement.jobPostingId, jobId)),
    ]);

    // 3. Process requirements context
    const processedPreferences: { requirementName: string }[] = [];
    const expectedDocuments: string[] = [];
    const documentRequirements: { name: string; isMandatory: boolean }[] = [];
    
    for (const req of requirements) {
      const requirementName = req.name;
      expectedDocuments.push(requirementName);
      documentRequirements.push({
        name: req.name,
        isMandatory: req.isMandatory || false,
      });
      processedPreferences.push({ requirementName });
    }

    const schema = Array.isArray(job.applicationFormSchema)
      ? (job.applicationFormSchema as ApplicationFormGroup[])
      : [];

    const labelByFieldKey = new Map<string, string>();
    for (const group of schema) {
      for (const item of group.items || []) {
        const key = normalizeFieldKey(item.fieldKey || item.label || "");
        if (!key) continue;
        labelByFieldKey.set(key, item.label || item.fieldKey);
      }
    }

    const dynamicResponsesRaw =
      safeApplicantData.screeningAnswers.dynamicFormResponses &&
      typeof safeApplicantData.screeningAnswers.dynamicFormResponses === "object" &&
      !Array.isArray(safeApplicantData.screeningAnswers.dynamicFormResponses)
        ? (safeApplicantData.screeningAnswers.dynamicFormResponses as Record<string, unknown>)
        : {};

    const dynamicResponsesLabeled = Object.entries(dynamicResponsesRaw).reduce<Record<string, unknown>>(
      (acc, [fieldKey, value]) => {
        const normalized = normalizeFieldKey(fieldKey);
        const label = labelByFieldKey.get(normalized) || fieldKey;
        acc[label] = value;
        return acc;
      },
      {},
    );

    safeApplicantData.screeningAnswers.dynamicFormResponses = dynamicResponsesRaw;
    safeApplicantData.screeningAnswers.dynamicFormResponsesLabeled = dynamicResponsesLabeled;

    // 4. Perform AI Analysis (SAW/WSM scoring)
    const result: AIScreeningResult = await analyzeApplication({
      jobDescription: job.description,
      qualifications: qualifications.map((q) => ({
        name: q.name,
        description: q.description || undefined,
        weight: q.weight || 0,
      })),
      expectedDocuments, 
      documentRequirements,
      applicantData: safeApplicantData,
      jobRequirementPreferences: processedPreferences,
    });

    const passingScore = Number.isFinite(job.passingScore)
      ? Math.max(0, Math.min(100, job.passingScore))
      : 75;
    const waitlistThreshold = Math.max(0, passingScore - 15);

    const recommendedStatus: "QUALIFIED" | "WAITLISTED" | "UNQUALIFIED" =
      result.score >= passingScore
        ? "QUALIFIED"
        : result.score >= waitlistThreshold
          ? "WAITLISTED"
          : "UNQUALIFIED";

    result.status = recommendedStatus;
    result.saw = {
      ...(result.saw || {
        method: "SAW",
        normalization: "r_ij = x_ij / max_i(x_ij)",
        rawScores: {},
        normalizedScores: {},
        weightedScores: {},
        preferenceValue: Number((result.score / 100).toFixed(4)),
      }),
      thresholds: {
        passingScore,
        waitlistThreshold,
      },
    };

    return NextResponse.json(
      {
        ...result,
        recommendation: {
          status: recommendedStatus,
          source: "SAW_THRESHOLD_LOGIC",
          hrFinalDecisionRequired: true,
        },
      },
      { headers: corsHeaders() },
    );

  } catch (error) {
    console.error("Error in analyze-application API:", error);
    return NextResponse.json(
      { error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) },
      { status: 500, headers: corsHeaders() }
    );
  }
}
