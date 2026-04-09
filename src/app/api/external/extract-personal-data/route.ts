import { NextRequest, NextResponse } from "next/server";
import { PDFParse } from "pdf-parse";
import { db } from "@/db/drizzle";
import { jobPosting } from "@/db/schema";
import { eq } from "drizzle-orm";
import type {
  ApplicationFormAutoFillSource,
  ApplicationFormGroup,
  ApplicationFormItem,
} from "@/types/application-form";

type ParsedPersonalData = {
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
  confidence: number;
};

type PrefillMode = "first-group" | "all-groups";

const EDUCATIONAL_ATTAINMENT_OPTIONS = [
  "High School Graduate",
  "Vocational",
  "College Level",
  "College Graduate",
  "Completed Master's Degree",
  "Vocational/TVET",
];

type ExtractedSourceKey = Exclude<ApplicationFormAutoFillSource, "infer-from-label">;

const FIELD_ALIAS_RULES: Array<{ source: ExtractedSourceKey; aliases: string[] }> = [
  { source: "lastName", aliases: ["last_name", "last name", "surname"] },
  { source: "firstName", aliases: ["first_name", "first name", "given name"] },
  { source: "middleInitial", aliases: ["middle_initial", "middle initial"] },
  { source: "middleName", aliases: ["middle_name", "middle name"] },
  { source: "suffix", aliases: ["suffix"] },
  { source: "email", aliases: ["email", "email address"] },
  { source: "phone", aliases: ["phone", "contact number", "mobile number"] },
  { source: "address", aliases: ["address", "home address", "location"] },
  {
    source: "educationalAttainment",
    aliases: ["educational_attainment", "educational attainment", "highest educational attainment"],
  },
  { source: "courseDegree", aliases: ["course_degree", "course", "degree"] },
  { source: "schoolGraduated", aliases: ["school_graduated", "school graduated", "school"] },
];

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
  const parser = new PDFParse({ data: buffer });
  const parsed = await parser.getText();
  await parser.destroy();
  return (parsed.text || "").trim();
}

function parsePersonalDataFromText(text: string): ParsedPersonalData {
  const cleaned = text.replace(/\r/g, "");
  const lines = cleaned
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const fullText = lines.join("\n");

  const emailMatch = fullText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = fullText.match(/(\+?63\s?\d{3}\s?\d{3}\s?\d{4}|09\d{9}|\(?\d{3,4}\)?[-\s]?\d{3}[-\s]?\d{4})/);
  const addressMatch = fullText.match(/(?:address|location)\s*[:\-]\s*(.+)/i);
  const suffixMatch = fullText.match(/\b(jr\.?|sr\.?|ii|iii|iv)\b/i);

  const candidateNameLine = lines.find((line) => {
    if (line.length < 3 || line.length > 80) return false;
    if (/@|\d{4,}/.test(line)) return false;
    return /^[A-Za-z.,'\-\s]+$/.test(line);
  });

  let firstName: string | undefined;
  let middleName: string | undefined;
  let lastName: string | undefined;

  if (candidateNameLine) {
    const tokens = candidateNameLine
      .replace(/[^A-Za-z.,'\-\s]/g, "")
      .split(/\s+/)
      .filter(Boolean);

    if (tokens.length >= 2) {
      firstName = tokens[0];
      lastName = tokens[tokens.length - 1].replace(/,$/, "");
      if (tokens.length > 2) {
        middleName = tokens.slice(1, -1).join(" ");
      }
    }
  }

  const educationKeywords = [
    "high school graduate",
    "vocational",
    "college level",
    "college graduate",
    "master",
    "tvet",
  ];

  const educationLine = lines.find((line) =>
    educationKeywords.some((keyword) => line.toLowerCase().includes(keyword)),
  );

  const degreeLine = lines.find((line) =>
    /(bachelor|bs|ba|master|phd|degree|course|major)/i.test(line),
  );

  const schoolLine = lines.find((line) =>
    /(university|college|institute|school)/i.test(line),
  );

  const extracted = {
    firstName,
    middleName,
    middleInitial: middleName ? middleName.charAt(0).toUpperCase() : undefined,
    lastName,
    suffix: suffixMatch?.[0],
    email: emailMatch?.[0],
    phone: phoneMatch?.[0],
    address: addressMatch?.[1]?.trim(),
    educationalAttainment:
      findBestOptionMatch(educationLine || "", EDUCATIONAL_ATTAINMENT_OPTIONS) ||
      educationLine,
    courseDegree: degreeLine,
    schoolGraduated: schoolLine,
  };

  const populatedCount = Object.values(extracted).filter(Boolean).length;
  const confidence = Number((populatedCount / 9).toFixed(2));

  return {
    ...extracted,
    confidence,
  };
}

function resolveItemPrefillValue(
  item: ApplicationFormItem,
  extracted: ParsedPersonalData,
): string | string[] | undefined {
  if (item.type === "consent") return undefined;

  if (item.autoFillEnabled === false) return undefined;

  const key = normalizeFieldKey(item.fieldKey || item.label || "");
  const label = normalizeText(item.label || "");

  const detectedSource = FIELD_ALIAS_RULES.find(({ aliases }) =>
    aliases.some((alias) => key.includes(alias) || label.includes(alias)),
  )?.source;

  const selectedSource: ExtractedSourceKey | undefined =
    item.autoFillSource && item.autoFillSource !== "infer-from-label"
      ? (item.autoFillSource as ExtractedSourceKey)
      : detectedSource;

  const sourceValueMap: Record<ExtractedSourceKey, string | undefined> = {
    firstName: extracted.firstName,
    middleName: extracted.middleName,
    middleInitial: extracted.middleInitial,
    lastName: extracted.lastName,
    suffix: extracted.suffix,
    email: extracted.email,
    phone: extracted.phone,
    address: extracted.address,
    educationalAttainment: extracted.educationalAttainment,
    courseDegree: extracted.courseDegree,
    schoolGraduated: extracted.schoolGraduated,
  };

  const rawValue = selectedSource ? sourceValueMap[selectedSource] : undefined;

  if (!rawValue) return undefined;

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

function buildDynamicFormPrefill(
  schema: ApplicationFormGroup[],
  extracted: ParsedPersonalData,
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
      const value = resolveItemPrefillValue(item, extracted);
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

// CORS Helper (Standardized)
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*", // Allow all origins for now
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
    const { fileUrl, jobId, prefillMode = "first-group" } = body as {
      fileUrl?: string;
      jobId?: string;
      prefillMode?: PrefillMode;
    };

    // Validation
    if (!fileUrl) {
      return NextResponse.json(
        { error: "Missing required field: fileUrl" },
        { status: 400, headers: corsHeaders() }
      );
    }

    try {
      const text = await extractTextFromPdfUrl(fileUrl);

      if (!text) {
        return NextResponse.json(
          { error: "No text could be extracted from the PDF." },
          { status: 422, headers: corsHeaders() },
        );
      }

      const extractedData = parsePersonalDataFromText(text);

      let dynamicFormValues: Record<string, string | string[]> = {};
      let targetedGroupIds: string[] = [];

      if (jobId) {
        const [job] = await db
          .select({ applicationFormSchema: jobPosting.applicationFormSchema })
          .from(jobPosting)
          .where(eq(jobPosting.id, jobId))
          .limit(1);

        const schema = Array.isArray(job?.applicationFormSchema)
          ? (job.applicationFormSchema as ApplicationFormGroup[])
          : [];

        const built = buildDynamicFormPrefill(
          schema,
          extractedData,
          prefillMode === "all-groups" ? "all-groups" : "first-group",
        );

        dynamicFormValues = built.prefillValues;
        targetedGroupIds = built.targetedGroupIds;
      }

      return NextResponse.json(
        {
          success: true,
          data: extractedData,
          extractedTextLength: text.length,
          dynamicFormValues,
          prefillMeta: {
            mode: prefillMode === "all-groups" ? "all-groups" : "first-group",
            targetedGroupIds,
            note:
              prefillMode === "all-groups"
                ? "Prefilled all groups."
                : "Prefilled first group only (recommended for personal details page).",
          },
        },
        { headers: corsHeaders() },
      );
    } catch (extractError) {
      console.error("Text extraction failed:", extractError);
      return NextResponse.json(
        { error: "Failed to extract text from PDF.", details: String(extractError) },
        { status: 500, headers: corsHeaders() },
      );
    }

  } catch (error) {
    console.error("Error in extract-personal-data API:", error);
    return NextResponse.json(
      { error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) },
      { status: 500, headers: corsHeaders() }
    );
  }
}
