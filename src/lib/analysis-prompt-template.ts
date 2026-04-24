import { distance as levenshteinDistance } from "fastest-levenshtein";

const LEGACY_DEFAULT_ANALYSIS_PROMPT_TEMPLATE = `JOB DESCRIPTION:
{{jobDescription}}

QUALIFICATIONS TO SCORE:
{{qualificationsText}}

APPLICANT PERSONAL INFO:
{{applicantPersonalInfoJson}}

APPLICANT SCREENING ANSWERS:
{{applicantScreeningAnswersJson}}

SUBMITTED DOCUMENT CONTENT:
{{documentsText}}`;

const LEGACY_DEFAULT_ANALYSIS_PROMPT_TEMPLATE_V2 = `You are evaluating one job application.

IMPORTANT RULES:
- Score ONLY against the provided qualifications.
- Do NOT invent additional mandatory criteria, soft skills lists, or red flags.
- For each qualification, assign rawScore from 0 to 100 and cite concrete evidence from submitted documents or answers.
- Assign each qualification rawScore using the QUALIFICATION SCORING RUBRIC (BARS-INSPIRED) below.
- Treat rawScore as an integer from 0 to 100.
- In qualificationAnalysis.evidence, begin with: "Band: <range and label>; Basis: ...; Gaps: ...".
- Keep scoring objective and evidence-based.
- The backend will apply SAW weighting and normalization; you only provide raw scores.
- SAW backend applies r_ij = x_ij / max_i(x_ij) and V_i = sum_j(w_j * r_ij); you only output x_ij with evidence.
- If APPLICANT PHOTO URL is provided, strictly compare visible identity cues in that photo against submitted documents (resume/CV, IDs, certificates, profile photos, signatures where applicable).
- If identity cues appear inconsistent, record this clearly in documentAnalysis.authenticityIssues and reduce authenticityScore accordingly.
- If APPLICANT PHOTO URL is not provided or inaccessible, do NOT invent photo-based findings; explicitly state photo verification was unavailable.
- Do NOT fail authenticity just because a document lacks a face photo; focus on evidence present in provided content and files.

JOB DESCRIPTION:
{{jobDescription}}

QUALIFICATIONS TO SCORE:
{{qualificationsText}}

APPLICANT PERSONAL INFO:
{{applicantPersonalInfoJson}}

APPLICANT SCREENING ANSWERS:
{{applicantScreeningAnswersJson}}

SUBMITTED DOCUMENT CONTENT:
{{documentsText}}

ADDITIONAL TECHNICAL CONTEXT:

EXPECTED DOCUMENTS:
{{expectedDocumentsText}}

DOCUMENT REQUIREMENTS:
{{documentRequirementsText}}

REQUIREMENT PREFERENCES:
{{jobRequirementPreferencesText}}

APPLICANT PHOTO URL:
{{applicantPhotoUrl}}

Return ONLY valid JSON with this exact shape:
{
  "title": "short title",
  "description": "2-3 sentence summary",
  "qualificationAnalysis": [
    {
      "qualificationId": "id of qualification if provided",
      "qualification": "exact qualification text",
      "rawScore": 0,
      "evidence": "specific evidence"
    }
  ],
  "documentAnalysis": [
    {
      "fileName": "exact document label",
      "analysis": "short document summary",
      "authenticityScore": 0,
      "authenticityIssues": ["clear issue descriptions; include photo-document inconsistency when observed"]
    }
  ],
  "overallAnalysis": "overall assessment",
  "conclusion": "final recommendation summary"
}`;

export const DEFAULT_ANALYSIS_PROMPT_TEMPLATE = `You are evaluating one job application.

IMPORTANT RULES:
- Score ONLY against the provided qualifications.
- Do NOT invent additional mandatory criteria, soft skills lists, or red flags.
- For each qualification, assign rawScore from 0 to 100 and cite concrete evidence from submitted documents or answers.
- Keep scoring objective and evidence-based.
- The backend will apply SAW weighting and normalization; you only provide raw scores.
- If APPLICANT PHOTO URL is provided, strictly compare visible identity cues in that photo against submitted documents (resume/CV, IDs, certificates, profile photos, signatures where applicable).
- If identity cues appear inconsistent, record this clearly in documentAnalysis.authenticityIssues and reduce authenticityScore accordingly.
- If APPLICANT PHOTO URL is not provided or inaccessible, do NOT invent photo-based findings; explicitly state photo verification was unavailable.
- Do NOT fail authenticity just because a document lacks a face photo; focus on evidence present in provided content and files.
- Use SUBMITTED FILES BY REQUIREMENT to verify which uploaded files map to each requirement; mention requirement names when flagging authenticity issues.
- If required documents appear missing, mismatched, or unmapped to any requirement, capture that in documentAnalysis.authenticityIssues.

{{barsRubricText}}

SCORING CALIBRATION RULES:
- Select the closest band first, then fine-tune inside that band based on evidence quality.
- If evidence is contradictory, unverifiable, or conflicts with authenticity checks, cap score at 59 unless conflicts are resolved by stronger evidence.
- If there is zero relevant evidence, score must be 0.

BARS RAW SCORE FORMULA (PER APPLICANT i, QUALIFICATION j):
- Select rubric band bounds [L_j, U_j] from the ranges above.
- Assign internal evidence factors in [0,1]:
  coverage_j = how much of qualification criteria are demonstrated by evidence.
  quality_j = specificity/verifiability of cited evidence.
  consistency_j = consistency across resume/documents/answers/photo checks (if available).
- Compute raw score:
  x_ij = round(L_j + (U_j - L_j) * (0.50 * coverage_j + 0.30 * quality_j + 0.20 * consistency_j))
- Apply constraints:
  x_ij must be an integer in [0,100].
  if no relevant evidence exists, set x_ij = 0.
  if material contradictions or authenticity concerns remain unresolved, enforce x_ij <= 59.

JOB DESCRIPTION:
{{jobDescription}}

QUALIFICATIONS TO SCORE:
{{qualificationsText}}

APPLICANT PERSONAL INFO:
{{applicantPersonalInfoJson}}

APPLICANT SCREENING ANSWERS:
{{applicantScreeningAnswersJson}}

SUBMITTED DOCUMENT CONTENT:
{{documentsText}}

ADDITIONAL TECHNICAL CONTEXT:

EXPECTED DOCUMENTS:
{{expectedDocumentsText}}

DOCUMENT REQUIREMENTS:
{{documentRequirementsText}}

SUBMITTED FILES BY REQUIREMENT:
{{submittedDocumentsByRequirementText}}

REQUIREMENT PREFERENCES:
{{jobRequirementPreferencesText}}

APPLICANT PHOTO URL:
{{applicantPhotoUrl}}

Return ONLY valid JSON with this exact shape:
{
  "title": "short title",
  "description": "2-3 sentence summary",
  "qualificationAnalysis": [
    {
      "qualificationId": "id of qualification if provided",
      "qualification": "exact qualification text",
      "rawScore": 0,
      "evidence": "Band: 60-79 (Meets Requirement); Basis: ...; Gaps: ..."
    }
  ],
  "documentAnalysis": [
    {
      "fileName": "exact document label",
      "analysis": "short document summary",
      "authenticityScore": 0,
      "authenticityIssues": ["clear issue descriptions; include photo-document inconsistency when observed"]
    }
  ],
  "overallAnalysis": "overall assessment",
  "conclusion": "final recommendation summary"
}`;

export const DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID = "default";
export const DEFAULT_ANALYSIS_PROMPT_TEMPLATE_NAME = "Default Template";

export type AnalysisPromptTemplateItem = {
  id: string;
  name: string;
  template: string;
};

export const ANALYSIS_PROMPT_TEMPLATE_PLACEHOLDER_LABELS = [
  "{{jobDescription}}",
  "{{qualificationsText}}",
  "{{applicantPersonalInfoJson}}",
  "{{applicantScreeningAnswersJson}}",
  "{{documentsText}}",
  "{{expectedDocumentsText}}",
  "{{documentRequirementsText}}",
  "{{submittedDocumentsByRequirementText}}",
  "{{jobRequirementPreferencesText}}",
  "{{applicantPhotoUrl}}",
] as const;

const ANALYSIS_PROMPT_TEMPLATE_PLACEHOLDER_KEYS =
  ANALYSIS_PROMPT_TEMPLATE_PLACEHOLDER_LABELS.map((token) =>
    token.slice(2, -2),
  );

const JSON_SHAPE_MARKER = "Return ONLY valid JSON with this exact shape:";

const NORMALIZED_PLACEHOLDER_KEY_MAP = new Map(
  ANALYSIS_PROMPT_TEMPLATE_PLACEHOLDER_KEYS.map((key) => [
    normalizePlaceholderKeyValue(key),
    key,
  ]),
);

export type ScoringBandInput = {
  minScore: number;
  maxScore: number;
  label: string;
  description: string;
};

export const DEFAULT_BARS_SCORING_BANDS: ScoringBandInput[] = [
  { minScore: 0, maxScore: 19, label: "No Evidence", description: "Qualification not supported by submitted content." },
  { minScore: 20, maxScore: 39, label: "Weak Evidence", description: "Minimal or generic mention; weak relevance to qualification." },
  { minScore: 40, maxScore: 59, label: "Partial Evidence", description: "Some relevant evidence exists but key criteria are incomplete." },
  { minScore: 60, maxScore: 79, label: "Meets Requirement", description: "Clear and relevant evidence supports most expected criteria." },
  { minScore: 80, maxScore: 89, label: "Strong Match", description: "Strong, consistent evidence with above-average alignment." },
  { minScore: 90, maxScore: 100, label: "Exceptional Match", description: "Comprehensive, highly consistent, and verifiable evidence." },
];

export function buildBarsRubricText(bands: ScoringBandInput[]): string {
  const sorted = [...bands].sort((a, b) => a.minScore - b.minScore);
  const lines = sorted.map(
    (band) => `- ${band.minScore}-${band.maxScore} (${band.label}): ${band.description}`,
  );
  return `QUALIFICATION SCORING RUBRIC (BARS-INSPIRED FOR RAW SCORE x_ij):\n${lines.join("\n")}`;
}

type AnalysisPromptTemplateValues = {
  jobDescription: string;
  qualificationsText: string;
  applicantPersonalInfoJson: string;
  applicantScreeningAnswersJson: string;
  documentsText: string;
  expectedDocumentsText: string;
  documentRequirementsText: string;
  submittedDocumentsByRequirementText: string;
  jobRequirementPreferencesText: string;
  applicantPhotoUrl: string;
  barsRubricText: string;
};

function normalizePlaceholderKeyValue(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function resolveAutocorrectPlaceholderKey(rawKey: string): string | null {
  const normalizedInput = normalizePlaceholderKeyValue(rawKey);
  if (!normalizedInput) return null;

  const exactMatch = NORMALIZED_PLACEHOLDER_KEY_MAP.get(normalizedInput);
  if (exactMatch) {
    return exactMatch;
  }

  let bestMatch: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  let hasTie = false;

  for (const key of ANALYSIS_PROMPT_TEMPLATE_PLACEHOLDER_KEYS) {
    const distance = levenshteinDistance(
      normalizedInput,
      normalizePlaceholderKeyValue(key),
    );

    if (distance < bestDistance) {
      bestDistance = distance;
      bestMatch = key;
      hasTie = false;
      continue;
    }

    if (distance === bestDistance) {
      hasTie = true;
    }
  }

  const maxAllowedDistance = Math.max(
    1,
    Math.floor(normalizedInput.length * 0.34),
  );

  if (hasTie || bestMatch === null || bestDistance > maxAllowedDistance) {
    return null;
  }

  return bestMatch;
}

export type AnalysisPromptPlaceholderCorrection = {
  start: number;
  end: number;
  replacement: string;
};

export function autocorrectAnalysisPromptTemplatePlaceholdersDetailed(
  template: string,
): {
  template: string;
  corrections: AnalysisPromptPlaceholderCorrection[];
} {
  const corrections: AnalysisPromptPlaceholderCorrection[] = [];

  const corrected = template.replace(
    /\{\{\s*([a-zA-Z0-9_\- ]+?)\s*\}\}?/g,
    (fullMatch, placeholderKey: string, offset: number) => {
      const resolvedKey = resolveAutocorrectPlaceholderKey(placeholderKey);
      if (!resolvedKey) {
        return fullMatch;
      }

      const replacement = `{{${resolvedKey}}}`;
      if (replacement === fullMatch) {
        return fullMatch;
      }

      corrections.push({
        start: offset,
        end: offset + fullMatch.length,
        replacement,
      });

      return replacement;
    },
  );

  return {
    template: corrected,
    corrections,
  };
}

export function autocorrectAnalysisPromptTemplatePlaceholders(
  template: string,
): string {
  return autocorrectAnalysisPromptTemplatePlaceholdersDetailed(template).template;
}

function normalizeTemplateWhitespace(template: string): string {
  return template
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

function canonicalizeTemplateForComparison(template: string): string {
  return normalizeTemplateWhitespace(template).trim();
}

function isKnownLegacyDefaultTemplate(template: string): boolean {
  const candidate = canonicalizeTemplateForComparison(template);
  if (!candidate) return false;

  const lowerCandidate = candidate.toLowerCase();
  const hasSubmittedFilesRule = lowerCandidate.includes(
    "use submitted files by requirement",
  );
  const hasBarsRubric = lowerCandidate.includes(
    "qualification scoring rubric (bars-inspired for raw score x_ij)",
  );
  const hasBarsFormula = lowerCandidate.includes(
    "bars raw score formula (per applicant i, qualification j)",
  );

  if (hasSubmittedFilesRule && !hasBarsRubric) {
    return true;
  }

  if (hasBarsRubric && !hasBarsFormula) {
    return true;
  }

  return [
    LEGACY_DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
    LEGACY_DEFAULT_ANALYSIS_PROMPT_TEMPLATE_V2,
  ]
    .map(canonicalizeTemplateForComparison)
    .includes(candidate);
}

function findBalancedJsonObjectEnd(
  text: string,
  objectStartIndex: number,
): number | null {
  let depth = 0;
  let inString = false;
  let isEscaped = false;

  for (let index = objectStartIndex; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      if (isEscaped) {
        isEscaped = false;
        continue;
      }

      if (char === "\\") {
        isEscaped = true;
        continue;
      }

      if (char === '"') {
        inString = false;
      }

      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === "{") {
      depth += 1;
      continue;
    }

    if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }

  return null;
}

function formatJsonShapeBlock(template: string): string {
  const markerIndex = template.indexOf(JSON_SHAPE_MARKER);
  if (markerIndex < 0) {
    return template;
  }

  const jsonStart = template.indexOf("{", markerIndex + JSON_SHAPE_MARKER.length);
  if (jsonStart < 0) {
    return template;
  }

  const jsonEnd = findBalancedJsonObjectEnd(template, jsonStart);
  if (jsonEnd === null) {
    return template;
  }

  const jsonBlock = template.slice(jsonStart, jsonEnd + 1);

  try {
    const parsed = JSON.parse(jsonBlock) as unknown;
    const formatted = JSON.stringify(parsed, null, 2);
    return template.slice(0, jsonStart) + formatted + template.slice(jsonEnd + 1);
  } catch {
    return template;
  }
}

export function organizeAnalysisPromptTemplate(template: string): string {
  const normalized = normalizeTemplateWhitespace(template);
  const corrected = autocorrectAnalysisPromptTemplatePlaceholders(normalized);
  return formatJsonShapeBlock(corrected);
}

function normalizeTemplateId(value: unknown, index: number): string {
  const fallback = `template_${index + 1}`;
  const raw = String(value || "").trim();
  if (!raw) return fallback;

  const normalized = raw
    .toLowerCase()
    .replace(/[^a-z0-9_\-\s]/g, "")
    .replace(/[\s]+/g, "_")
    .trim();

  return normalized || fallback;
}

function normalizeTemplateName(value: unknown, index: number): string {
  const raw = String(value || "").trim();
  return raw || `Template ${index + 1}`;
}

function defaultTemplateItem(): AnalysisPromptTemplateItem {
  return {
    id: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
    name: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_NAME,
    template: DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
  };
}

function ensureUniqueId(existingIds: Set<string>, preferred: string): string {
  if (!existingIds.has(preferred)) return preferred;

  let counter = 2;
  let next = `${preferred}_${counter}`;
  while (existingIds.has(next)) {
    counter += 1;
    next = `${preferred}_${counter}`;
  }

  return next;
}

const LEGACY_TOKEN_MAP: Record<keyof AnalysisPromptTemplateValues, string[]> = {
  jobDescription: ["${params.jobDescription}"],
  qualificationsText: ["${qualificationsText}"],
  applicantPersonalInfoJson: [
    "${JSON.stringify(params.applicantData.personalInfo, null, 2)}",
  ],
  applicantScreeningAnswersJson: [
    "${JSON.stringify(params.applicantData.screeningAnswers, null, 2)}",
  ],
  documentsText: ["${documentsText}"],
  expectedDocumentsText: ["${expectedDocumentsText}"],
  documentRequirementsText: ["${documentRequirementsText}"],
  submittedDocumentsByRequirementText: ["${submittedDocumentsByRequirementText}"],
  jobRequirementPreferencesText: ["${jobRequirementPreferencesText}"],
  applicantPhotoUrl: ["${params.applicantPhotoUrl || \"Not provided\"}"],
  barsRubricText: [],
};

export function normalizeAnalysisPromptTemplate(
  template: string | null | undefined,
): string {
  const trimmed = String(template || "").trim();
  if (isKnownLegacyDefaultTemplate(trimmed)) {
    return DEFAULT_ANALYSIS_PROMPT_TEMPLATE;
  }
  if (!trimmed) {
    return DEFAULT_ANALYSIS_PROMPT_TEMPLATE;
  }

  return organizeAnalysisPromptTemplate(trimmed);
}

export function ensureAnalysisPromptTemplateSet(params: {
  templates?: unknown;
  activeTemplateId?: string | null;
  fallbackTemplate?: string | null;
}): {
  templates: AnalysisPromptTemplateItem[];
  activeTemplateId: string;
  activeTemplate: string;
} {
  const parsedTemplates = Array.isArray(params.templates) ? params.templates : [];
  const normalizedTemplates: AnalysisPromptTemplateItem[] = [];
  const seenIds = new Set<string>();

  for (let index = 0; index < parsedTemplates.length; index += 1) {
    const candidate = parsedTemplates[index] as {
      id?: unknown;
      name?: unknown;
      template?: unknown;
    };

    const normalizedTemplate = normalizeAnalysisPromptTemplate(
      typeof candidate.template === "string" ? candidate.template : undefined,
    );

    const preferredId = normalizeTemplateId(candidate.id, index);
    const id = ensureUniqueId(seenIds, preferredId);
    seenIds.add(id);

    normalizedTemplates.push({
      id,
      name: normalizeTemplateName(candidate.name, index),
      template: normalizedTemplate,
    });
  }

  const hasDefault = normalizedTemplates.some(
    (item) => item.id === DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
  );

  if (!hasDefault) {
    normalizedTemplates.unshift(defaultTemplateItem());
    seenIds.add(DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID);
  }

  if (normalizedTemplates.length === 0) {
    normalizedTemplates.push(defaultTemplateItem());
    seenIds.add(DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID);
  }

  const normalizedFallbackTemplate = normalizeAnalysisPromptTemplate(
    params.fallbackTemplate,
  );

  if (
    normalizedFallbackTemplate !== DEFAULT_ANALYSIS_PROMPT_TEMPLATE &&
    !normalizedTemplates.some((item) => item.template === normalizedFallbackTemplate)
  ) {
    const legacyId = ensureUniqueId(seenIds, "legacy_active");
    seenIds.add(legacyId);
    normalizedTemplates.push({
      id: legacyId,
      name: "Imported Active Template",
      template: normalizedFallbackTemplate,
    });
  }

  const requestedActiveId = String(params.activeTemplateId || "").trim();
  let activeTemplateId = requestedActiveId;

  if (!normalizedTemplates.some((item) => item.id === activeTemplateId)) {
    const fallbackMatch = normalizedTemplates.find(
      (item) => item.template === normalizedFallbackTemplate,
    );

    activeTemplateId =
      fallbackMatch?.id ||
      (normalizedTemplates.some((item) => item.id === DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID)
        ? DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID
        : normalizedTemplates[0].id);
  }

  const activeTemplate =
    normalizedTemplates.find((item) => item.id === activeTemplateId)?.template ||
    DEFAULT_ANALYSIS_PROMPT_TEMPLATE;

  return {
    templates: normalizedTemplates,
    activeTemplateId,
    activeTemplate,
  };
}

export function resolveActiveAnalysisPromptTemplate(params: {
  templates?: unknown;
  activeTemplateId?: string | null;
  fallbackTemplate?: string | null;
}): string {
  return ensureAnalysisPromptTemplateSet(params).activeTemplate;
}

export function renderAnalysisPromptTemplate(params: {
  template: string | null | undefined;
  values: AnalysisPromptTemplateValues;
}): string {
  const normalizedTemplate = normalizeAnalysisPromptTemplate(params.template);
  let rendered = normalizedTemplate;

  for (const [key, value] of Object.entries(params.values) as [
    keyof AnalysisPromptTemplateValues,
    string,
  ][]) {
    rendered = rendered.split(`{{${key}}}`).join(value);

    for (const legacyToken of LEGACY_TOKEN_MAP[key]) {
      rendered = rendered.split(legacyToken).join(value);
    }
  }

  return rendered;
}
