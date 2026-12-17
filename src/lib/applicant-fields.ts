export const PERSONAL_FIELD_KEYS = ["first_name", "middle_initial", "last_name", "email", "phone"] as const;

export type PersonalFieldKey = (typeof PERSONAL_FIELD_KEYS)[number];

export const PERSONAL_FIELD_ALIASES: Record<PersonalFieldKey, string[]> = {
  first_name: ["first_name", "firstname", "first name", "given_name", "given name"],
  middle_initial: ["middle_initial", "middle_name", "middle name", "middlename", "m.i.", "m i", "mi"],
  last_name: ["last_name", "lastname", "last name", "surname", "family_name", "family name"],
  email: ["email", "e-mail", "email_address", "email address"],
  phone: [
    "phone",
    "phone_number",
    "phone number",
    "mobile",
    "mobile_number",
    "mobile number",
    "contact",
    "contact_number",
    "contact number",
  ],
};

export const CONTACT_FIELD_KEYS: Record<string, "email" | "phone"> = {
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

export function isPersonalFieldKey(value: string): value is PersonalFieldKey {
  return (PERSONAL_FIELD_KEYS as readonly string[]).includes(value);
}

export function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

export function toCanonicalFieldKey(value: string): string {
  const normalized = normalizeFieldKey(value);
  return CONTACT_FIELD_KEYS[normalized] || normalized;
}

export function normalizeRecordKeys(record: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record ?? {})) {
    const normalizedKey = normalizeFieldKey(key);
    if (normalizedKey) normalized[normalizedKey] = value;
  }
  return normalized;
}

function compactLookupKey(value: string): string {
  return normalizeFieldKey(value).replace(/[^a-z0-9]/g, "");
}

// Admins name form fields freely ("Mobile No.", "contact_number"), so matching is by containment,
// not equality.
export function keyMatchesSource(candidate: string, source: string): boolean {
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

export function getBestMatchedValue(values: Record<string, string>, sourceKey: string): string | undefined {
  const direct = values[normalizeFieldKey(sourceKey)];
  if (direct) return direct;

  for (const [key, value] of Object.entries(values)) {
    if (value && keyMatchesSource(key, sourceKey)) return value;
  }

  return undefined;
}

export function pickFirstMatch(values: Record<string, string>, ...aliases: string[]): string {
  for (const alias of aliases) {
    const resolved = getBestMatchedValue(values, alias);
    if (resolved) return resolved;
  }
  return "";
}
