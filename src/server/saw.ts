import { db } from "@/db/drizzle";
import { aiAnalysis, jobApplication, jobPosting, jobQualification } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";

type QualificationWeight = {
  name: string;
  weight: number;
};

type AnalysisResultJson = {
  saw?: {
    rawScores?: Record<string, number>;
  };
  qualificationAnalysis?: {
    qualification?: string;
    rawScore?: number;
  }[];
  documentAnalysis?: {
    fileName?: string;
    rawScore?: number;
  }[];
};

const WAITLIST_BUFFER = 15;

const clampThreshold = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 75;

const deriveRecommendationStatus = (
  score: number,
  passingScore: number,
): "QUALIFIED" | "WAITLISTED" | "UNQUALIFIED" => {
  const waitlistThreshold = Math.max(0, passingScore - WAITLIST_BUFFER);

  if (score >= passingScore) return "QUALIFIED";
  if (score >= waitlistThreshold) return "WAITLISTED";
  return "UNQUALIFIED";
};

const normalizeText = (value: string) => value.trim().toLowerCase();

function deriveRawScoresFromAnalysis(
  resultJson: unknown,
  qualifications: QualificationWeight[],
): Record<string, number> {
  const parsed = (typeof resultJson === "object" && resultJson !== null)
    ? (resultJson as AnalysisResultJson)
    : {};

  const existing = parsed.saw?.rawScores;
  if (existing && typeof existing === "object") {
    return existing;
  }

  const qualificationAnalysis = Array.isArray(parsed.qualificationAnalysis)
    ? parsed.qualificationAnalysis
    : [];

  if (qualificationAnalysis.length > 0) {
    const qualificationMap = new Map<string, number>();
    for (const row of qualificationAnalysis) {
      const key = normalizeText(String(row?.qualification || ""));
      const rawScore = Number(row?.rawScore ?? 0);
      if (!key || !Number.isFinite(rawScore)) continue;
      qualificationMap.set(key, Math.max(0, Math.min(100, rawScore)));
    }

    const rawScores: Record<string, number> = {};
    for (const qualification of qualifications) {
      rawScores[qualification.name] = qualificationMap.get(normalizeText(qualification.name)) ?? 0;
    }
    return rawScores;
  }

  const documentAnalysis = Array.isArray(parsed.documentAnalysis)
    ? parsed.documentAnalysis
    : [];

  const rawScores: Record<string, number> = {};

  for (const qualification of qualifications) {
    const qualificationName = normalizeText(qualification.name);
    const matches = documentAnalysis.filter((doc) => {
      const fileName = normalizeText(String(doc?.fileName || ""));
      return fileName.includes(qualificationName);
    });

    if (matches.length === 0) {
      rawScores[qualification.name] = 0;
      continue;
    }

    const values = matches
      .map((doc) => Number(doc?.rawScore ?? 0))
      .filter((value: number) => Number.isFinite(value));

    if (values.length === 0) {
      rawScores[qualification.name] = 0;
      continue;
    }

    const average = values.reduce((sum: number, value: number) => sum + value, 0) / values.length;
    rawScores[qualification.name] = Math.max(0, Math.min(100, average));
  }

  return rawScores;
}

function buildSawDetails(
  rawScores: Record<string, number>,
  qualifications: QualificationWeight[],
  maxByQualification: Record<string, number>,
  passingScore: number,
) {
  const normalizedScores: Record<string, number> = {};
  const weightedScores: Record<string, number> = {};

  let preferenceValue = 0;

  for (const qualification of qualifications) {
    const raw = Number(rawScores[qualification.name] ?? 0);
    const maxForQualification = Number(maxByQualification[qualification.name] ?? 0);
    const normalized = maxForQualification > 0 ? raw / maxForQualification : 0;
    const weightFraction = qualification.weight / 100;
    const weighted = normalized * weightFraction;

    normalizedScores[qualification.name] = Number(normalized.toFixed(4));
    weightedScores[qualification.name] = Number((weighted * 100).toFixed(2));
    preferenceValue += weighted;
  }

  const score = Number((preferenceValue * 100).toFixed(2));
  const recommendationStatus = deriveRecommendationStatus(score, passingScore);
  const waitlistThreshold = Math.max(0, passingScore - WAITLIST_BUFFER);

  return {
    score,
    recommendationStatus,
    saw: {
      method: "SAW",
      normalization: "r_ij = x_ij / max_i(x_ij)",
      rawScores,
      normalizedScores,
      weightedScores,
      preferenceValue: Number(preferenceValue.toFixed(4)),
      thresholds: {
        passingScore,
        waitlistThreshold,
      },
    },
  };
}

export async function recomputeAndPersistSawScoresForJob(jobId: string) {
  const [job] = await db
    .select({ passingScore: jobPosting.passingScore })
    .from(jobPosting)
    .where(eq(jobPosting.id, jobId))
    .limit(1);

  const passingScore = clampThreshold(job?.passingScore ?? 75);

  const qualifications = await db
    .select({ name: jobQualification.name, weight: jobQualification.weight })
    .from(jobQualification)
    .where(eq(jobQualification.jobPostingId, jobId));

  if (qualifications.length === 0) {
    return;
  }

  const apps = await db
    .select({
      applicationId: jobApplication.id,
      analysisId: aiAnalysis.id,
      resultJson: aiAnalysis.resultJson,
    })
    .from(jobApplication)
    .innerJoin(aiAnalysis, eq(aiAnalysis.jobApplicationId, jobApplication.id))
    .where(
      and(
        eq(jobApplication.jobPostingId, jobId),
        isNull(jobApplication.batchId),
      ),
    );

  if (apps.length === 0) {
    return;
  }

  const appRawScores = apps.map((app) => ({
    ...app,
    rawScores: deriveRawScoresFromAnalysis(app.resultJson, qualifications),
  }));

  const maxByQualification: Record<string, number> = {};
  for (const qualification of qualifications) {
    maxByQualification[qualification.name] = Math.max(
      ...appRawScores.map((app) => Number(app.rawScores[qualification.name] ?? 0)),
      0,
    );
  }

  await Promise.all(
    appRawScores.map(async (app) => {
      const scored = buildSawDetails(
        app.rawScores,
        qualifications,
        maxByQualification,
        passingScore,
      );
      const nextJson = {
        ...(app.resultJson as Record<string, unknown>),
        score: scored.score,
        status: scored.recommendationStatus,
        saw: scored.saw,
      };

      await db
        .update(aiAnalysis)
        .set({
          score: scored.score,
          resultJson: nextJson,
          updatedAt: new Date(),
        })
        .where(eq(aiAnalysis.id, app.analysisId));
    }),
  );
}
