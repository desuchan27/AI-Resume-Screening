import "server-only";
import { getGeminiClient, isGeminiConfigured, isGeminiRegionUnsupportedError } from "@/lib/gemini";
import { StorageError, type AllowedMimeType } from "@/lib/uploaded-files";
import { downloadUploadedFile } from "@/server/services/storage";
import {
  PERSONAL_FIELD_ALIASES,
  PERSONAL_FIELD_KEYS,
  keyMatchesSource,
  normalizeFieldKey,
  pickFirstMatch,
  toCanonicalFieldKey,
} from "@/lib/applicant-fields";

export type SourceMatcher = {
  sourceKey: string;
  labels: string[];
  indicators: string[];
};

const GEMINI_MODEL = "gemini-2.5-flash";
const MAX_PROMPT_TEXT_LENGTH = 18_000;

let regionWarningLogged = false;

export async function extractText(file: { bytes: Buffer; mimeType: AllowedMimeType }): Promise<string> {
  if (!isGeminiConfigured()) return "";

  try {
    const response = await getGeminiClient().models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        { text: "Extract all readable text from this file. Return only the extracted text." },
        { inlineData: { data: file.bytes.toString("base64"), mimeType: file.mimeType } },
      ],
    });
    return response.text || "";
  } catch (error) {
    if (isGeminiRegionUnsupportedError(error)) {
      if (!regionWarningLogged) {
        console.warn("[Gemini] Text extraction is unavailable in this region. Continuing without Gemini OCR.");
        regionWarningLogged = true;
      }
      return "";
    }
    console.error("Text extraction failed:", error);
    return "";
  }
}

// For follow-up work on a saved application: a file that can't be downloaded is logged and skipped.
export async function extractTextFromKey(key: string): Promise<string> {
  try {
    return await extractText(await downloadUploadedFile(key));
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
    console.warn(`[storage] skipped file ${key}: ${error.code}`);
    return "";
  }
}

function cleanExtractedValue(value?: string): string | undefined {
  if (!value) return undefined;

  const cleaned = value
    .replace(/\s+/g, " ")
    .replace(/^PROFILE\s*[:\-]?\s*/i, "")
    .replace(/^[\-:;,.|\s]+/, "")
    .trim();

  return cleaned || undefined;
}

function parseEmailFromText(fullText: string): string | undefined {
  const strict = fullText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
  if (strict) return cleanExtractedValue(strict);

  const spaced = fullText.match(/[A-Z0-9._%+-]+\s*@\s*[A-Z0-9.-]+\s*\.\s*[A-Z]{2,}/i)?.[0];
  if (spaced) return cleanExtractedValue(spaced.replace(/\s+/g, ""));

  // OCR often drops the "@" from addresses at common providers.
  const missingAt = fullText.match(
    /([A-Z0-9._%+-]+)\s*(gmail|yahoo|outlook|hotmail|icloud|protonmail)\s*\.\s*(com|net|org|ph)/i,
  );
  if (!missingAt) return undefined;

  return cleanExtractedValue(`${missingAt[1]}@${missingAt[2]}.${missingAt[3]}`.replace(/\s+/g, ""));
}

function parsePhoneFromText(fullText: string): string | undefined {
  const candidates = Array.from(
    fullText.matchAll(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?)?\d{3,4}[\s-]?\d{3,4}(?:[\s-]?\d{2,4})?/g),
  )
    .map((match) => match[0].trim())
    .filter(Boolean)
    .map((candidate) => ({ candidate, digits: candidate.replace(/\D/g, "") }))
    .filter(({ digits }) => digits.length >= 10 && digits.length <= 15);

  if (candidates.length === 0) return undefined;

  // Prefer Philippine mobile numbers (09xx or +639xx) over other long digit runs.
  const preferred = candidates.find(({ digits }) => digits.startsWith("09") || digits.startsWith("639"));
  const selected = preferred || candidates.sort((a, b) => b.digits.length - a.digits.length)[0];
  return cleanExtractedValue(selected.candidate);
}

function looksLikeNameLine(line: string): boolean {
  if (!line) return false;
  if (line.length < 4 || line.length > 80) return false;
  if (/@/.test(line)) return false;
  if (/\d{2,}/.test(line)) return false;
  if (/\b(resume|curriculum vitae|profile|objective|summary|experience|education|skills)\b/i.test(line)) {
    return false;
  }

  const tokens = line
    .replace(/[^A-Za-z.'\-\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length < 2 || tokens.length > 5) return false;
  return tokens.every((token) => /^[A-Za-z][A-Za-z.'\-]*$/.test(token));
}

function inferNamePartsFromLines(lines: string[]): Record<string, string> {
  const candidate = lines.slice(0, 18).find((line) => looksLikeNameLine(line));
  if (!candidate) return {};

  const tokens = candidate
    .replace(/[^A-Za-z.'\-\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length < 2) return {};

  const parts: Record<string, string> = {};
  const firstName = cleanExtractedValue(tokens[0]);
  const lastName = cleanExtractedValue(tokens[tokens.length - 1]);
  const middle = tokens.length > 2 ? cleanExtractedValue(tokens.slice(1, -1).join(" ")) : undefined;

  if (firstName) parts.first_name = firstName;
  if (middle) parts.middle_initial = middle.charAt(0).toUpperCase();
  if (lastName) parts.last_name = lastName;
  return parts;
}

function inferCoreFieldsFromText(text: string): Record<string, string> {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => cleanExtractedValue(line))
    .filter((line): line is string => Boolean(line));

  const fullText = lines.join("\n");
  const inferred: Record<string, string> = { ...inferNamePartsFromLines(lines) };

  const email = parseEmailFromText(fullText);
  if (email) inferred.email = email;

  const phone = parsePhoneFromText(fullText);
  if (phone) inferred.phone = phone;

  return inferred;
}

function extractJsonObject(text: string): string | null {
  const cleaned = (text || "").trim();
  if (!cleaned) return null;

  if (cleaned.startsWith("```")) {
    const noFences = cleaned
      .replace(/```json\n?/gi, "")
      .replace(/```\n?/g, "")
      .trim();
    if (noFences.startsWith("{")) return noFences;
  }

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  return start >= 0 && end > start ? cleaned.slice(start, end + 1) : null;
}

function toRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function toValueString(value: unknown): string | undefined {
  if (typeof value === "string") return cleanExtractedValue(value);
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : undefined;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    const joined = value
      .map((entry) => (typeof entry === "string" ? entry : String(entry || "")))
      .map((entry) => entry.trim())
      .filter(Boolean)
      .join(", ");
    return cleanExtractedValue(joined);
  }
  return undefined;
}

function buildPrompt(text: string, sourceMatchers: SourceMatcher[]): string {
  const matcherGuide = sourceMatchers
    .map((matcher) => {
      const indicators = matcher.indicators.length > 0 ? ` | indicators: ${matcher.indicators.join("; ")}` : "";
      return `- ${normalizeFieldKey(matcher.sourceKey)}: ${matcher.labels.join(", ")}${indicators}`;
    })
    .join("\n");
  const coreGuide = PERSONAL_FIELD_KEYS.map((key) => `- ${key}: ${PERSONAL_FIELD_ALIASES[key].join(", ")}`).join("\n");

  return [
    "You map resume/OCR text to application form fields.",
    "Return only valid JSON with this exact shape:",
    '{"values": {"field_key": "value"}}',
    "Rules:",
    "- Use only keys listed below.",
    "- Omit keys you cannot confidently determine.",
    "- Infer first_name/middle_initial/last_name from full name when possible.",
    "- Always attempt canonical contact keys: email and phone.",
    "- Do not include explanations or markdown.",
    "Canonical core keys and aliases:",
    coreGuide,
    "Allowed keys and label hints:",
    matcherGuide,
    "Source text:",
    text.slice(0, MAX_PROMPT_TEXT_LENGTH),
  ].join("\n\n");
}

async function extractValuesWithGemini(text: string, sourceMatchers: SourceMatcher[]): Promise<Record<string, string>> {
  if (!isGeminiConfigured() || !text.trim() || sourceMatchers.length === 0) return {};

  const allowedKeys = Array.from(
    new Set([...sourceMatchers.map((matcher) => normalizeFieldKey(matcher.sourceKey)), ...PERSONAL_FIELD_KEYS]),
  );

  try {
    const response = await getGeminiClient().models.generateContent({
      model: GEMINI_MODEL,
      contents: buildPrompt(text, sourceMatchers),
    });

    const jsonText = extractJsonObject(response.text || "");
    if (!jsonText) return {};

    const parsed = toRecord(JSON.parse(jsonText));
    const valuesRecord = "values" in parsed ? toRecord(parsed.values) : parsed;

    const mapped: Record<string, string> = {};
    for (const [rawKey, rawValue] of Object.entries(valuesRecord)) {
      const key = toCanonicalFieldKey(rawKey);
      if (!key) continue;

      const matchedSource = allowedKeys.find((sourceKey) => keyMatchesSource(key, sourceKey));
      if (!matchedSource) continue;

      const value = toValueString(rawValue);
      if (value && !mapped[matchedSource]) mapped[matchedSource] = value;
    }

    return mapped;
  } catch (error) {
    console.error("Gemini structured extraction failed:", error);
    return {};
  }
}

function fillCoreValues(values: Record<string, string>, fullText: string): Record<string, string> {
  const next = { ...values };

  next.first_name ||= pickFirstMatch(next, "first_name", "firstname", "given_name");
  next.middle_initial ||= pickFirstMatch(next, "middle_initial", "middle_name", "middlename");
  next.last_name ||= pickFirstMatch(next, "last_name", "lastname", "surname", "family_name");
  next.email ||= pickFirstMatch(next, "email", "email_address") || parseEmailFromText(fullText) || "";
  next.phone ||=
    pickFirstMatch(next, "phone", "phone_number", "mobile", "contact_number", "mobile_number") ||
    parsePhoneFromText(fullText) ||
    "";

  return next;
}

// Gemini values win; the regex and name-line heuristics fill whatever Gemini left out.
export async function extractFieldValues(text: string, sourceMatchers: SourceMatcher[]): Promise<Record<string, string>> {
  const merged: Record<string, string> = {};

  for (const [key, value] of Object.entries(await extractValuesWithGemini(text, sourceMatchers))) {
    if (value) merged[toCanonicalFieldKey(key)] = value;
  }

  for (const [key, value] of Object.entries(inferCoreFieldsFromText(text))) {
    const canonical = toCanonicalFieldKey(key);
    if (value && !merged[canonical]) merged[canonical] = value;
  }

  return fillCoreValues(merged, text);
}
