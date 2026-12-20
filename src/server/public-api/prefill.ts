import {
  CONTACT_FIELD_CANONICAL_MAP,
  normalizeFieldKey,
  toCanonicalFieldKey,
} from "@/lib/form-fields";
import "server-only";
import {
  PERSONAL_FIELD_ALIASES,
  getBestMatchedValue,
  isPersonalFieldKey,
  pickFirstMatch,
} from "@/lib/applicant-fields";
import { StorageError } from "@/lib/uploaded-files";
import {
  extractFieldValues,
  extractText,
  type SourceMatcher,
} from "@/server/services/document-extraction";
import { downloadUploadedFile } from "@/server/services/storage";
import type { ApplicationFormGroup, ApplicationFormItem } from "@/types/application-form";
import type { PrefillInput, PrefillResult } from "@/server/public-api/contract";
import { enforceLimit } from "@/server/services/rate-limit";
import type { ApplicantContext } from "@/server/public-api/auth";
import { PublicApiError } from "@/server/public-api/errors";
import { requireOwnedUploads } from "@/server/public-api/uploads";
import { loadDocumentRequirements, loadFormSchema, requireOpenJob } from "@/server/public-api/jobs";

type PrefillValue = string | string[];

type ExtractedDocument = {
  requirementKey: string;
  values: Record<string, string>;
};

const DEFAULT_PERSONAL_INDICATORS: Record<string, string[]> = {
  email: ["contains @ symbol", "contains valid email domain like gmail.com"],
  phone: ["starts with 09", "has exactly 11 digits"],
};

function buildSourceMatchers(schema: ApplicationFormGroup[]): SourceMatcher[] {
  const bySource = new Map<string, { labels: Set<string>; indicators: Set<string> }>();

  for (const item of schema.flatMap((group) => group.items)) {
    if (item.isEnabled === false || item.type === "consent" || item.autoFillEnabled === false)
      continue;

    const sourceKey = normalizeFieldKey(item.fieldKey || item.label || "");
    if (!sourceKey) continue;

    const entry = bySource.get(sourceKey) ?? {
      labels: new Set<string>(),
      indicators: new Set<string>(),
    };
    for (const name of [item.label, item.fieldKey].map((value) => String(value || "").trim())) {
      if (!name) continue;
      entry.labels.add(name);
      entry.labels.add(name.replace(/_/g, " "));
    }
    entry.labels.add(sourceKey.replace(/_/g, " "));

    const aliases = isPersonalFieldKey(sourceKey) ? PERSONAL_FIELD_ALIASES[sourceKey] : [];
    for (const alias of aliases) entry.labels.add(alias);

    for (const indicator of [
      ...(item.aiIndicators ?? []),
      ...(DEFAULT_PERSONAL_INDICATORS[sourceKey] ?? []),
    ]) {
      const cleaned = String(indicator || "").trim();
      if (cleaned) entry.indicators.add(cleaned);
    }

    bySource.set(sourceKey, entry);
  }

  return Array.from(bySource, ([sourceKey, entry]) => ({
    sourceKey,
    labels: Array.from(entry.labels).filter(Boolean),
    indicators: Array.from(entry.indicators).filter(Boolean),
  }));
}

function findBestOptionMatch(value: string, options: string[] = []): string | undefined {
  const normalizedValue = value.trim().toLowerCase();
  if (!normalizedValue) return undefined;

  return options.find((option) => {
    const normalizedOption = option.trim().toLowerCase();
    return (
      normalizedValue === normalizedOption ||
      normalizedValue.includes(normalizedOption) ||
      normalizedOption.includes(normalizedValue)
    );
  });
}

function formatForItem(item: ApplicationFormItem, rawValue: string): PrefillValue | undefined {
  if (item.type === "text" || item.type === "textarea") return rawValue;
  if (item.type === "radio") return findBestOptionMatch(rawValue, item.options);
  if (item.type !== "multiCheckbox") return undefined;

  const matched = new Set(
    rawValue
      .split(/[,;/]/)
      .map((part) => findBestOptionMatch(part, item.options))
      .filter((part): part is string => Boolean(part)),
  );
  return matched.size > 0 ? Array.from(matched) : undefined;
}

function resolveItemValue(
  item: ApplicationFormItem,
  documents: ExtractedDocument[],
): PrefillValue | undefined {
  if (item.isEnabled === false || item.type === "consent" || documents.length === 0)
    return undefined;

  const sourceKey = toCanonicalFieldKey(item.fieldKey || item.label || "");
  if (!sourceKey) return undefined;
  if (item.autoFillEnabled === false && !isPersonalFieldKey(sourceKey)) return undefined;

  // An item tied to one requirement ("autofill from the resume") reads that document first.
  const preferredKey = normalizeFieldKey(item.autoFillRequirementName || "");
  const preferred = preferredKey
    ? documents.filter((document) => document.requirementKey === preferredKey)
    : [];
  const candidates = preferred.length > 0 ? preferred : documents;

  for (const document of candidates) {
    const rawValue = getBestMatchedValue(document.values, sourceKey);
    const formatted = rawValue ? formatForItem(item, rawValue) : undefined;
    if (formatted !== undefined) return formatted;
  }
  return undefined;
}

function buildFormValues(
  schema: ApplicationFormGroup[],
  documents: ExtractedDocument[],
  mode: PrefillInput["mode"],
): Record<string, PrefillValue> {
  const sorted = [...schema].sort((a, b) => (a.order || 0) - (b.order || 0));
  const targetGroups = mode === "all-groups" ? sorted : sorted.slice(0, 1);

  const values: Record<string, PrefillValue> = {};
  const targetedFieldKeys = new Set<string>();
  const filledContacts = new Set<string>();

  for (const item of targetGroups.flatMap((group) => group.items)) {
    if (item.isEnabled === false) continue;

    const fieldKey = normalizeFieldKey(item.fieldKey || item.label || "");
    if (!fieldKey) continue;
    targetedFieldKeys.add(fieldKey);

    const value = resolveItemValue(item, documents);
    if (value === undefined) continue;

    // A form can ask for "email" and "email_address"; only the first one is prefilled.
    const contact = CONTACT_FIELD_CANONICAL_MAP[fieldKey];
    if (contact) {
      if (filledContacts.has(contact)) continue;
      filledContacts.add(contact);
    }

    values[fieldKey] = value;
  }

  // Earlier documents win, matching the order the applicant uploaded them in.
  const merged = documents.reduceRight<Record<string, string>>(
    (acc, document) => ({ ...acc, ...document.values }),
    {},
  );
  const personalFallbacks: Record<string, string> = {
    first_name: pickFirstMatch(merged, "first_name", "firstname", "given_name"),
    middle_initial: pickFirstMatch(merged, "middle_initial", "middle_name", "middlename"),
    last_name: pickFirstMatch(merged, "last_name", "lastname", "surname", "family_name"),
    email: pickFirstMatch(merged, "email", "email_address"),
    phone: pickFirstMatch(merged, "phone", "mobile", "contact_number", "mobile_number"),
  };

  for (const [fieldKey, fallback] of Object.entries(personalFallbacks)) {
    if (!targetedFieldKeys.has(fieldKey) || !fallback.trim() || values[fieldKey] !== undefined)
      continue;
    values[fieldKey] = fallback;
  }

  return values;
}

type NamedDocument = { requirementName: string; fileKey: string; path: string };

async function readDocument(document: NamedDocument): Promise<string> {
  try {
    return (await extractText(await downloadUploadedFile(document.fileKey))).trim();
  } catch (error) {
    if (!(error instanceof StorageError) || error.code === "NOT_CONFIGURED") throw error;
    throw new PublicApiError("VALIDATION_FAILED", [
      { path: document.path, message: "This file could not be read." },
    ]);
  }
}

async function prefillNamedDocuments(
  jobId: string,
  mode: PrefillInput["mode"],
  namedDocuments: NamedDocument[],
): Promise<PrefillResult> {
  const schema = await loadFormSchema(jobId);
  const sourceMatchers = buildSourceMatchers(schema);
  if (sourceMatchers.length === 0) return { values: {} };

  const extracted = await Promise.all(
    namedDocuments.map(async (document): Promise<ExtractedDocument | null> => {
      const text = await readDocument(document);
      if (!text) return null;
      return {
        requirementKey: normalizeFieldKey(document.requirementName),
        values: await extractFieldValues(text, sourceMatchers),
      };
    }),
  );
  const documents = extracted.filter(
    (document): document is ExtractedDocument => document !== null,
  );

  return { values: buildFormValues(schema, documents, mode) };
}

// Prefill runs Gemini on every call, so it is limited per applicant IP before anything else.
export async function prefillApplication(
  input: PrefillInput,
  applicant: ApplicantContext,
): Promise<PrefillResult> {
  await enforceLimit("prefill-ip", applicant.ip ?? "unknown");
  const job = await requireOpenJob(input.jobId);
  await requireOwnedUploads(
    input.documents.map((document, index) => ({
      key: document.fileKey,
      path: `documents.${index}.fileKey`,
    })),
    applicant,
  );
  const requirementNames = new Map(
    (await loadDocumentRequirements(job.id)).map((requirement) => [
      requirement.id,
      requirement.name,
    ]),
  );

  const namedDocuments = input.documents.map((document, index) => {
    const requirementName = requirementNames.get(document.requirementId);
    if (!requirementName) {
      throw new PublicApiError("VALIDATION_FAILED", [
        { path: `documents.${index}.requirementId`, message: "Not a requirement of this job." },
      ]);
    }
    return { requirementName, fileKey: document.fileKey, path: `documents.${index}.fileKey` };
  });

  return prefillNamedDocuments(job.id, input.mode, namedDocuments);
}
