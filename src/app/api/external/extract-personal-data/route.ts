import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { applicationFormGroup, applicationFormItem, jobPosting } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import { extractTextFromURL, getGeminiClient, isGeminiConfigured } from "@/lib/gemini";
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
	indicators: string[];
};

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

const CORE_KEY_ALIASES: Record<string, string[]> = {
	first_name: ["first_name", "firstname", "first name", "given_name", "given name"],
	middle_initial: ["middle_initial", "middle_name", "middle name", "middlename", "m.i.", "m i", "mi"],
	last_name: ["last_name", "lastname", "last name", "surname", "family_name", "family name"],
	email: ["email", "e-mail", "email_address", "email address"],
	phone: ["phone", "phone_number", "phone number", "mobile", "mobile_number", "mobile number", "contact", "contact_number", "contact number"],
};

const DEFAULT_CORE_AI_INDICATORS: Record<string, string[]> = {
	email: ["contains @ symbol", "contains valid email domain like gmail.com"],
	phone: ["starts with 09", "has exactly 11 digits"],
};

const CONTACT_CANONICAL_MAP: Record<string, "email" | "phone"> = {
	email: "email",
	e_mail: "email",
	email_address: "email",
	phone: "phone",
	phone_number: "phone",
	mobile: "phone",
	mobile_number: "phone",
	contact: "phone",
	contact_number: "phone",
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

function compactLookupKey(value: string): string {
	return normalizeFieldKey(value).replace(/[^a-z0-9]/g, "");
}

function canonicalizeContactFieldKey(value: string): string {
	const normalized = normalizeFieldKey(value);
	return CONTACT_CANONICAL_MAP[normalized] || normalized;
}

function keyMatchesSource(candidate: string, source: string): boolean {
	const candidateKey = normalizeFieldKey(candidate);
	const sourceKey = normalizeFieldKey(source);

	if (!candidateKey || !sourceKey) return false;
	if (candidateKey === sourceKey) return true;
	if (candidateKey.includes(sourceKey) || sourceKey.includes(candidateKey)) return true;

	const compactCandidate = compactLookupKey(candidateKey);
	const compactSource = compactLookupKey(sourceKey);

	if (!compactCandidate || !compactSource) return false;
	return (
		compactCandidate === compactSource ||
		compactCandidate.includes(compactSource) ||
		compactSource.includes(compactCandidate)
	);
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

function detectDocumentKind(fileUrl: string): DocumentKind {
	const lowered = fileUrl.toLowerCase();
	if (/\.pdf($|\?)/.test(lowered)) return "pdf";
	if (/\.(png|jpe?g|webp|gif|bmp|tiff?)($|\?)/.test(lowered)) return "image";
	return "unknown";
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
	if (start >= 0 && end > start) {
		return cleaned.slice(start, end + 1);
	}

	return null;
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

function getBestMatchedValue(values: Record<string, string>, sourceKey: string): string | undefined {
	const direct = values[normalizeFieldKey(sourceKey)];
	if (direct) return direct;

	for (const [key, value] of Object.entries(values)) {
		if (!value) continue;
		if (keyMatchesSource(key, sourceKey)) return value;
	}

	return undefined;
}

function parseEmailFromText(fullText: string): string | undefined {
	const strict = fullText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
	if (strict) return cleanExtractedValue(strict);

	const spaced = fullText.match(/[A-Z0-9._%+-]+\s*@\s*[A-Z0-9.-]+\s*\.\s*[A-Z]{2,}/i)?.[0];
	if (spaced) {
		const normalized = spaced.replace(/\s+/g, "");
		return cleanExtractedValue(normalized);
	}

	const missingAt = fullText.match(
		/([A-Z0-9._%+-]+)\s*(gmail|yahoo|outlook|hotmail|icloud|protonmail)\s*\.\s*(com|net|org|ph)/i,
	);
	if (!missingAt) return undefined;

	const normalized = `${missingAt[1]}@${missingAt[2]}.${missingAt[3]}`.replace(/\s+/g, "");
	return cleanExtractedValue(normalized);
}

function parsePhoneFromText(fullText: string): string | undefined {
	const candidates = Array.from(
		fullText.matchAll(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?)?\d{3,4}[\s-]?\d{3,4}(?:[\s-]?\d{2,4})?/g),
	)
		.map((match) => match[0].trim())
		.filter(Boolean)
		.map((candidate) => ({
			candidate,
			digits: candidate.replace(/\D/g, ""),
		}))
		.filter(({ digits }) => digits.length >= 10 && digits.length <= 15);

	if (candidates.length === 0) return undefined;

	const preferred = candidates.find(({ digits }) =>
		digits.startsWith("09") || digits.startsWith("639"),
	);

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

function inferNamePartsFromLines(lines: string[]): {
	firstName?: string;
	middleInitial?: string;
	lastName?: string;
} {
	const candidate = lines.slice(0, 18).find((line) => looksLikeNameLine(line));
	if (!candidate) return {};

	const tokens = candidate
		.replace(/[^A-Za-z.'\-\s]/g, "")
		.split(/\s+/)
		.filter(Boolean);

	if (tokens.length < 2) return {};

	const firstName = cleanExtractedValue(tokens[0]);
	const lastName = cleanExtractedValue(tokens[tokens.length - 1]);
	const middleToken = tokens.length > 2 ? cleanExtractedValue(tokens.slice(1, -1).join(" ")) : undefined;
	const middleInitial = middleToken ? middleToken.charAt(0).toUpperCase() : undefined;

	return { firstName, middleInitial, lastName };
}

function inferCoreFieldsFromText(text: string): Record<string, string> {
	const inferred: Record<string, string> = {};
	const lines = text
		.replace(/\r/g, "")
		.split("\n")
		.map((line) => cleanExtractedValue(line))
		.filter((line): line is string => Boolean(line));

	const fullText = lines.join("\n");

	const email = parseEmailFromText(fullText);
	if (email) inferred.email = email;

	const phone = parsePhoneFromText(fullText);
	if (phone) inferred.phone = phone;

	const names = inferNamePartsFromLines(lines);
	if (names.firstName) inferred.first_name = names.firstName;
	if (names.middleInitial) inferred.middle_initial = names.middleInitial;
	if (names.lastName) inferred.last_name = names.lastName;

	return inferred;
}

async function extractValuesWithGemini(
	text: string,
	sourceMatchers: SourceMatcher[],
): Promise<Record<string, string>> {
	if (!isGeminiConfigured() || !text.trim() || sourceMatchers.length === 0) return {};

	const coreKeys = ["first_name", "middle_initial", "last_name", "email", "phone"];
	const allowedKeys = Array.from(
		new Set([
			...sourceMatchers.map((matcher) => normalizeFieldKey(matcher.sourceKey)),
			...coreKeys,
		]),
	);
	const matcherGuide = sourceMatchers
		.map((matcher) => {
			const indicators = matcher.indicators.length > 0
				? ` | indicators: ${matcher.indicators.join("; ")}`
				: "";
			return `- ${normalizeFieldKey(matcher.sourceKey)}: ${matcher.labels.join(", ")}${indicators}`;
		})
		.join("\n");
	const coreGuide = coreKeys
		.map((key) => `- ${key}: ${(CORE_KEY_ALIASES[key] || [key]).join(", ")}`)
		.join("\n");

	const prompt = [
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
		text.slice(0, 18000),
	].join("\n\n");

	try {
		const response = await getGeminiClient().models.generateContent({
			model: "gemini-2.5-flash",
			contents: prompt,
		});

		const jsonText = extractJsonObject(response.text || "");
		if (!jsonText) return {};

		const parsed = JSON.parse(jsonText) as unknown;
		const maybeValues = toRecord(parsed);
		const valuesRecord =
			"values" in maybeValues ? toRecord(maybeValues.values) : maybeValues;

		const mapped: Record<string, string> = {};
		for (const [rawKey, rawValue] of Object.entries(valuesRecord)) {
			const normalizedKey = canonicalizeContactFieldKey(rawKey);
			if (!normalizedKey) continue;

			const matchedSource = allowedKeys.find((sourceKey) =>
				keyMatchesSource(normalizedKey, sourceKey),
			);
			if (!matchedSource) continue;

			const normalizedValue = toValueString(rawValue);
			if (!normalizedValue) continue;

			if (!mapped[matchedSource]) {
				mapped[matchedSource] = normalizedValue;
			}
		}

		return mapped;
	} catch (error) {
		console.error("Gemini structured extraction failed:", error);
		return {};
	}
}

function ensureCanonicalCoreValues(values: Record<string, string>, fullText: string): Record<string, string> {
	const next = { ...values };

	const pick = (...aliases: string[]) => {
		for (const alias of aliases) {
			const resolved = getBestMatchedValue(next, alias);
			if (resolved) return resolved;
		}
		return "";
	};

	next.first_name = next.first_name || pick("first_name", "firstname", "given_name");
	next.middle_initial = next.middle_initial || pick("middle_initial", "middle_name", "middlename");
	next.last_name = next.last_name || pick("last_name", "lastname", "surname", "family_name");
	next.email = next.email || pick("email", "email_address");
	next.phone = next.phone || pick("phone", "phone_number", "mobile", "contact_number", "mobile_number");

	if (!next.email) {
		const parsedEmail = parseEmailFromText(fullText);
		if (parsedEmail) next.email = parsedEmail;
	}

	if (!next.phone) {
		const parsedPhone = parsePhoneFromText(fullText);
		if (parsedPhone) next.phone = parsedPhone;
	}

	return next;
}

function buildSourceMatchersFromSchema(schema: ApplicationFormGroup[]): SourceMatcher[] {
	const bySource = new Map<string, { labels: Set<string>; indicators: Set<string> }>();

	for (const group of schema) {
		for (const item of group.items || []) {
			if (item.isEnabled === false) continue;
			if (item.type === "consent" || item.autoFillEnabled === false) continue;

			const sourceKey = normalizeFieldKey(item.fieldKey || item.label || "");
			if (!sourceKey) continue;

			const existing = bySource.get(sourceKey) || {
				labels: new Set<string>(),
				indicators: new Set<string>(),
			};
			const label = String(item.label || "").trim();
			const fieldKey = String(item.fieldKey || "").trim();

			if (label) {
				existing.labels.add(label);
				existing.labels.add(label.replace(/_/g, " "));
			}

			if (fieldKey) {
				existing.labels.add(fieldKey);
				existing.labels.add(fieldKey.replace(/_/g, " "));
			}

			existing.labels.add(sourceKey.replace(/_/g, " "));

			if (Array.isArray(item.aiIndicators)) {
				for (const indicator of item.aiIndicators) {
					const cleanedIndicator = String(indicator || "").trim();
					if (cleanedIndicator) {
						existing.indicators.add(cleanedIndicator);
					}
				}
			}

			const aliases = CORE_KEY_ALIASES[sourceKey] || [];
			for (const alias of aliases) {
				existing.labels.add(alias);
			}

			const defaultIndicators = DEFAULT_CORE_AI_INDICATORS[sourceKey] || [];
			for (const indicator of defaultIndicators) {
				existing.indicators.add(indicator);
			}

			bySource.set(sourceKey, existing);
		}
	}

	return Array.from(bySource.entries()).map(([sourceKey, data]) => ({
		sourceKey,
		labels: Array.from(data.labels)
			.map((label) => label.trim())
			.filter(Boolean),
		indicators: Array.from(data.indicators)
			.map((indicator) => indicator.trim())
			.filter(Boolean),
	}));
}

function countPopulatedFields(values: Record<string, string>, sourceMatchers: SourceMatcher[]): number {
	let matched = 0;
	for (const matcher of sourceMatchers) {
		if (getBestMatchedValue(values, matcher.sourceKey)) {
			matched += 1;
		}
	}
	return matched;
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
		const parts = rawValue
			.split(/[,;/]/)
			.map((part) => part.trim())
			.filter(Boolean);

		const matched = Array.from(
			new Set(
				parts
					.map((part) => findBestOptionMatch(part, item.options || []))
					.filter((part): part is string => Boolean(part)),
			),
		);

		return matched.length > 0 ? matched : undefined;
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

function extractBasicDetails(values: Record<string, string>) {
	const pick = (...aliases: string[]) => {
		for (const alias of aliases) {
			const resolved = getBestMatchedValue(values, alias);
			if (resolved) return resolved;
		}
		return "";
	};

	return {
		firstName: pick("first_name", "firstname", "given_name"),
		middleInitial: pick("middle_initial", "middle_name", "middlename"),
		lastName: pick("last_name", "lastname", "surname", "family_name"),
		email: pick("email", "email_address"),
		phone: pick("phone", "mobile", "contact_number", "mobile_number"),
	};
}

function resolveItemPrefillValue(
	item: ApplicationFormItem,
	extractedDocuments: ExtractedDocument[],
): string | string[] | undefined {
	if (item.isEnabled === false) return undefined;
	if (item.type === "consent") return undefined;
	if (extractedDocuments.length === 0) return undefined;

	const sourceKey = canonicalizeContactFieldKey(item.fieldKey || item.label || "");
	if (!sourceKey) return undefined;

	const isCanonicalCoreField =
		sourceKey === "first_name" ||
		sourceKey === "middle_initial" ||
		sourceKey === "last_name" ||
		sourceKey === "email" ||
		sourceKey === "phone";

	if (item.autoFillEnabled === false && !isCanonicalCoreField) return undefined;

	const selectedRequirementKey = normalizeRequirementKey(item.autoFillRequirementName || "");
	const prioritizedDocuments = selectedRequirementKey
		? extractedDocuments.filter(
				(document) => document.requirementKey === selectedRequirementKey,
			)
		: extractedDocuments;

	const candidateDocuments = prioritizedDocuments.length > 0
		? prioritizedDocuments
		: extractedDocuments;

	for (const document of candidateDocuments) {
		const rawValue = getBestMatchedValue(document.parsed.values, sourceKey);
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
	targetedFieldKeys: string[];
} {
	const sorted = [...schema].sort((a, b) => (a.order || 0) - (b.order || 0));
	const targetGroups = mode === "all-groups" ? sorted : sorted.slice(0, 1);

	const values: Record<string, string | string[]> = {};
	const targetedFieldKeys = new Set<string>();
	const seenCanonicalContacts = new Set<string>();

	for (const group of targetGroups) {
		for (const item of group.items || []) {
			if (item.isEnabled === false) continue;

			const fieldKey = normalizeFieldKey(item.fieldKey || item.label || "");
			if (fieldKey) {
				targetedFieldKeys.add(fieldKey);
			}

			const value = resolveItemPrefillValue(item, extractedDocuments);
			if (value === undefined) continue;

			if (!fieldKey) continue;

			const canonicalContactKey = CONTACT_CANONICAL_MAP[fieldKey];
			if (canonicalContactKey) {
				if (seenCanonicalContacts.has(canonicalContactKey)) {
					continue;
				}
				seenCanonicalContacts.add(canonicalContactKey);
			}

			values[fieldKey] = value;
		}
	}

	return {
		prefillValues: values,
		targetedGroupIds: targetGroups.map((group) => group.id),
		targetedFieldKeys: Array.from(targetedFieldKeys),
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
					isEnabled: item.isEnabled,
					isMandatory: item.isMandatory,
					description: item.description || "",
					placeholder: item.placeholder || "",
					aiIndicators: Array.isArray(item.aiIndicators) ? item.aiIndicators : [],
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

		const [posting] = await db
			.select({ id: jobPosting.id })
			.from(jobPosting)
			.where(eq(jobPosting.id, normalizedJobId))
			.limit(1);

		if (!posting) {
			return NextResponse.json(
				{ error: "Job posting not found." },
				{ status: 404, headers: corsHeaders() },
			);
		}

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
					const text = (await extractTextFromURL(document.fileUrl)).trim();
					if (!text) return null;

					const parsedByGemini = await extractValuesWithGemini(text, sourceMatchers);
					const inferredCore = inferCoreFieldsFromText(text);

					const mergedValues: Record<string, string> = {};
					for (const [key, value] of Object.entries(parsedByGemini)) {
						if (!value) continue;
						mergedValues[canonicalizeContactFieldKey(key)] = value;
					}
					for (const [key, value] of Object.entries(inferredCore)) {
						const canonical = canonicalizeContactFieldKey(key);
						if (!mergedValues[canonical] && value) {
							mergedValues[canonical] = value;
						}
					}

					const canonicalValues = ensureCanonicalCoreValues(mergedValues, text);

					const matchedSourceCount = countPopulatedFields(canonicalValues, sourceMatchers);
					const confidence = sourceMatchers.length > 0
						? Number((matchedSourceCount / sourceMatchers.length).toFixed(2))
						: Object.keys(canonicalValues).length > 0
							? 0.5
							: 0;

					return {
						requirementName: document.requirementName,
						requirementKey: normalizeRequirementKey(document.requirementName),
						fileUrl: document.fileUrl,
						documentType: detectDocumentKind(document.fileUrl),
						textLength: text.length,
						usedGeminiFallback: true,
						parsed: {
							values: canonicalValues,
							confidence,
						},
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
		const basicDetails = extractBasicDetails(mergedExtractedData.values);

		const built = buildDynamicFormPrefill(
			schema,
			extractedDocuments,
			prefillMode === "all-groups" ? "all-groups" : "first-group",
		);

		const dynamicFormValues: Record<string, string | string[]> = {
			...built.prefillValues,
		};

		const targetedFieldKeySet = new Set(built.targetedFieldKeys);
		const coreFallbackValues: Record<string, string> = {
			first_name: basicDetails.firstName,
			middle_initial: basicDetails.middleInitial,
			last_name: basicDetails.lastName,
			email: basicDetails.email,
			phone: basicDetails.phone,
		};

		for (const [fieldKey, fallbackValue] of Object.entries(coreFallbackValues)) {
			if (!targetedFieldKeySet.has(fieldKey)) continue;
			if (!fallbackValue || !fallbackValue.trim()) continue;
			if (dynamicFormValues[fieldKey] !== undefined) continue;

			dynamicFormValues[fieldKey] = fallbackValue;
		}

		return NextResponse.json(
			{
				success: true,
				data: {
					...mergedExtractedData.values,
					basicDetails,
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
					targetedGroupIds: built.targetedGroupIds,
					extractedDocumentCount: extractedDocuments.length,
					note:
						prefillMode === "all-groups"
							? "Prefilled all groups using Gemini extraction."
							: "Prefilled first group only using Gemini extraction.",
				},
			},
			{ headers: corsHeaders() },
		);
	} catch (error) {
		console.error("Error in extract-personal-data API:", error);
		return NextResponse.json(
			{
				error: "Internal Server Error",
				details: error instanceof Error ? error.message : String(error),
			},
			{ status: 500, headers: corsHeaders() },
		);
	}
}
