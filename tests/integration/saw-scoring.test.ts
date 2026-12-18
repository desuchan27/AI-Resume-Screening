import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { beforeEach, test } from "vitest";
import { db } from "@/db/drizzle";
import { aiAnalysis, applicationQualificationScore, jobPosting } from "@/db/schema";
import { recomputeAndPersistSawScoresForJob } from "@/server/services/saw";
import {
  insertAnalysis,
  insertApplication,
  insertBatch,
  insertJob,
  insertQualification,
} from "../support/fixtures";

type Job = Awaited<ReturnType<typeof insertJob>>;
type Qualification = Awaited<ReturnType<typeof insertQualification>>;
type SawJson = {
  rawScores: Record<string, number>;
  normalizedScores: Record<string, number>;
  preferenceValue: number;
  thresholds: { passingScore: number; waitlistThreshold: number };
};

let job: Job;
let education: Qualification;
let experience: Qualification;
let skills: Qualification;

beforeEach(async () => {
  job = await insertJob({ passingScore: 75 });
  education = await insertQualification(job.id, "Education", 40);
  experience = await insertQualification(job.id, "Experience", 35);
  skills = await insertQualification(job.id, "Skills", 25);
});

async function applicantWithRawScores(scores: [number, number, number], batchId?: string) {
  const application = await insertApplication(job.id, batchId ? { batchId } : {});
  const [edu, exp, skl] = scores;
  const analysis = await insertAnalysis(application.id, {
    saw: { rawScores: { [education.id]: edu, [experience.id]: exp, [skills.id]: skl } },
  });
  return { application, analysis };
}

async function storedResult(analysisId: string) {
  const [row] = await db.select().from(aiAnalysis).where(eq(aiAnalysis.id, analysisId));
  const json = row.resultJson as Record<string, unknown>;
  return { score: row.score, json, saw: json.saw as SawJson };
}

// Worked by hand: r_ij = x_ij / max_i(x_ij) and V_i = sum_j(w_j * r_ij), with column maxima
// Education 90, Experience 100, Skills 70 and weights 0.40 / 0.35 / 0.25:
//   A: 0.40*90/90 + 0.35*80/100  + 0.25*70/70 = 0.4000 + 0.2800 + 0.2500 = 0.9300 -> 93.00 QUALIFIED
//   B: 0.40*60/90 + 0.35*100/100 + 0.25*50/70 = 0.2667 + 0.3500 + 0.1786 = 0.7952 -> 79.52 QUALIFIED
//   C: 0.40*45/90 + 0.35*40/100  + 0.25*35/70 = 0.2000 + 0.1400 + 0.1250 = 0.4650 -> 46.50 UNQUALIFIED
//   D: 0.40*63/90 + 0.35*70/100  + 0.25*49/70 = 0.2800 + 0.2450 + 0.1750 = 0.7000 -> 70.00 WAITLISTED
// The waitlist band is the 15 points below the passing score (60 to 75 here).
test("scores and classifies applicants exactly as the hand-calculated SAW example", async () => {
  const a = await applicantWithRawScores([90, 80, 70]);
  const b = await applicantWithRawScores([60, 100, 50]);
  const c = await applicantWithRawScores([45, 40, 35]);
  const d = await applicantWithRawScores([63, 70, 49]);

  await recomputeAndPersistSawScoresForJob(job.id);

  const results = await Promise.all([a, b, c, d].map(({ analysis }) => storedResult(analysis.id)));
  assert.deepEqual(
    results.map((result) => result.score),
    [93, 79.52, 46.5, 70],
  );
  assert.deepEqual(
    results.map((result) => result.json.status),
    ["QUALIFIED", "QUALIFIED", "UNQUALIFIED", "WAITLISTED"],
  );
  assert.deepEqual(results[1].saw.normalizedScores, {
    Education: 0.6667,
    Experience: 1,
    Skills: 0.7143,
  });
  assert.equal(results[1].saw.preferenceValue, 0.7952);
});

test("per-qualification rows are replaced, not duplicated, on every recompute", async () => {
  const { application } = await applicantWithRawScores([90, 80, 70]);
  await recomputeAndPersistSawScoresForJob(job.id);
  await recomputeAndPersistSawScoresForJob(job.id);

  const rows = await db
    .select()
    .from(applicationQualificationScore)
    .where(eq(applicationQualificationScore.jobApplicationId, application.id));
  assert.equal(rows.length, 3);
  const experienceRow = rows.find((row) => row.jobQualificationId === experience.id);
  assert.equal(experienceRow?.normalizedScore, 1);
  assert.equal(experienceRow?.weightedScore, 35);
});

test("applicants from an earlier round are neither rescored nor counted in the maxima", async () => {
  const batch = await insertBatch(job.id);
  const archived = await applicantWithRawScores([100, 100, 100], batch.id);
  const current = await applicantWithRawScores([50, 50, 50]);

  await recomputeAndPersistSawScoresForJob(job.id);

  assert.equal((await storedResult(current.analysis.id)).score, 100);
  assert.equal((await storedResult(archived.analysis.id)).score, 0);
});

test("a criterion nobody scored on contributes zero instead of dividing by zero", async () => {
  const { analysis } = await applicantWithRawScores([80, 0, 70]);
  await applicantWithRawScores([40, 0, 35]);

  await recomputeAndPersistSawScoresForJob(job.id);

  assert.equal((await storedResult(analysis.id)).score, 65);
});

test("raw scores outside 0-100 are clamped, and scores keyed by name still count", async () => {
  const application = await insertApplication(job.id);
  const { id } = await insertAnalysis(application.id, {
    saw: { rawScores: { Education: 140, [experience.id]: -20, [skills.id]: 50 } },
  });

  await recomputeAndPersistSawScoresForJob(job.id);

  assert.deepEqual((await storedResult(id)).saw.rawScores, {
    Education: 100,
    Experience: 0,
    Skills: 50,
  });
});

test("analyses without SAW scores fall back to per-qualification, then per-document scores", async () => {
  const byQualification = await insertApplication(job.id);
  const first = await insertAnalysis(byQualification.id, {
    qualificationAnalysis: [
      { qualification: "  EDUCATION ", rawScore: 80, evidence: "BSN, cum laude" },
      { qualificationId: experience.id, rawScore: 60 },
    ],
  });
  const byDocument = await insertApplication(job.id);
  const second = await insertAnalysis(byDocument.id, {
    documentAnalysis: [
      { fileName: "skills-certificate.pdf", rawScore: 70 },
      { fileName: "Skills assessment.pdf", rawScore: 50 },
    ],
  });

  await recomputeAndPersistSawScoresForJob(job.id);

  const firstResult = await storedResult(first.id);
  assert.deepEqual(firstResult.saw.rawScores, { Education: 80, Experience: 60, Skills: 0 });
  const evidence = firstResult.json.qualificationAnalysis as { evidence: string }[];
  assert.equal(evidence[0].evidence, "BSN, cum laude");
  assert.deepEqual((await storedResult(second.id)).saw.rawScores, {
    Education: 0,
    Experience: 0,
    Skills: 60,
  });
});

test("the passing score comes from the job and is clamped to 0-100", async () => {
  await db.update(jobPosting).set({ passingScore: 150 }).where(eq(jobPosting.id, job.id));
  const { analysis } = await applicantWithRawScores([90, 100, 70]);

  await recomputeAndPersistSawScoresForJob(job.id);

  const { score, json, saw } = await storedResult(analysis.id);
  assert.equal(score, 100);
  assert.equal(json.status, "QUALIFIED");
  assert.deepEqual(saw.thresholds, { passingScore: 100, waitlistThreshold: 85 });
});
