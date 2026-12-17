import type { ApplicationFormGroup } from "@/types/application-form";

export const clampPassingScore = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 75;

const normalizeFieldKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");

const CONTACT_FIELD_CANONICAL_MAP: Record<string, "email" | "phone"> = {
  email: "email",
  email_address: "email",
  e_mail: "email",
  phone: "phone",
  phone_number: "phone",
  mobile: "phone",
  mobile_number: "phone",
  contact: "phone",
  contact_number: "phone",
};

const SYSTEM_FIELD_LABELS: Record<string, string> = {
  first_name: "First Name",
  middle_initial: "Middle Initial",
  last_name: "Last Name",
  email: "Email",
  phone: "Phone Number",
};

const SYSTEM_FIELD_KEYS = new Set(Object.keys(SYSTEM_FIELD_LABELS));
const LOCKED_NAME_FIELD_KEYS = new Set(["first_name", "middle_initial", "last_name"]);
const FIRST_GROUP_FIXED_FIELD_ORDER = [
  "first_name",
  "middle_initial",
  "last_name",
  "email",
  "phone",
] as const;

export const toCanonicalFieldKey = (value: string) => {
  const normalized = normalizeFieldKey(value);
  return CONTACT_FIELD_CANONICAL_MAP[normalized] || normalized;
};

export const normalizeAndDedupeFirstGroupSystemFields = (
  schema: ApplicationFormGroup[],
): ApplicationFormGroup[] => {
  if (schema.length === 0) return schema;

  const firstGroup = schema[0];
  const seenSystemKeys = new Set<string>();
  const fixedOrderMap: Map<string, number> = new Map(
    FIRST_GROUP_FIXED_FIELD_ORDER.map((fieldKey, index) => [fieldKey, index]),
  );

  const normalizedItems: ApplicationFormGroup["items"] = [];

  for (const item of firstGroup.items || []) {
    const canonicalFieldKey = toCanonicalFieldKey(item.fieldKey || item.label || "");
    if (!canonicalFieldKey) continue;

    const normalizedItem: ApplicationFormGroup["items"][number] = {
      ...item,
      fieldKey: canonicalFieldKey,
      label: SYSTEM_FIELD_LABELS[canonicalFieldKey] || item.label,
      isEnabled: LOCKED_NAME_FIELD_KEYS.has(canonicalFieldKey)
        ? true
        : item.isEnabled === undefined
          ? true
          : Boolean(item.isEnabled),
    };

    if (SYSTEM_FIELD_KEYS.has(normalizedItem.fieldKey)) {
      if (seenSystemKeys.has(normalizedItem.fieldKey)) {
        continue;
      }
      seenSystemKeys.add(normalizedItem.fieldKey);
    }

    normalizedItems.push(normalizedItem);
  }

  normalizedItems.sort((a, b) => {
    const aOrder = fixedOrderMap.get(a.fieldKey);
    const bOrder = fixedOrderMap.get(b.fieldKey);
    if (aOrder === undefined && bOrder === undefined) return 0;
    if (aOrder === undefined) return 1;
    if (bOrder === undefined) return -1;
    return aOrder - bOrder;
  });

  return [
    {
      ...firstGroup,
      items: normalizedItems,
    },
    ...schema.slice(1),
  ];
};

export const normalizeApplicationFormSchemaForStorage = (
  value: ApplicationFormGroup[] | undefined,
): ApplicationFormGroup[] => {
  if (!Array.isArray(value)) return [];

  const normalized: ApplicationFormGroup[] = [];

  for (const [groupIndex, group] of value.entries()) {
    const title = String(group.title || "").trim();
    if (!title) continue;

    const items: ApplicationFormGroup["items"] = [];

    for (const item of group.items || []) {
      const label = String(item.label || "").trim();
      const fieldKey = toCanonicalFieldKey(String(item.fieldKey || item.label || ""));
      if (!label || !fieldKey) continue;

      const type: ApplicationFormGroup["items"][number]["type"] =
        item.type === "textarea" ||
        item.type === "radio" ||
        item.type === "consent" ||
        item.type === "multiCheckbox"
          ? item.type
          : "text";

      items.push({
        id: String(item.id || crypto.randomUUID()),
        label,
        fieldKey,
        type,
        isEnabled: LOCKED_NAME_FIELD_KEYS.has(fieldKey)
          ? true
          : item.isEnabled === undefined
            ? true
            : Boolean(item.isEnabled),
        isMandatory: Boolean(item.isMandatory),
        description: String(item.description || "").trim(),
        placeholder: String(item.placeholder || "").trim(),
        aiIndicators: Array.isArray(item.aiIndicators)
          ? item.aiIndicators.map((indicator) => String(indicator || "").trim()).filter(Boolean)
          : [],
        options: Array.isArray(item.options)
          ? item.options.map((option) => String(option || "").trim()).filter(Boolean)
          : [],
        allowOther: Boolean(item.allowOther),
        autoFillEnabled: Boolean(item.autoFillEnabled),
        autoFillRequirementName: String(item.autoFillRequirementName || "").trim(),
      });
    }

    if (items.length === 0) continue;

    normalized.push({
      id: String(group.id || crypto.randomUUID()),
      title,
      description: String(group.description || "").trim(),
      pageTitle: String(group.pageTitle || "").trim(),
      order: groupIndex,
      items,
    });
  }

  return normalizeAndDedupeFirstGroupSystemFields(normalized);
};
