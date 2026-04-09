import { NextRequest, NextResponse } from "next/server";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { db } from "@/db/drizzle";
import { applicationFormGroup, applicationFormItem } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import type {
  ApplicationFormGroup,
  ApplicationFormItem,
} from "@/types/application-form";

type PrefillMode = "first-group" | "all-groups";

type DocumentKind = "pdf" | "image" | "unknown";

type PrefillDocumentInput = {
  requirementName?: string;
  fileUrl?: string;
};

type SourceMatcher = {
  sourceKey: string;
  labels: string[];
};

type SourceIntent =
  | "first-name"
  | "middle-name"
  | "middle-initial"
  | "last-name"
  | "suffix"
  | "email"
  | "phone"
  | "address"
  | "educational-attainment"
  | "course-degree"
  | "school-graduated";

type ResumeSignals = {
  firstName?: string;
  middleName?: string;
  middleInitial?: string;
  lastName?: string;
  suffix?: string;
  email?: string;
  phone?: string;
  address?: string;
  educationalAttainment?: string;
  courseDegree?: string;
  schoolGraduated?: string;
};

const EDUCATIONAL_ATTAINMENT_OPTIONS = [
  "High School Graduate",
  "Vocational",
  "College Level",
  "College Graduate",
  "Completed Master's Degree",
  "Vocational/TVET",
];

type ParsedPersonalData = {
  values: Record<string, string>;
  confidence: number;
};

type ExtractedDocument = {
  requirementName: string;
  requirementKey: string;
  fileUrl: string;
  documentType: DocumentKind;
  textLength: number;
  usedGeminiFallback?: boolean;
  parsed: ParsedPersonalData;
};

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

function normalizeRequirementKey(value: string): string {
  return normalizeFieldKey(value || "");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compactSpacedCaps(value: string): string {
  return value.replace(/\b(?:[A-Z]\s){2,}[A-Z]\b/g, (match) =>
    match.replace(/\s+/g, ""),
  );
}

function cleanExtractedValue(value?: string): string | undefined {
  if (!value) return undefined;

  const cleaned = compactSpacedCaps(value)
    .replace(/\s+/g, " ")
    .replace(/^PROFILE\s*[:\-]?\s*/i, "")
    .replace(/^[\-:;,.|\s]+/, "")
    .trim();

  return cleaned || undefined;
}

function findBestOptionMatch(value: string, options: string[] = []): string | undefined {
  if (!value || options.length === 0) return undefined;

  const normalizedValue = normalizeText(value);
  return options.find((option) => {
    const normalizedOption = normalizeText(option);
    return (
      normalizedValue === normalizedOption ||
      normalizedValue.includes(normalizedOption) ||
      normalizedOption.includes(normalizedValue)
    );
  });
}

function detectDocumentKind(contentType: string, fileUrl: string): DocumentKind {
  const loweredContentType = contentType.toLowerCase();
  const loweredUrl = fileUrl.toLowerCase();

  if (loweredContentType.includes("pdf") || loweredUrl.includes(".pdf")) {
    return "pdf";
  }

  if (
    loweredContentType.includes("image/") ||
    /\.(png|jpe?g|webp|gif|bmp|tiff?)($|\?)/i.test(loweredUrl)
  ) {
    return "image";
  }

  return "unknown";
}

async function extractTextWithPdfJs(buffer: Buffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  const workerCandidates = [
    path.join(process.cwd(), "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.mjs"),
    path.join(process.cwd(), "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.min.mjs"),
  ];

  const workerPath = workerCandidates.find((candidate) => existsSync(candidate));
  if (workerPath) {
    const workerUrl = workerPath.startsWith("file:")
      ? workerPath
      : pathToFileURL(workerPath).toString();
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  }

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    isEvalSupported: false,
    disableFontFace: true,
  });

  const pdfDocument = await loadingTask.promise;

  try {
    const pagesText: string[] = [];

    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber++) {
      const page = await pdfDocument.getPage(pageNumber);
      const textContent = await page.getTextContent();

      const textItems = textContent.items
        .map((item) => {
          if (!("str" in item)) return null;

          const str = String(item.str || "")
            .replace(/\s+/g, " ")
            .trim();
          if (!str) return null;

          const transform =
            "transform" in item && Array.isArray(item.transform) ? item.transform : undefined;
          const x = typeof transform?.[4] === "number" ? transform[4] : 0;
          const y = typeof transform?.[5] === "number" ? transform[5] : 0;

          return { str, x, y };
        })
        .filter((item): item is { str: string; x: number; y: number } => Boolean(item));

      const groupedLines: Array<{ y: number; items: Array<{ str: string; x: number }> }> = [];

      for (const item of textItems) {
        let line = groupedLines.find((group) => Math.abs(group.y - item.y) <= 2.5);
        if (!line) {
          line = { y: item.y, items: [] };
          groupedLines.push(line);
        }

        line.items.push({ str: item.str, x: item.x });
      }

      const pageText = groupedLines
        .sort((a, b) => b.y - a.y)
        .map((line) =>
          line.items
            .sort((a, b) => a.x - b.x)
            .map((entry) => entry.str)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim(),
        )
        .filter(Boolean)
        .join("\n");

      if (pageText.trim()) {
        pagesText.push(pageText);
      }

      page.cleanup();
    }

    return pagesText.join("\n").trim();
  } finally {
    await pdfDocument.destroy();
  }
}

async function extractTextFromPdfUrl(fileUrl: string): Promise<string> {
  const response = await fetch(fileUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch file: ${response.status} ${response.statusText}`);
  }

  const contentType = response.headers.get("content-type") || "";
  const looksLikePdf = contentType.includes("pdf") || fileUrl.toLowerCase().includes(".pdf");

  if (!looksLikePdf) {
    throw new Error("Unsupported file type. Only PDF is supported for prefill extraction.");
  }

  const buffer = Buffer.from(await response.arrayBuffer());

  return extractTextWithPdfJs(buffer);
}

async function extractTextFromImageUrl(fileUrl: string): Promise<string> {
  try {
    const { extractTextFromURL } = await import("@/lib/gemini");
    return await extractTextFromURL(fileUrl);
  } catch (error) {
    console.error("Gemini image extraction failed:", error);
    return "";
  }
}

async function extractTextFromDocumentUrl(
  fileUrl: string,
): Promise<{ text: string; documentType: DocumentKind }> {
  const response = await fetch(fileUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch file: ${response.status} ${response.statusText}`);
  }

  const contentType = response.headers.get("content-type") || "";
  const documentType = detectDocumentKind(contentType, fileUrl);

  if (documentType === "image") {
    return {
      text: await extractTextFromImageUrl(fileUrl),
      documentType,
    };
  }

  if (documentType === "pdf") {
    const buffer = Buffer.from(await response.arrayBuffer());
    return {
      text: await extractTextWithPdfJs(buffer),
      documentType,
    };
  }

  try {
    const fallbackPdfText = await extractTextFromPdfUrl(fileUrl);
    if (fallbackPdfText) {
      return {
        text: fallbackPdfText,
        documentType: "unknown",
      };
    }
  } catch {
    // Ignore and continue to image fallback.
  }

  const fallbackImageText = await extractTextFromImageUrl(fileUrl);
  return {
    text: fallbackImageText,
    documentType: "unknown",
  };
}

function buildSourceMatchersFromSchema(schema: ApplicationFormGroup[]): SourceMatcher[] {
  const bySource = new Map<string, Set<string>>();

  for (const group of schema) {
    for (const item of group.items || []) {
      if (item.type === "consent" || item.autoFillEnabled === false) continue;

      const sourceKey = normalizeFieldKey(item.fieldKey || item.label || "");
      if (!sourceKey) continue;

      const labels = bySource.get(sourceKey) || new Set<string>();

      const label = String(item.label || "").trim();
      const fieldKey = String(item.fieldKey || "").trim();

      if (label) {
        labels.add(label);
        labels.add(label.replace(/_/g, " "));
      }

      if (fieldKey) {
        labels.add(fieldKey);
        labels.add(fieldKey.replace(/_/g, " "));
      }

      labels.add(sourceKey.replace(/_/g, " "));
      bySource.set(sourceKey, labels);
    }
  }

  return Array.from(bySource.entries()).map(([sourceKey, labels]) => ({
    sourceKey,
    labels: Array.from(labels)
      .map((label) => label.trim())
      .filter(Boolean),
  }));
}

function extractLabelValuePairs(fullText: string): Record<string, string> {
  const values: Record<string, string> = {};
  const expression = /(?:^|\n)\s*([A-Za-z][A-Za-z0-9&/().,'\-\s]{1,80})\s*[:\-]\s*([^\n]{1,200})/g;

  for (const match of fullText.matchAll(expression)) {
    const rawLabel = match[1] || "";
    const rawValue = match[2] || "";

    const key = normalizeFieldKey(rawLabel);
    const value = cleanExtractedValue(rawValue);

    if (!key || !value) continue;
    if (!values[key]) values[key] = value;
  }

  return values;
}

function parseLabelValue(fullText: string, labels: string[]): string | undefined {
  const cleanedLabels = labels.map((label) => label.trim()).filter(Boolean);
  if (!cleanedLabels.length) return undefined;

  const expression = new RegExp(
    `(?:^|\\n)\\s*(?:${cleanedLabels.map((label) => escapeRegExp(label)).join("|")})\\s*[:\\-]\\s*([^\\n]+)`,
    "i",
  );

  const match = fullText.match(expression)?.[1];
  return cleanExtractedValue(match);
}

function parseInlineLabelValue(
  fullText: string,
  labels: string[],
  stopLabels: string[] = [],
  maxChars = 120,
): string | undefined {
  const cleanedLabels = labels.map((label) => label.trim()).filter(Boolean);
  if (!cleanedLabels.length) return undefined;

  const flattened = compactSpacedCaps(fullText).replace(/\s+/g, " ").trim();
  if (!flattened) return undefined;

  const labelPattern = cleanedLabels.map((label) => escapeRegExp(label)).join("|");
  const stopPattern = stopLabels.length
    ? `(?=\\s+(?:${stopLabels.map((label) => escapeRegExp(label)).join("|")})\\b|$)`
    : "";

  const expression = new RegExp(
    `\\b(?:${labelPattern})\\b\\s*(?::|-)??\\s*([^\\n]{1,${maxChars}}?)${stopPattern}`,
    "i",
  );

  const match = expression.exec(flattened)?.[1];
  return cleanExtractedValue(match);
}

function inferMatcherIntent(matcher: SourceMatcher): SourceIntent | undefined {
  const keyBlob = normalizeFieldKey([matcher.sourceKey, ...matcher.labels].join(" "));

  const hasAny = (...needles: string[]) =>
    needles.some((needle) => keyBlob.includes(needle));

  if (hasAny("email", "e_mail")) return "email";
  if (hasAny("phone", "mobile", "contact")) return "phone";
  if (hasAny("last_name", "lastname", "surname", "family_name")) return "last-name";
  if (hasAny("first_name", "firstname", "given_name")) return "first-name";
  if (hasAny("middle_initial", "middleinitial")) return "middle-initial";
  if (hasAny("middle_name", "middlename")) return "middle-name";
  if (hasAny("suffix")) return "suffix";
  if (hasAny("address", "location", "residence", "home_address")) return "address";
  if (hasAny("educational_attainment", "highest_educational_attainment", "education_level", "attainment")) {
    return "educational-attainment";
  }
  if (hasAny("course_degree", "coursedegree", "course", "degree", "major", "program")) {
    return "course-degree";
  }
  if (hasAny("school", "alma_mater", "university", "college", "institute")) {
    return "school-graduated";
  }

  return undefined;
}

function deriveResumeSignals(lines: string[], fullText: string): ResumeSignals {
  const emailMatch = fullText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = fullText.match(/(\+?63\s?\d{3}\s?\d{3}\s?\d{4}|09\d{9}|\(?\d{3,4}\)?[-\s]?\d{3}[-\s]?\d{4})/);
  const suffixMatch = fullText.match(/\b(jr\.?|sr\.?|ii|iii|iv)\b/i);

  const isLikelyNoise = (line: string) =>
    /^(profile|summary|objective|about me|experience|skills|references)\b/i.test(line);

  const candidateNameLine = lines.find((line) => {
    if (line.length < 3 || line.length > 80) return false;
    if (/@|\d{4,}/.test(line)) return false;
    if (isLikelyNoise(line)) return false;
    return /^[A-Za-z.,'\-\s]+$/.test(line);
  });

  const headingNameLine = lines.slice(0, 14).find((line) => {
    if (line.length < 5 || line.length > 80) return false;
    if (/@|\d/.test(line)) return false;
    if (isLikelyNoise(line)) return false;

    const words = line.split(/\s+/).filter(Boolean);
    if (words.length < 2 || words.length > 4) return false;

    return words.every((word) => /^[A-Z][A-Z'\-.]*$/i.test(word));
  });

  let firstName: string | undefined;
  let middleName: string | undefined;
  let lastName: string | undefined;

  if (candidateNameLine) {
    if (candidateNameLine.includes(",")) {
      const [rawLastName, rawNameRemainder] = candidateNameLine.split(",", 2);
      const remainderTokens = (rawNameRemainder || "")
        .replace(/[^A-Za-z.'\-\s]/g, "")
        .split(/\s+/)
        .filter(Boolean);

      lastName = cleanExtractedValue(rawLastName.replace(/[^A-Za-z.'\-\s]/g, ""));
      if (remainderTokens.length >= 1) {
        firstName = cleanExtractedValue(remainderTokens[0]);
      }
      if (remainderTokens.length > 1) {
        middleName = cleanExtractedValue(remainderTokens.slice(1).join(" "));
      }
    } else {
      const tokens = candidateNameLine
        .replace(/[^A-Za-z.,'\-\s]/g, "")
        .split(/\s+/)
        .filter(Boolean);

      if (tokens.length >= 2) {
        firstName = cleanExtractedValue(tokens[0]);
        lastName = cleanExtractedValue(tokens[tokens.length - 1].replace(/,$/, ""));
        if (tokens.length > 2) {
          middleName = cleanExtractedValue(tokens.slice(1, -1).join(" "));
        }
      }
    }
  }

  if ((!firstName || !lastName) && headingNameLine) {
    const tokens = headingNameLine
      .replace(/[^A-Za-z.,'\-\s]/g, "")
      .split(/\s+/)
      .filter(Boolean);

    if (tokens.length >= 2) {
      firstName = firstName || cleanExtractedValue(tokens[0]);
      lastName = lastName || cleanExtractedValue(tokens[tokens.length - 1].replace(/,$/, ""));

      if (!middleName && tokens.length > 2) {
        middleName = cleanExtractedValue(tokens.slice(1, -1).join(" "));
      }
    }
  }

  const addressFromLine = lines.find((line) => {
    if (/@/.test(line)) return false;
    if (/(\+?63\s?\d{3}\s?\d{3}\s?\d{4}|09\d{9})/.test(line)) return false;

    return /(city|province|street|st\.?|avenue|ave\.?|road|rd\.?|barangay|brgy|purok|block|lot)/i.test(
      line,
    );
  });

  const educationLine = lines.find((line) =>
    /(high school graduate|vocational|college level|college graduate|master|tvet)/i.test(line),
  );

  const degreeLine = lines.find(
    (line) =>
      /(bachelor|bs\b|ba\b|master|phd|degree|course|major|program)/i.test(line) &&
      !isLikelyNoise(line) &&
      line.length <= 100,
  );

  const schoolLine = lines.find(
    (line) =>
      /(university|college|institute|school)/i.test(line) &&
      !isLikelyNoise(line) &&
      line.length <= 110,
  );

  const inferredAttainment =
    findBestOptionMatch(educationLine || "", EDUCATIONAL_ATTAINMENT_OPTIONS) ||
    cleanExtractedValue(educationLine) ||
    (/(bachelor|bs\b|ba\b|college diploma|college)/i.test(`${degreeLine || ""} ${fullText}`)
      ? "College Graduate"
      : undefined);

  const normalizedMiddleName = cleanExtractedValue(middleName);

  return {
    firstName: cleanExtractedValue(firstName),
    middleName: normalizedMiddleName,
    middleInitial: normalizedMiddleName
      ? normalizedMiddleName.charAt(0).toUpperCase()
      : undefined,
    lastName: cleanExtractedValue(lastName),
    suffix: cleanExtractedValue(suffixMatch?.[0]),
    email: cleanExtractedValue(emailMatch?.[0]),
    phone: cleanExtractedValue(phoneMatch?.[0]),
    address: cleanExtractedValue(addressFromLine),
    educationalAttainment: inferredAttainment,
    courseDegree: cleanExtractedValue(degreeLine),
    schoolGraduated: cleanExtractedValue(schoolLine),
  };
}

function getSignalValueByIntent(signals: ResumeSignals, intent: SourceIntent): string | undefined {
  switch (intent) {
    case "first-name":
      return signals.firstName;
    case "middle-name":
      return signals.middleName;
    case "middle-initial":
      return signals.middleInitial;
    case "last-name":
      return signals.lastName;
    case "suffix":
      return signals.suffix;
    case "email":
      return signals.email;
    case "phone":
      return signals.phone;
    case "address":
      return signals.address;
    case "educational-attainment":
      return signals.educationalAttainment;
    case "course-degree":
      return signals.courseDegree;
    case "school-graduated":
      return signals.schoolGraduated;
    default:
      return undefined;
  }
}

function parsePersonalDataFromTextWithMatchers(
  text: string,
  sourceMatchers: SourceMatcher[],
): ParsedPersonalData {
  const cleaned = compactSpacedCaps(text.replace(/\r/g, ""));
  const lines = cleaned
    .split("\n")
    .map((line) => cleanExtractedValue(line))
    .filter((line): line is string => Boolean(line));

  const fullText = lines.join("\n");
  const extractedLabelPairs = extractLabelValuePairs(fullText);
  const values: Record<string, string> = {};
  const resumeSignals = deriveResumeSignals(lines, fullText);

  const allLabels = Array.from(
    new Set(
      sourceMatchers
        .flatMap((matcher) => matcher.labels)
        .map((label) => normalizeText(label)),
    ),
  );

  let matchedSourceCount = 0;

  for (const matcher of sourceMatchers) {
    const sourceKey = normalizeFieldKey(matcher.sourceKey);
    if (!sourceKey) continue;

    if (values[sourceKey]) {
      matchedSourceCount += 1;
      continue;
    }

    const ownLabels = new Set(matcher.labels.map((label) => normalizeText(label)));
    const stopLabels = allLabels.filter((label) => !ownLabels.has(label));

    const fromLabelLine = parseLabelValue(fullText, matcher.labels);
    const fromInline = parseInlineLabelValue(fullText, matcher.labels, stopLabels, 140);

    const fromExistingMap = Object.entries(extractedLabelPairs).find(([key]) =>
      key === sourceKey || key.includes(sourceKey) || sourceKey.includes(key),
    )?.[1];

    const intent = inferMatcherIntent(matcher);
    const fromSignal = intent ? getSignalValueByIntent(resumeSignals, intent) : undefined;

    const value = cleanExtractedValue(fromLabelLine || fromInline || fromExistingMap || fromSignal);
    if (!value) continue;

    values[sourceKey] = value;
    matchedSourceCount += 1;
  }

  const confidence = sourceMatchers.length > 0
    ? Number((matchedSourceCount / sourceMatchers.length).toFixed(2))
    : Object.keys(values).length > 0
      ? 0.5
      : 0;

  return {
    values,
    confidence,
  };
}

function countPopulatedFields(data: ParsedPersonalData): number {
  return Object.keys(data.values).length;
}

function shouldUseGeminiFallback(data: ParsedPersonalData, documentType: DocumentKind): boolean {
  if (documentType !== "unknown") return false;

  const populated = countPopulatedFields(data);
  return populated <= 1;
}

function mergeParsedPersonalData(
  primary: ParsedPersonalData,
  secondary: ParsedPersonalData,
): ParsedPersonalData {
  const mergedValues: Record<string, string> = { ...primary.values };

  for (const [key, value] of Object.entries(secondary.values)) {
    if (!mergedValues[key] && value) {
      mergedValues[key] = value;
    }
  }

  const primaryCount = Object.keys(primary.values).length;
  const secondaryCount = Object.keys(secondary.values).length;
  const maxCount = Math.max(primaryCount, secondaryCount, 1);
  const confidence = Number((Object.keys(mergedValues).length / maxCount).toFixed(2));

  return {
    values: mergedValues,
    confidence,
  };
}

function getValueBySourceKey(data: ParsedPersonalData, sourceKey: string): string | undefined {
  const normalized = normalizeFieldKey(sourceKey);
  if (!normalized) return undefined;

  const direct = data.values[normalized];
  if (direct) return direct;

  return Object.entries(data.values).find(([key]) =>
    key === normalized || key.includes(normalized) || normalized.includes(key),
  )?.[1];
}

function formatPrefillValueByItemType(
  item: ApplicationFormItem,
  rawValue: string,
): string | string[] | undefined {
  if (item.type === "text" || item.type === "textarea") {
    return rawValue;
  }

  if (item.type === "radio") {
    return findBestOptionMatch(rawValue, item.options || []);
  }

  if (item.type === "multiCheckbox") {
    const matched = findBestOptionMatch(rawValue, item.options || []);
    return matched ? [matched] : undefined;
  }

  return undefined;
}

function mergeExtractedDocuments(extractedDocuments: ExtractedDocument[]): ParsedPersonalData {
  const merged: ParsedPersonalData = { values: {}, confidence: 0 };

  for (const document of extractedDocuments) {
    merged.values = {
      ...document.parsed.values,
      ...merged.values,
    };
  }

  const confidences = extractedDocuments
    .map((document) => document.parsed.confidence)
    .filter((value) => Number.isFinite(value));

  merged.confidence = confidences.length
    ? Number((confidences.reduce((sum, value) => sum + value, 0) / confidences.length).toFixed(2))
    : 0;

  return merged;
}

function resolveItemPrefillValue(
  item: ApplicationFormItem,
  extractedDocuments: ExtractedDocument[],
): string | string[] | undefined {
  if (item.type === "consent") return undefined;

  if (item.autoFillEnabled === false) return undefined;

  if (extractedDocuments.length === 0) return undefined;

  const sourceKey = normalizeFieldKey(item.fieldKey || item.label || "");
  if (!sourceKey) return undefined;

  const selectedRequirementKey = normalizeRequirementKey(item.autoFillRequirementName || "");
  if (!selectedRequirementKey) return undefined;

  const prioritizedDocuments = extractedDocuments.filter(
    (document) => document.requirementKey === selectedRequirementKey,
  );

  if (prioritizedDocuments.length === 0) return undefined;

  for (const document of prioritizedDocuments) {
    const rawValue = getValueBySourceKey(document.parsed, sourceKey);
    if (!rawValue) continue;

    const formattedValue = formatPrefillValueByItemType(item, rawValue);
    if (formattedValue !== undefined) {
      return formattedValue;
    }
  }

  return undefined;
}

function buildDynamicFormPrefill(
  schema: ApplicationFormGroup[],
  extractedDocuments: ExtractedDocument[],
  mode: PrefillMode,
): {
  prefillValues: Record<string, string | string[]>;
  targetedGroupIds: string[];
} {
  const sorted = [...schema].sort((a, b) => (a.order || 0) - (b.order || 0));
  const targetGroups = mode === "all-groups" ? sorted : sorted.slice(0, 1);

  const values: Record<string, string | string[]> = {};

  for (const group of targetGroups) {
    for (const item of group.items || []) {
      const value = resolveItemPrefillValue(item, extractedDocuments);
      if (value === undefined) continue;

      const fieldKey = normalizeFieldKey(item.fieldKey || item.label || "");
      if (!fieldKey) continue;
      values[fieldKey] = value;
    }
  }

  return {
    prefillValues: values,
    targetedGroupIds: targetGroups.map((group) => group.id),
  };
}

function mapSchemaFromTables(
  groups: Array<typeof applicationFormGroup.$inferSelect>,
  items: Array<typeof applicationFormItem.$inferSelect>,
): ApplicationFormGroup[] {
  const itemsByGroup = new Map<string, typeof items>();
  for (const item of items) {
    const current = itemsByGroup.get(item.groupId) || [];
    current.push(item);
    itemsByGroup.set(item.groupId, current);
  }

  return groups
    .map((group, groupIndex) => {
      const groupItems = (itemsByGroup.get(group.id) || [])
        .sort((a, b) => (a.order || 0) - (b.order || 0))
        .map((item) => ({
          id: item.id,
          label: item.label,
          fieldKey: item.fieldKey,
          type: item.type,
          isMandatory: item.isMandatory,
          description: item.description || "",
          placeholder: item.placeholder || "",
          options: Array.isArray(item.options) ? item.options : [],
          allowOther: item.allowOther,
          autoFillEnabled: item.autoFillEnabled,
          autoFillRequirementName: item.autoFillRequirementName || "",
        }));

      if (groupItems.length === 0) return null;

      return {
        id: group.id,
        title: group.title,
        description: group.description || "",
        pageTitle: group.pageTitle || "",
        order: Number.isFinite(group.order) ? Number(group.order) : groupIndex,
        items: groupItems,
      } as ApplicationFormGroup;
    })
    .filter((group): group is ApplicationFormGroup => Boolean(group));
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders() });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      fileUrl,
      requirementName,
      documents,
      jobId,
      prefillMode = "first-group",
    } = body as {
      fileUrl?: string;
      requirementName?: string;
      documents?: PrefillDocumentInput[];
      jobId?: string;
      prefillMode?: PrefillMode;
    };

    const normalizedDocuments = Array.isArray(documents)
      ? documents
          .map((document) => ({
            requirementName: (document.requirementName || "").trim(),
            fileUrl: (document.fileUrl || "").trim(),
          }))
          .filter((document) => Boolean(document.fileUrl))
      : [];

    if (normalizedDocuments.length === 0 && fileUrl) {
      normalizedDocuments.push({
        requirementName: (requirementName || "").trim(),
        fileUrl: fileUrl.trim(),
      });
    }

    if (normalizedDocuments.length === 0) {
      return NextResponse.json(
        { error: "Missing required field: fileUrl or documents[].fileUrl" },
        { status: 400, headers: corsHeaders() },
      );
    }

    if (!jobId || !String(jobId).trim()) {
      return NextResponse.json(
        { error: "Missing required field: jobId" },
        { status: 400, headers: corsHeaders() },
      );
    }

    const normalizedJobId = String(jobId).trim();

    const formGroups = await db
      .select()
      .from(applicationFormGroup)
      .where(eq(applicationFormGroup.jobPostingId, normalizedJobId))
      .orderBy(applicationFormGroup.order);

    const formItems = formGroups.length
      ? await db
          .select()
          .from(applicationFormItem)
          .where(inArray(applicationFormItem.groupId, formGroups.map((group) => group.id)))
          .orderBy(applicationFormItem.order)
      : [];

    const schema = mapSchemaFromTables(formGroups, formItems);

    if (schema.length === 0) {
      return NextResponse.json(
        { error: "No normalized application form schema found for this job posting." },
        { status: 404, headers: corsHeaders() },
      );
    }

    const sourceMatchers = buildSourceMatchersFromSchema(schema);

    if (sourceMatchers.length === 0) {
      return NextResponse.json(
        { error: "No auto-fill enabled fields configured for this job posting." },
        { status: 422, headers: corsHeaders() },
      );
    }

    const extractedDocuments = (
      await Promise.all(
        normalizedDocuments.map(async (document) => {
          const extracted = await extractTextFromDocumentUrl(document.fileUrl);
          const text = extracted.text.trim();
          if (!text) return null;

          const parsedByParser = parsePersonalDataFromTextWithMatchers(text, sourceMatchers);

          let parsed = parsedByParser;
          let usedGeminiFallback = false;

          if (shouldUseGeminiFallback(parsedByParser, extracted.documentType)) {
            const geminiText = (await extractTextFromImageUrl(document.fileUrl)).trim();
            if (geminiText) {
              const parsedByGeminiText = parsePersonalDataFromTextWithMatchers(geminiText, sourceMatchers);
              parsed = mergeParsedPersonalData(parsedByParser, parsedByGeminiText);
              usedGeminiFallback = true;
            }
          }

          return {
            requirementName: document.requirementName,
            requirementKey: normalizeRequirementKey(document.requirementName),
            fileUrl: document.fileUrl,
            documentType: extracted.documentType,
            textLength: text.length,
            usedGeminiFallback,
            parsed,
          } as ExtractedDocument;
        }),
      )
    ).filter((document): document is ExtractedDocument => Boolean(document));

    if (extractedDocuments.length === 0) {
      return NextResponse.json(
        { error: "No text could be extracted from the provided document(s)." },
        { status: 422, headers: corsHeaders() },
      );
    }

    const mergedExtractedData = mergeExtractedDocuments(extractedDocuments);

    let dynamicFormValues: Record<string, string | string[]> = {};
    let targetedGroupIds: string[] = [];

    if (schema.length > 0) {
      const built = buildDynamicFormPrefill(
        schema,
        extractedDocuments,
        prefillMode === "all-groups" ? "all-groups" : "first-group",
      );

      dynamicFormValues = built.prefillValues;
      targetedGroupIds = built.targetedGroupIds;
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          ...mergedExtractedData.values,
          confidence: mergedExtractedData.confidence,
        },
        extractedTextLength: extractedDocuments.reduce(
          (sum, document) => sum + document.textLength,
          0,
        ),
        extractedDocuments: extractedDocuments.map((document) => ({
          requirementName: document.requirementName,
          requirementKey: document.requirementKey,
          fileUrl: document.fileUrl,
          documentType: document.documentType,
          textLength: document.textLength,
          usedGeminiFallback: Boolean(document.usedGeminiFallback),
          confidence: document.parsed.confidence,
          extractedKeys: Object.keys(document.parsed.values),
        })),
        dynamicFormValues,
        prefillMeta: {
          mode: prefillMode === "all-groups" ? "all-groups" : "first-group",
          targetedGroupIds,
          extractedDocumentCount: extractedDocuments.length,
          note:
            prefillMode === "all-groups"
              ? "Prefilled all groups."
              : "Prefilled first group only (recommended for personal details page).",
        },
      },
      { headers: corsHeaders() },
    );
  } catch (error) {
    console.error("Error in extract-personal-data API:", error);
    return NextResponse.json(
      { error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) },
      { status: 500, headers: corsHeaders() },
    );
  }
}
