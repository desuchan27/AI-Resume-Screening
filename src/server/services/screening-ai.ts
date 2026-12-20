import "server-only";
import { generateValidated } from "@/lib/ai-output";
import {
  buildBarsRubricText,
  DEFAULT_BARS_SCORING_BANDS,
  type ScoringBandInput,
} from "@/lib/scoring-bands";
import { detectInjectionSignals, UNTRUSTED_DATA_RULE, wrapUntrusted } from "@/lib/prompt-safety";
import {
  type DOCUMENT_AUTHENTICITY,
  screeningResponseSchema,
  screeningResult,
  type ScreeningResult,
} from "@/schemas/ai-screening";
import { logger } from "@/lib/logger";
import { analysisModel, getGeminiClient } from "@/server/services/gemini";
import { enforceLimit } from "@/server/services/rate-limit";
import type { AIScreeningResult, RedFlagAnalysis } from "@/types/job";

export type AnalysisInput = {
  jobDescription: string;
  qualifications: { id: string; name: string; description?: string }[];
  documentRequirements: { name: string; description?: string; isMandatory: boolean }[];
  applicant: {
    personalInfo: Record<string, unknown>;
    answers: Record<string, unknown>;
    documents: { fileName: string; text: string }[];
  };
  scoringBands: ScoringBandInput[];
};

const AUTHENTICITY_SCORE: Record<(typeof DOCUMENT_AUTHENTICITY)[number], number> = {
  LIKELY_AUTHENTIC: 90,
  UNCERTAIN: 60,
  SUSPICIOUS: 25,
};

const MANIPULATION_TRAIT = "Possible manipulation attempt";

function systemInstruction(input: AnalysisInput): string {
  return [
    "You score one job application for a recruiter, who makes the final decision. Reply with JSON matching the response schema.",
    "Rules:",
    "- Score every listed qualification from 0 to 100 with the rubric below, using its id exactly as given. Give short evidence taken from the applicant's material, or say that there is none.",
    "- For every document requirement, say whether a matching document was submitted, judge whether it looks authentic, and add short notes.",
    "- List concrete red flags: inconsistencies, missing mandatory documents, suspicious content.",
    "- Don't compute totals, rankings or a hiring decision.",
    `- ${UNTRUSTED_DATA_RULE}`,
    "- summary: two to four sentences for the recruiter.",
    "",
    buildBarsRubricText(
      input.scoringBands.length > 0 ? input.scoringBands : DEFAULT_BARS_SCORING_BANDS,
    ),
  ].join("\n");
}

// Written by admins, so it's trusted context; applicant content goes in the wrapped parts.
function jobContext(input: AnalysisInput): string {
  const qualifications = input.qualifications
    .map((q) => `- id: ${q.id} | ${q.name}${q.description ? ` | ${q.description}` : ""}`)
    .join("\n");
  const requirements = input.documentRequirements
    .map(
      (r) =>
        `- ${r.name} (${r.isMandatory ? "mandatory" : "optional"})${r.description ? `: ${r.description}` : ""}`,
    )
    .join("\n");
  const submitted = input.applicant.documents.map((d) => `- ${d.fileName}`).join("\n");

  return [
    "JOB DESCRIPTION:",
    input.jobDescription,
    "",
    "QUALIFICATIONS TO SCORE:",
    qualifications || "- none",
    "",
    "DOCUMENT REQUIREMENTS:",
    requirements || "- none",
    "",
    "DOCUMENTS SUBMITTED (labelled by requirement):",
    submitted || "- none",
  ].join("\n");
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function documentCheckFor(fileName: string, checks: ScreeningResult["documentChecks"]) {
  const name = normalizeName(fileName);
  return checks.find((check) => {
    const requirement = normalizeName(check.requirementName);
    return requirement !== "" && name.includes(requirement);
  });
}

// Missing qualifications score 0; the average here is only a display value, the ranking uses SAW.
function toStoredResult(
  input: AnalysisInput,
  output: ScreeningResult,
  signals: string[],
): AIScreeningResult {
  const scores = new Map(output.qualificationScores.map((entry) => [entry.qualificationId, entry]));
  const qualificationAnalysis = input.qualifications.map((qualification) => {
    const entry = scores.get(qualification.id);
    return {
      qualificationId: qualification.id,
      qualification: qualification.name,
      rawScore: entry?.score ?? 0,
      evidence: entry?.evidence.trim() || "Not assessed.",
    };
  });

  const documentAnalysis = input.applicant.documents.map((document) => {
    const check = documentCheckFor(document.fileName, output.documentChecks);
    return {
      fileName: document.fileName,
      analysis: check?.notes.trim() || "Document reviewed for qualification evidence.",
      authenticityScore: check
        ? AUTHENTICITY_SCORE[check.authenticity]
        : AUTHENTICITY_SCORE.UNCERTAIN,
      authenticityIssues:
        check?.authenticity === "SUSPICIOUS" && check.notes.trim() ? [check.notes.trim()] : [],
    };
  });

  const injectionSuspected = output.injectionSuspected || signals.length > 0;
  const redFlagAnalysis: RedFlagAnalysis[] = output.redFlags.map((flag) => ({
    trait: flag,
    detected: true,
    evidence: flag,
    severity: "MEDIUM",
  }));
  if (injectionSuspected) {
    redFlagAnalysis.unshift({
      trait: MANIPULATION_TRAIT,
      detected: true,
      evidence:
        [
          ...signals,
          output.injectionSuspected ? "the AI reported instructions addressed to it" : "",
        ]
          .filter(Boolean)
          .join("; ") + ". Review the documents before relying on these scores.",
      severity: "HIGH",
    });
  }

  const score = qualificationAnalysis.length
    ? Math.round(
        qualificationAnalysis.reduce((sum, item) => sum + item.rawScore, 0) /
          qualificationAnalysis.length,
      )
    : 0;

  return {
    score,
    status: "WAITLISTED",
    title: "AI assessment (review before deciding)",
    description:
      output.summary.trim() ||
      `AI scored this applicant against ${qualificationAnalysis.length} qualification(s).`,
    documentAnalysis,
    criteriaAnalysis: { mandatoryCriteria: [], softSkills: [] },
    qualificationAnalysis,
    redFlagAnalysis,
    overallAnalysis: output.summary.trim(),
    conclusion: "Use these qualification scores as input for SAW ranking and final HR review.",
    injectionSuspected,
  };
}

export async function analyzeApplication(input: AnalysisInput): Promise<AIScreeningResult> {
  const ai = getGeminiClient();
  await enforceLimit("gemini-global", "global");
  const answers = JSON.stringify(
    { personalInfo: input.applicant.personalInfo, answers: input.applicant.answers },
    null,
    2,
  );
  const parts = [
    { text: jobContext(input) },
    { text: wrapUntrusted("applicant_answers", answers) },
    ...input.applicant.documents.map((document) => ({
      text: wrapUntrusted("applicant_document", document.text || "(no text could be extracted)", {
        name: document.fileName,
      }),
    })),
  ];

  const output = await generateValidated(async () => {
    const response = await ai.models.generateContent({
      model: analysisModel(),
      config: {
        systemInstruction: systemInstruction(input),
        responseMimeType: "application/json",
        responseSchema: screeningResponseSchema,
        temperature: 0.2,
      },
      contents: [{ role: "user", parts }],
    });
    return response.text ?? "";
  }, screeningResult);

  const signals = detectInjectionSignals(
    [answers, ...input.applicant.documents.map((document) => document.text)].join("\n"),
  );
  if (signals.length > 0) logger.warn("prompt.injection_suspected", { signals });
  return toStoredResult(input, output, signals);
}
