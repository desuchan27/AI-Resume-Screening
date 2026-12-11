import { GoogleGenAI } from "@google/genai";
import type { AIScreeningResult } from "@/types/job";
import { renderAnalysisPromptTemplate, buildBarsRubricText, DEFAULT_BARS_SCORING_BANDS, type ScoringBandInput } from "@/lib/analysis-prompt-template";

type ApplicantDataInput = {
  personalInfo: Record<string, unknown>;
  documents: { text: string; fileName: string; fileUrl?: string }[];
  screeningAnswers: Record<string, unknown>;
};

type QualificationInput = {
  id?: string;
  name: string;
  description?: string;
  weight?: number;
};

type ParsedAIResult = {
  title?: string;
  description?: string;
  qualificationAnalysis?: {
    qualificationId?: string;
    qualification?: string;
    rawScore?: number;
    evidence?: string;
  }[];
  documentAnalysis?: {
    fileName?: string;
    analysis?: string;
    authenticityScore?: number;
    authenticityIssues?: string[];
  }[];
  overallAnalysis?: string;
  conclusion?: string;
};

export class GeminiNotConfiguredError extends Error {
  constructor() {
    super("AI analysis is not configured (GEMINI_API_KEY is not set)");
    this.name = "GeminiNotConfiguredError";
  }
}

let client: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

// Created on first use so the app runs without GEMINI_API_KEY; applications are then saved without an analysis.
export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new GeminiNotConfiguredError();
  }
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

let hasLoggedGeminiRegionUnsupported = false;

function isGeminiRegionUnsupportedError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";

  const lowered = message.toLowerCase();
  return (
    lowered.includes("user location is not supported") ||
    lowered.includes("failed_precondition")
  );
}

function clampScore(value: unknown): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

function extractJsonObject(text: string): string | null {
  const cleaned = text.trim();

  if (cleaned.startsWith("```")) {
    const noFences = cleaned
      .replace(/```json\n?/gi, "")
      .replace(/```\n?/g, "")
      .trim();
    if (noFences.startsWith("{")) return noFences;
  }

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return cleaned.slice(start, end + 1);
  }

  return null;
}

function normalizeRequirementMatchKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Analyze a job application using qualification-only raw scoring.
 * SAW normalization and weighted ranking are handled in backend logic.
 */
export async function analyzeApplication(params: {
  jobDescription: string;
  qualifications?: QualificationInput[];
  expectedDocuments: string[];
  documentRequirements?: {
    name: string;
    description?: string;
    isMandatory: boolean;
  }[];
  applicantData: ApplicantDataInput;
  applicantPhotoUrl?: string;
  jobRequirementPreferences?: {
    requirementName: string;
  }[];
  scoringBands?: ScoringBandInput[];
}): Promise<AIScreeningResult> {
  const requestedQualifications =
    params.qualifications && params.qualifications.length > 0
      ? params.qualifications
      : [];

  const qualificationsText =
    requestedQualifications.length > 0
      ? requestedQualifications
          .map(
            (q, i) =>
              `${i + 1}. ${q.name}${q.id ? ` (id: ${q.id})` : ""}${q.description ? ` - ${q.description}` : ""}`,
          )
          .join("\n")
      : "No qualifications provided.";

  const documentsText =
    params.applicantData.documents.length > 0
      ? params.applicantData.documents
          .map(
            (d, i) =>
              `DOCUMENT #${i + 1}: ${d.fileName}\n${d.text || "(No extracted text)"}`,
          )
          .join("\n\n")
      : "No submitted documents.";

  const expectedDocumentsText =
    params.expectedDocuments.length > 0
      ? params.expectedDocuments.map((name, index) => `${index + 1}. ${name}`).join("\n")
      : "No expected documents provided.";

  const documentRequirementsText =
    params.documentRequirements && params.documentRequirements.length > 0
      ? params.documentRequirements
          .map((req, index) => {
            const requirementName = String(req.name || "").trim() || "Unnamed requirement";
            const requirementDescription = String(req.description || "").trim();
            const mandatoryLabel = req.isMandatory ? "Mandatory" : "Optional";
            return `${index + 1}. ${requirementName} (${mandatoryLabel})${
              requirementDescription ? ` - ${requirementDescription}` : ""
            }`;
          })
          .join("\n")
      : "No document requirements provided.";

  const submittedDocumentsByRequirementText =
    params.documentRequirements && params.documentRequirements.length > 0
      ? (() => {
          const usedDocumentIndexes = new Set<number>();
          const lines: string[] = [];

          params.documentRequirements.forEach((req, index) => {
            const requirementName = String(req.name || "").trim() || "Unnamed requirement";
            const requirementNameNormalized = normalizeRequirementMatchKey(requirementName);
            const mandatoryLabel = req.isMandatory ? "Mandatory" : "Optional";

            const matchedDocuments = params.applicantData.documents.filter((doc, docIndex) => {
              const fileNameNormalized = normalizeRequirementMatchKey(doc.fileName || "");
              const isMatch =
                fileNameNormalized === requirementNameNormalized ||
                fileNameNormalized.startsWith(`${requirementNameNormalized} -`) ||
                fileNameNormalized.includes(requirementNameNormalized);

              if (isMatch) {
                usedDocumentIndexes.add(docIndex);
              }

              return isMatch;
            });

            lines.push(`${index + 1}. ${requirementName} (${mandatoryLabel})`);

            if (matchedDocuments.length === 0) {
              lines.push("   - No uploaded file mapped to this requirement.");
              return;
            }

            matchedDocuments.forEach((doc) => {
              lines.push(
                `   - ${doc.fileName}${doc.fileUrl ? ` | URL: ${doc.fileUrl}` : ""}`,
              );
            });
          });

          const unmappedDocuments = params.applicantData.documents.filter(
            (_, docIndex) => !usedDocumentIndexes.has(docIndex),
          );

          if (unmappedDocuments.length > 0) {
            lines.push("UNMAPPED SUBMITTED FILES:");
            unmappedDocuments.forEach((doc, index) => {
              lines.push(
                `${index + 1}. ${doc.fileName}${doc.fileUrl ? ` | URL: ${doc.fileUrl}` : ""}`,
              );
            });
          }

          return lines.join("\n");
        })()
      : params.applicantData.documents.length > 0
        ? params.applicantData.documents
            .map(
              (doc, index) =>
                `${index + 1}. ${doc.fileName}${doc.fileUrl ? ` | URL: ${doc.fileUrl}` : ""}`,
            )
            .join("\n")
        : "No submitted files provided.";

  const jobRequirementPreferencesText =
    params.jobRequirementPreferences && params.jobRequirementPreferences.length > 0
      ? params.jobRequirementPreferences
          .map((pref, index) => `${index + 1}. ${pref.requirementName}`)
          .join("\n")
      : "No requirement preferences provided.";

  const barsRubricText = buildBarsRubricText(
    params.scoringBands && params.scoringBands.length > 0
      ? params.scoringBands
      : DEFAULT_BARS_SCORING_BANDS,
  );

  const prompt = renderAnalysisPromptTemplate({
    template: null,
    values: {
      jobDescription: params.jobDescription,
      qualificationsText,
      applicantPersonalInfoJson: JSON.stringify(params.applicantData.personalInfo, null, 2),
      applicantScreeningAnswersJson: JSON.stringify(
        params.applicantData.screeningAnswers,
        null,
        2,
      ),
      documentsText,
      expectedDocumentsText,
      documentRequirementsText,
      submittedDocumentsByRequirementText,
      jobRequirementPreferencesText,
      applicantPhotoUrl: params.applicantPhotoUrl || "Not provided",
      barsRubricText,
    },
  });

  const ai = getGeminiClient();

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-pro",
      contents: prompt,
    });

    const raw = response.text || "";
    const jsonText = extractJsonObject(raw);

    if (!jsonText) {
      throw new Error("AI did not return a valid JSON object");
    }

    const parsed = JSON.parse(jsonText) as ParsedAIResult;

    const normalizedQualificationAnalysis =
      requestedQualifications.length > 0
        ? requestedQualifications.map((q) => {
            const match =
              parsed.qualificationAnalysis?.find(
                (item) =>
                  (item.qualificationId || "").trim() === (q.id || "").trim() ||
                  (item.qualification || "").trim().toLowerCase() ===
                  q.name.trim().toLowerCase(),
              ) ||
              parsed.qualificationAnalysis?.find((item) =>
                (item.qualification || "")
                  .trim()
                  .toLowerCase()
                  .includes(q.name.trim().toLowerCase()),
              );

            return {
              qualificationId: q.id,
              qualification: q.name,
              rawScore: clampScore(match?.rawScore),
              evidence:
                (match?.evidence || "").trim() ||
                "No clear supporting evidence identified in submitted content.",
            };
          })
        : (parsed.qualificationAnalysis || []).map((item) => ({
            qualificationId: (item.qualificationId || "").trim() || undefined,
            qualification: (item.qualification || "Unspecified qualification").trim(),
            rawScore: clampScore(item.rawScore),
            evidence:
              (item.evidence || "").trim() ||
              "No clear supporting evidence identified in submitted content.",
          }));

    const normalizedDocumentAnalysis =
      params.applicantData.documents.length > 0
        ? params.applicantData.documents.map((doc) => {
            const match = parsed.documentAnalysis?.find(
              (item) => (item.fileName || "").trim() === doc.fileName.trim(),
            );

            return {
              fileName: doc.fileName,
              analysis:
                (match?.analysis || "").trim() ||
                "Document reviewed for qualification evidence.",
              authenticityScore: clampScore(match?.authenticityScore ?? 70),
              authenticityIssues: Array.isArray(match?.authenticityIssues)
                ? match!.authenticityIssues.filter((issue) => Boolean(issue && issue.trim()))
                : [],
            };
          })
        : [];

    const score =
      normalizedQualificationAnalysis.length > 0
        ? Math.round(
            normalizedQualificationAnalysis.reduce(
              (sum, item) => sum + item.rawScore,
              0,
            ) / normalizedQualificationAnalysis.length,
          )
        : 0;

    // Final recommendation is derived in SAW logic.
    const status: "QUALIFIED" | "UNQUALIFIED" | "WAITLISTED" = "WAITLISTED";

    return {
      score,
      status,
      title:
        (parsed.title || "").trim() ||
        "Qualification-Based Screening Summary",
      description:
        (parsed.description || "").trim() ||
        `AI evaluated this applicant against ${normalizedQualificationAnalysis.length} qualification(s).`,
      documentAnalysis: normalizedDocumentAnalysis,
      criteriaAnalysis: {
        mandatoryCriteria: [],
        softSkills: [],
      },
      qualificationAnalysis: normalizedQualificationAnalysis,
      redFlagAnalysis: [],
      overallAnalysis:
        (parsed.overallAnalysis || "").trim() ||
        "Overall analysis generated from qualification evidence.",
      conclusion:
        (parsed.conclusion || "").trim() ||
        "Use this qualification scoring as input for SAW ranking and final HR review.",
    };
  } catch (error) {
    console.error("Error analyzing application:", error);
    throw new Error("Failed to analyze application");
  }
}

/**
 * Extract text from uploaded files for downstream analysis.
 */
export async function extractTextFromURL(fileUrl: string): Promise<string> {
  if (!isGeminiConfigured()) {
    return "";
  }

  try {
    const fetchResponse = await fetch(fileUrl);

    if (!fetchResponse.ok) {
      console.error(
        `[Gemini] Failed to fetch file: ${fetchResponse.status} ${fetchResponse.statusText}`,
      );
      return "";
    }

    const contentType = fetchResponse.headers.get("content-type") || "";
    const arrayBuffer = await fetchResponse.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");

    let mimeType = "application/pdf";
    if (contentType.includes("image/png")) mimeType = "image/png";
    else if (contentType.includes("image/jpeg")) mimeType = "image/jpeg";
    else if (contentType.includes("image/webp")) mimeType = "image/webp";
    else if (contentType.includes("pdf")) mimeType = "application/pdf";

    const aiResponse = await getGeminiClient().models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          text: "Extract all readable text from this file. Return only the extracted text.",
        },
        {
          inlineData: {
            data: base64Data,
            mimeType,
          },
        },
      ],
    });

    return aiResponse.text || "";
  } catch (error) {
    if (isGeminiRegionUnsupportedError(error)) {
      if (!hasLoggedGeminiRegionUnsupported) {
        console.warn(
          "[Gemini] Text extraction is unavailable in this region. Continuing without Gemini OCR.",
        );
        hasLoggedGeminiRegionUnsupported = true;
      }
      return "";
    }

    console.error("Error extracting text from URL:", error);
    return "";
  }
}

export const extractTextFromPDF = extractTextFromURL;
export const extractTextFromImage = extractTextFromURL;
