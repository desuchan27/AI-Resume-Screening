import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import {
  applicationFormGroup,
  applicationFormItem,
  jobPosting,
  jobQualification,
  jobRequirement,
  jobScoringBand,
} from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import { analyzeApplication } from "@/lib/gemini";
import { AIScreeningResult } from "@/types/job";
import type { ApplicationFormGroup } from "@/types/application-form";

function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

function readOptionalUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function resolveApplicantPhotoUrl(params: {
  applicantData: unknown;
  personalInfo: Record<string, unknown>;
}): string | undefined {
  const root =
    params.applicantData && typeof params.applicantData === "object"
      ? (params.applicantData as Record<string, unknown>)
      : {};

  const candidates: unknown[] = [
    root.applicantImage,
    root.image,
    root.applicantPhotoUrl,
    root.photoUrl,
    root.profileImage,
    root.profileImageUrl,
    params.personalInfo.applicantImage,
    params.personalInfo.image,
    params.personalInfo.applicantPhotoUrl,
    params.personalInfo.photoUrl,
    params.personalInfo.profileImage,
    params.personalInfo.profileImageUrl,
  ];

  for (const candidate of candidates) {
    const url = readOptionalUrl(candidate);
    if (url) return url;
  }

  return undefined;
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
        .where(eq(jobQualification.jobPostingId, jobId))
        .orderBy(jobQualification.order),
      db
        .select()
        .from(jobRequirement)
        .where(eq(jobRequirement.jobPostingId, jobId))
        .orderBy(jobRequirement.order),
    ]);

    // 3. Process requirements context
    const processedPreferences: { requirementName: string }[] = [];
    const expectedDocuments: string[] = [];
    const documentRequirements: {
      name: string;
      description?: string;
      isMandatory: boolean;
    }[] = [];
    
    for (const req of requirements) {
      const requirementName = req.name;
      expectedDocuments.push(requirementName);
      documentRequirements.push({
        name: req.name,
        description: req.description || undefined,
        isMandatory: req.isMandatory || false,
      });
      processedPreferences.push({ requirementName });
    }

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

    const schema: ApplicationFormGroup[] = formGroups
      .map((group, groupIndex) => {
        const items = formItems
          .filter((item) => item.groupId === group.id)
          .sort((a, b) => (a.order || 0) - (b.order || 0))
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

    const applicantPhotoUrl = resolveApplicantPhotoUrl({
      applicantData,
      personalInfo: safeApplicantData.personalInfo,
    });

    // 4. Perform AI Analysis (SAW/WSM scoring)
    const result: AIScreeningResult = await analyzeApplication({
      jobDescription: job.description,
      qualifications: qualifications.map((q) => ({
        id: q.id,
        name: q.name,
        description: q.description || undefined,
        weight: q.weight || 0,
      })),
      expectedDocuments, 
      documentRequirements,
      applicantData: safeApplicantData,
      applicantPhotoUrl,
      jobRequirementPreferences: processedPreferences,
      scoringBands: await db
        .select()
        .from(jobScoringBand)
        .where(eq(jobScoringBand.jobPostingId, job.id))
        .orderBy(jobScoringBand.order)
        .then((bands) => bands.map((b) => ({ minScore: b.minScore, maxScore: b.maxScore, label: b.label, description: b.description }))),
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
