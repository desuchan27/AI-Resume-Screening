import { FetchedApplicationFormGroup,FetchedApplicationFormItem } from "@/components/job/job-form/job-form-types";
import type {
ApplicationFormGroup,
ApplicationFormItem,
} from "@/types/application-form";

export const normalizeFieldKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");

export type BasicPersonalFieldDefinition = {
  fieldKey: string;
  label: string;
  isMandatory: boolean;
};

export const LOCKED_NAME_FIELDS: BasicPersonalFieldDefinition[] = [
  { fieldKey: "first_name", label: "First Name", isMandatory: true },
  { fieldKey: "middle_initial", label: "Middle Initial", isMandatory: false },
  { fieldKey: "last_name", label: "Last Name", isMandatory: true },
];

export const TOGGLEABLE_CONTACT_FIELDS: BasicPersonalFieldDefinition[] = [
  { fieldKey: "email", label: "Email", isMandatory: true },
  { fieldKey: "phone", label: "Phone Number", isMandatory: true },
];

export const FIRST_GROUP_FIXED_FIELD_ORDER = [
  "first_name",
  "middle_initial",
  "last_name",
  "email",
  "phone",
] as const;

export const LOCKED_NAME_FIELD_KEY_SET = new Set(LOCKED_NAME_FIELDS.map((field) => field.fieldKey));

export const DEFAULT_AI_INDICATORS_BY_FIELD_KEY: Record<string, string[]> = {
  email: ["contains @ symbol", "contains valid email domain like gmail.com"],
  phone: ["starts with 09", "has exactly 11 digits"],
};

export const getDefaultAiIndicators = (fieldKey: string): string[] =>
  DEFAULT_AI_INDICATORS_BY_FIELD_KEY[fieldKey]
    ? [...DEFAULT_AI_INDICATORS_BY_FIELD_KEY[fieldKey]]
    : [];

export const CONTACT_FIELD_CANONICAL_MAP: Record<string, "email" | "phone"> = {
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

export const toCanonicalFieldKey = (value: string) => {
  const normalized = normalizeFieldKey(value);
  return CONTACT_FIELD_CANONICAL_MAP[normalized] || normalized;
};

export const createSystemFieldItem = (
  field: BasicPersonalFieldDefinition,
  requirementNameOptions: string[],
): ApplicationFormItem => {
  const fallbackRequirement = requirementNameOptions[0] || "";

  return {
    id: crypto.randomUUID(),
    label: field.label,
    fieldKey: field.fieldKey,
    type: "text",
    isEnabled: true,
    isMandatory: field.isMandatory,
    description: "",
    placeholder: "",
    aiIndicators: getDefaultAiIndicators(field.fieldKey),
    options: [],
    allowOther: false,
    autoFillEnabled: Boolean(fallbackRequirement),
    autoFillRequirementName: fallbackRequirement,
  };
};

export const ensureApplicationFormSchema = (
  schema: ApplicationFormGroup[],
  requirementNameOptions: string[],
): ApplicationFormGroup[] => {
  const source = Array.isArray(schema) ? schema : [];

  const next: ApplicationFormGroup[] = source.map((group, index) => ({
    ...group,
    id: group.id || crypto.randomUUID(),
    title: String(group.title || "").trim(),
    description: String(group.description || "").trim(),
    pageTitle: String(group.pageTitle || "").trim(),
    order: Number.isFinite(group.order) ? Number(group.order) : index,
    items: Array.isArray(group.items)
      ? group.items.map((item) => ({
          ...item,
          id: item.id || crypto.randomUUID(),
          label: String(item.label || "").trim(),
          fieldKey: toCanonicalFieldKey(String(item.fieldKey || item.label || "")),
          isEnabled: item.isEnabled === undefined ? true : Boolean(item.isEnabled),
          description: String(item.description || "").trim(),
          placeholder: String(item.placeholder || "").trim(),
          aiIndicators: Array.isArray(item.aiIndicators)
            ? item.aiIndicators.map((indicator) => String(indicator || "").trim()).filter(Boolean)
            : getDefaultAiIndicators(toCanonicalFieldKey(String(item.fieldKey || item.label || ""))),
          options: Array.isArray(item.options)
            ? item.options.map((option) => String(option || "").trim())
            : [],
          autoFillRequirementName: String(item.autoFillRequirementName || "").trim(),
        } as ApplicationFormItem))
      : [],
  }));

  if (next.length === 0) {
    next.push({
      id: crypto.randomUUID(),
      title: "Personal Details",
      description: "",
      pageTitle: "Personal Details",
      order: 0,
      items: [],
    });
  }

  const firstGroup = next[0];
  firstGroup.title = firstGroup.title || "Personal Details";
  firstGroup.pageTitle = firstGroup.pageTitle || "Personal Details";

  const systemFieldDefinitions = new Map(
    [...LOCKED_NAME_FIELDS, ...TOGGLEABLE_CONTACT_FIELDS].map((field) => [
      field.fieldKey,
      field,
    ]),
  );

  const dedupedFirstGroupItems: ApplicationFormItem[] = [];
  const seenSystemKeys = new Set<string>();

  for (const item of firstGroup.items || []) {
    const normalizedKey = toCanonicalFieldKey(item.fieldKey || item.label || "");
    const systemField = systemFieldDefinitions.get(normalizedKey);

    if (!systemField) {
      dedupedFirstGroupItems.push(item);
      continue;
    }

    if (seenSystemKeys.has(systemField.fieldKey)) {
      continue;
    }

    seenSystemKeys.add(systemField.fieldKey);
    dedupedFirstGroupItems.push({
      ...item,
      label: item.label || systemField.label,
      fieldKey: systemField.fieldKey,
      type: "text",
      isEnabled:
        systemField.fieldKey === "first_name" ||
        systemField.fieldKey === "middle_initial" ||
        systemField.fieldKey === "last_name"
          ? true
          : item.isEnabled === undefined
            ? true
            : Boolean(item.isEnabled),
      isMandatory: systemField.isMandatory,
    });
  }

  firstGroup.items = dedupedFirstGroupItems;

  const upsertField = (field: BasicPersonalFieldDefinition) => {
    const existingIndex = firstGroup.items.findIndex(
      (item) => normalizeFieldKey(item.fieldKey || item.label || "") === field.fieldKey,
    );

    if (existingIndex < 0) {
      firstGroup.items.push(createSystemFieldItem(field, requirementNameOptions));
      return;
    }

    const existing = firstGroup.items[existingIndex];
    const nextAutoFillEnabled =
      existing.autoFillEnabled === undefined
        ? Boolean(requirementNameOptions[0])
        : Boolean(existing.autoFillEnabled);

    firstGroup.items[existingIndex] = {
      ...existing,
      label: existing.label || field.label,
      fieldKey: field.fieldKey,
      type: "text",
      isEnabled:
        field.fieldKey === "first_name" ||
        field.fieldKey === "middle_initial" ||
        field.fieldKey === "last_name"
          ? true
          : existing.isEnabled === undefined
            ? true
            : Boolean(existing.isEnabled),
      isMandatory: field.isMandatory,
      aiIndicators:
        Array.isArray(existing.aiIndicators) && existing.aiIndicators.length > 0
          ? existing.aiIndicators
          : getDefaultAiIndicators(field.fieldKey),
      autoFillEnabled: nextAutoFillEnabled,
      autoFillRequirementName:
        nextAutoFillEnabled && !existing.autoFillRequirementName
          ? requirementNameOptions[0] || ""
          : String(existing.autoFillRequirementName || "").trim(),
    };
  };

  for (const field of LOCKED_NAME_FIELDS) {
    upsertField(field);
  }

  for (const field of TOGGLEABLE_CONTACT_FIELDS) {
    upsertField(field);
  }

  const fixedFieldOrder: Map<string, number> = new Map(
    FIRST_GROUP_FIXED_FIELD_ORDER.map((fieldKey, index) => [fieldKey, index]),
  );
  firstGroup.items = [...(firstGroup.items || [])].sort((a, b) => {
    const aKey = normalizeFieldKey(a.fieldKey || a.label || "");
    const bKey = normalizeFieldKey(b.fieldKey || b.label || "");
    const aOrder = fixedFieldOrder.get(aKey);
    const bOrder = fixedFieldOrder.get(bKey);

    if (aOrder === undefined && bOrder === undefined) return 0;
    if (aOrder === undefined) return 1;
    if (bOrder === undefined) return -1;
    return aOrder - bOrder;
  });

  return next.map((group, index) => ({
    ...group,
    order: index,
    items: group.items || [],
  }));
};

export const normalizeApplicationFormSchema = (
  value: unknown,
): ApplicationFormGroup[] => {
  if (!Array.isArray(value)) return [];

  return value
    .map((group, groupIndex) => {
      const parsed = group as FetchedApplicationFormGroup;
      const items = Array.isArray(parsed.items)
        ? parsed.items
            .map((item) => {
              const parsedItem = item as FetchedApplicationFormItem;
              const label = String(parsedItem.label || "").trim();
              const fieldKey = normalizeFieldKey(
                String(parsedItem.fieldKey || parsedItem.label || ""),
              );

              if (!label || !fieldKey) return null;

              const type =
                parsedItem.type === "textarea" ||
                parsedItem.type === "radio" ||
                parsedItem.type === "consent" ||
                parsedItem.type === "multiCheckbox"
                  ? parsedItem.type
                  : "text";

              const options = Array.isArray(parsedItem.options)
                ? parsedItem.options
                    .map((option) => String(option || "").trim())
                    .filter(Boolean)
                : [];

              return {
                id: String(parsedItem.id || crypto.randomUUID()),
                label,
                fieldKey: toCanonicalFieldKey(fieldKey),
                type,
                isEnabled:
                  parsedItem.isEnabled === undefined
                    ? true
                    : Boolean(parsedItem.isEnabled),
                isMandatory: Boolean(parsedItem.isMandatory),
                description: String(parsedItem.description || "").trim(),
                placeholder: String(parsedItem.placeholder || "").trim(),
                aiIndicators: Array.isArray(parsedItem.aiIndicators)
                  ? parsedItem.aiIndicators
                      .map((indicator) => String(indicator || "").trim())
                      .filter(Boolean)
                  : getDefaultAiIndicators(fieldKey),
                options,
                allowOther: Boolean(parsedItem.allowOther),
                autoFillEnabled:
                  parsedItem.autoFillEnabled === undefined
                    ? undefined
                    : Boolean(parsedItem.autoFillEnabled),
                autoFillRequirementName: String(
                  parsedItem.autoFillRequirementName || "",
                ).trim(),
              } as ApplicationFormItem;
            })
            .filter((item): item is ApplicationFormItem => Boolean(item))
        : [];

      if (items.length === 0) return null;

      return {
        id: String(parsed.id || crypto.randomUUID()),
        title: String(parsed.title || `Group ${groupIndex + 1}`).trim(),
        description: String(parsed.description || "").trim(),
        pageTitle: String(parsed.pageTitle || "").trim(),
        order: Number.isFinite(parsed.order) ? Number(parsed.order) : groupIndex,
        items,
      } as ApplicationFormGroup;
    })
    .filter((group): group is ApplicationFormGroup => Boolean(group));
};
