// The one definition of form field keys. The portal keeps an identical copy (see shared-files.md in
// architecture-docs); change both together.

export function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

export const CONTACT_FIELD_CANONICAL_MAP: Record<string, "email" | "phone"> = {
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

// Contact aliases collapse to "email" and "phone", so a form can't end up with two email fields.
export function toCanonicalFieldKey(value: string): string {
  const normalized = normalizeFieldKey(value);
  return CONTACT_FIELD_CANONICAL_MAP[normalized] || normalized;
}
