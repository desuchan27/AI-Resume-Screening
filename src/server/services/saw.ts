import { db } from "@/db/drizzle";
import {
  aiAnalysis,
  applicationQualificationScore,
  jobApplication,
  jobPosting,
  jobQualification,
} from "@/db/schema";
import { and, eq, inArray, isNull } from "drizzle-orm";

type QualificationWeight = {
  id: string;
  name: string;
  weight: number;
};

type AnalysisResultJson = {
  saw?: {
    rawScores?: Record<string, number>;
  };
  qualificationAnalysis?: {
    qualificationId?: string;
    qualification?: string;
    rawScore?: number;
    evidence?: string;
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
): {
  rawScoresByQualificationId: Record<string, number>;
  evidenceByQualificationId: Record<string, string>;
} {
  const parsed = (typeof resultJson === "object" && resultJson !== null)
    ? (resultJson as AnalysisResultJson)
    : {};

  const rawScoresByQualificationId: Record<string, number> = {};
  const evidenceByQualificationId: Record<string, string> = {};

  const existing = parsed.saw?.rawScores;
  if (existing && typeof existing === "object") {
    for (const qualification of qualifications) {
      const rawById = Number((existing as Record<string, unknown>)[qualification.id] ?? NaN);
      const rawByName = Number((existing as Record<string, unknown>)[qualification.name] ?? NaN);

      const resolvedRaw = Number.isFinite(rawById)
        ? rawById
        : Number.isFinite(rawByName)
          ? rawByName
          : 0;

      rawScoresByQualificationId[qualification.id] = Math.max(0, Math.min(100, resolvedRaw));
    }

    return {
      rawScoresByQualificationId,
      evidenceByQualificationId,
    };
  }

  const qualificationAnalysis = Array.isArray(parsed.qualificationAnalysis)
    ? parsed.qualificationAnalysis
    : [];

  if (qualificationAnalysis.length > 0) {
    const qualificationMapById = new Map<string, { rawScore: number; evidence: string }>();
    const qualificationMapByName = new Map<string, { rawScore: number; evidence: string }>();

    for (const row of qualificationAnalysis) {
      const qualificationId = String(row?.qualificationId || "").trim();
      const key = normalizeText(String(row?.qualification || ""));
      const rawScore = Number(row?.rawScore ?? 0);
      if (!Number.isFinite(rawScore)) continue;

      const normalizedRawScore = Math.max(0, Math.min(100, rawScore));
      const evidence = String(row?.evidence || "").trim();

      if (qualificationId) {
        qualificationMapById.set(qualificationId, {
          rawScore: normalizedRawScore,
          evidence,
        });
      }

      if (key) {
        qualificationMapByName.set(key, {
          rawScore: normalizedRawScore,
          evidence,
        });
      }
    }

    for (const qualification of qualifications) {
      const byId = qualificationMapById.get(qualification.id);
      const byName = qualificationMapByName.get(normalizeText(qualification.name));
      const resolved = byId || byName;

      rawScoresByQualificationId[qualification.id] = resolved?.rawScore ?? 0;
      if (resolved?.evidence) {
        evidenceByQualificationId[qualification.id] = resolved.evidence;
      }
    }

    return {
      rawScoresByQualificationId,
      evidenceByQualificationId,
    };
  }

  const documentAnalysis = Array.isArray(parsed.documentAnalysis)
    ? parsed.documentAnalysis
    : [];

  for (const qualification of qualifications) {
    const qualificationName = normalizeText(qualification.name);
    const matches = documentAnalysis.filter((doc) => {
      const fileName = normalizeText(String(doc?.fileName || ""));
      return fileName.includes(qualificationName);
    });

    if (matches.length === 0) {
      rawScoresByQualificationId[qualification.id] = 0;
      continue;
    }

    const values = matches
      .map((doc) => Number(doc?.rawScore ?? 0))
      .filter((value: number) => Number.isFinite(value));

    if (values.length === 0) {
      rawScoresByQualificationId[qualification.id] = 0;
      continue;
    }

    const average = values.reduce((sum: number, value: number) => sum + value, 0) / values.length;
    rawScoresByQualificationId[qualification.id] = Math.max(0, Math.min(100, average));
  }

  return {
    rawScoresByQualificationId,
    evidenceByQualificationId,
  };
}

function buildSawDetails(
  rawScoresByQualificationId: Record<string, number>,
  evidenceByQualificationId: Record<string, string>,
  qualifications: QualificationWeight[],
  maxByQualificationId: Record<string, number>,
  passingScore: number,
) {
  const rawScores: Record<string, number> = {};
  const normalizedScores: Record<string, number> = {};
  const weightedScores: Record<string, number> = {};
  const perQualificationScores: Array<{
    qualificationId: string;
    qualification: string;
    rawScore: number;
    normalizedScore: number;
    weightedScore: number;
    evidence: string;
  }> = [];

  let preferenceValue = 0;

  for (const qualification of qualifications) {
    const raw = Number(rawScoresByQualificationId[qualification.id] ?? 0);
    const maxForQualification = Number(maxByQualificationId[qualification.id] ?? 0);
    const normalized = maxForQualification > 0 ? raw / maxForQualification : 0;
    const weightFraction = qualification.weight / 100;
    const weighted = normalized * weightFraction;

    rawScores[qualification.name] = Number(raw.toFixed(2));
    normalizedScores[qualification.name] = Number(normalized.toFixed(4));
    weightedScores[qualification.name] = Number((weighted * 100).toFixed(2));

    perQualificationScores.push({
      qualificationId: qualification.id,
      qualification: qualification.name,
      rawScore: Number(raw.toFixed(2)),
      normalizedScore: Number(normalized.toFixed(4)),
      weightedScore: Number((weighted * 100).toFixed(2)),
      evidence:
        evidenceByQualificationId[qualification.id] ||
        "No clear supporting evidence identified in submitted content.",
    });

    preferenceValue += weighted;
  }

  const score = Number((preferenceValue * 100).toFixed(2));
  const recommendationStatus = deriveRecommendationStatus(score, passingScore);
  const waitlistThreshold = Math.max(0, passingScore - WAITLIST_BUFFER);

  return {
    score,
    recommendationStatus,
    perQualificationScores,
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
    .select({ id: jobQualification.id, name: jobQualification.name, weight: jobQualification.weight })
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
    ...deriveRawScoresFromAnalysis(app.resultJson, qualifications),
  }));

  const maxByQualificationId: Record<string, number> = {};
  for (const qualification of qualifications) {
    maxByQualificationId[qualification.id] = Math.max(
      ...appRawScores.map((app) => Number(app.rawScoresByQualificationId[qualification.id] ?? 0)),
      0,
    );
  }

  const applicationIds = appRawScores.map((app) => app.applicationId);
  if (applicationIds.length > 0) {
    await db
      .delete(applicationQualificationScore)
      .where(inArray(applicationQualificationScore.jobApplicationId, applicationIds));
  }

  await Promise.all(
    appRawScores.map(async (app) => {
      const scored = buildSawDetails(
        app.rawScoresByQualificationId,
        app.evidenceByQualificationId,
        qualifications,
        maxByQualificationId,
        passingScore,
      );

      const qualificationRows = scored.perQualificationScores.map((row) => ({
        id: crypto.randomUUID(),
        jobApplicationId: app.applicationId,
        jobQualificationId: row.qualificationId,
        rawScore: row.rawScore,
        normalizedScore: row.normalizedScore,
        weightedScore: row.weightedScore,
        evidence: row.evidence,
      }));

      if (qualificationRows.length > 0) {
        await db.insert(applicationQualificationScore).values(qualificationRows);
      }

      const nextJson = {
        ...(app.resultJson as Record<string, unknown>),
        score: scored.score,
        status: scored.recommendationStatus,
        qualificationAnalysis: scored.perQualificationScores.map((row) => ({
          qualificationId: row.qualificationId,
          qualification: row.qualification,
          rawScore: row.rawScore,
          evidence: row.evidence,
        })),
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
