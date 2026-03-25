import { db } from "@/db/drizzle";
import { aiAnalysis, jobApplication, jobQualification } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";

type RequirementWeight = {
  name: string;
  weight: number;
};

const normalizeText = (value: string) => value.trim().toLowerCase();

function deriveRawScoresFromAnalysis(
  resultJson: any,
  requirements: RequirementWeight[],
): Record<string, number> {
  const existing = resultJson?.saw?.rawScores;
  if (existing && typeof existing === "object") {
    return existing as Record<string, number>;
  }

  const qualificationAnalysis = Array.isArray(resultJson?.qualificationAnalysis)
    ? resultJson.qualificationAnalysis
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
    for (const req of requirements) {
      rawScores[req.name] = qualificationMap.get(normalizeText(req.name)) ?? 0;
    }
    return rawScores;
  }

  const documentAnalysis = Array.isArray(resultJson?.documentAnalysis)
    ? resultJson.documentAnalysis
    : [];

  const rawScores: Record<string, number> = {};

  for (const req of requirements) {
    const reqName = normalizeText(req.name);
    const matches = documentAnalysis.filter((doc: any) => {
      const fileName = normalizeText(String(doc?.fileName || ""));
      return fileName.includes(reqName);
    });

    if (matches.length === 0) {
      rawScores[req.name] = 0;
      continue;
    }

    const values = matches
      .map((doc: any) => Number(doc?.rawScore ?? 0))
      .filter((value: number) => Number.isFinite(value));

    if (values.length === 0) {
      rawScores[req.name] = 0;
      continue;
    }

    const average = values.reduce((sum: number, value: number) => sum + value, 0) / values.length;
    rawScores[req.name] = Math.max(0, Math.min(100, average));
  }

  return rawScores;
}

function buildSawDetails(
  rawScores: Record<string, number>,
  requirements: RequirementWeight[],
  maxByRequirement: Record<string, number>,
) {
  const normalizedScores: Record<string, number> = {};
  const weightedScores: Record<string, number> = {};

  let preferenceValue = 0;

  for (const req of requirements) {
    const raw = Number(rawScores[req.name] ?? 0);
    const maxForReq = Number(maxByRequirement[req.name] ?? 0);
    const normalized = maxForReq > 0 ? raw / maxForReq : 0;
    const weightFraction = req.weight / 100;
    const weighted = normalized * weightFraction;

    normalizedScores[req.name] = Number(normalized.toFixed(4));
    weightedScores[req.name] = Number((weighted * 100).toFixed(2));
    preferenceValue += weighted;
  }

  const score = Number((preferenceValue * 100).toFixed(2));

  return {
    score,
    saw: {
      method: "SAW",
      normalization: "r_ij = x_ij / max_i(x_ij)",
      rawScores,
      normalizedScores,
      weightedScores,
      preferenceValue: Number(preferenceValue.toFixed(4)),
    },
  };
}

export async function recomputeAndPersistSawScoresForJob(jobId: string) {
  const requirements = await db
    .select({ name: jobQualification.name, weight: jobQualification.weight })
    .from(jobQualification)
    .where(eq(jobQualification.jobPostingId, jobId));

  if (requirements.length === 0) {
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
    rawScores: deriveRawScoresFromAnalysis(app.resultJson, requirements),
  }));

  const maxByRequirement: Record<string, number> = {};
  for (const req of requirements) {
    maxByRequirement[req.name] = Math.max(
      ...appRawScores.map((app) => Number(app.rawScores[req.name] ?? 0)),
      0,
    );
  }

  await Promise.all(
    appRawScores.map(async (app) => {
      const scored = buildSawDetails(app.rawScores, requirements, maxByRequirement);
      const nextJson = {
        ...(app.resultJson as Record<string, unknown>),
        score: scored.score,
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
