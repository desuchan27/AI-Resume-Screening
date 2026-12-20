import type {
ApplicationFormFieldType,
ApplicationFormGroup,
ApplicationFormItem,
} from "@/types/application-form";

export type ApplicationFormBuilderProps = {
  groups: ApplicationFormGroup[];
  onChange: (groups: ApplicationFormGroup[]) => void;
  requirementOptions?: string[];
};

export const LOCKED_NAME_FIELD_KEYS = new Set(["first_name", "middle_initial", "last_name"]);
export const PRIMARY_CONTACT_FIELD_KEYS = new Set(["email", "phone"]);
export const PROTECTED_PRIMARY_FIELD_KEYS = new Set([
  "first_name",
  "middle_initial",
  "last_name",
  "email",
  "phone",
]);
export const FIRST_GROUP_FIXED_FIELD_ORDER = [
  "first_name",
  "middle_initial",
  "last_name",
  "email",
  "phone",
] as const;

export const PRIMARY_CONTACT_ALIAS_MAP: Record<string, "email" | "phone"> = {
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

export const FIELD_TYPE_OPTIONS: { value: ApplicationFormFieldType; label: string }[] = [
  { value: "text", label: "Short Answer" },
  { value: "textarea", label: "Long Answer" },
  { value: "radio", label: "Single Choice" },
  { value: "consent", label: "Consent Checkbox" },
  { value: "multiCheckbox", label: "Multiple Choice" },
];

export function createEmptyItem(): ApplicationFormItem {
  return {
    id: crypto.randomUUID(),
    label: "",
    fieldKey: "",
    type: "text",
    isEnabled: true,
    isMandatory: true,
    description: "",
    placeholder: "",
    aiIndicators: [],
    options: [],
    allowOther: false,
    autoFillEnabled: false,
    autoFillRequirementName: "",
  };
}

export function createEmptyGroup(order: number): ApplicationFormGroup {
  return {
    id: crypto.randomUUID(),
    title: "",
    description: "",
    pageTitle: "",
    order,
    items: [createEmptyItem()],
  };
}

export function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

export function canonicalizePrimaryContactFieldKey(value: string): string {
  const normalized = normalizeFieldKey(value);
  return PRIMARY_CONTACT_ALIAS_MAP[normalized] || normalized;
}

export function getItemFieldKey(item: ApplicationFormItem): string {
  return canonicalizePrimaryContactFieldKey(item.fieldKey || item.label || "");
}

export function getVisibleOptions(item: ApplicationFormItem): string[] {
  return item.options && item.options.length > 0 ? item.options : ["", ""];
}

export function reorderFirstGroupPrimaryFields(items: ApplicationFormItem[]): ApplicationFormItem[] {
  const fixedOrder: Map<string, number> = new Map(
    FIRST_GROUP_FIXED_FIELD_ORDER.map((fieldKey, index) => [fieldKey, index]),
  );

  return [...items].sort((a, b) => {
    const aKey = canonicalizePrimaryContactFieldKey(a.fieldKey || a.label || "");
    const bKey = canonicalizePrimaryContactFieldKey(b.fieldKey || b.label || "");
    const aOrder = fixedOrder.get(aKey);
    const bOrder = fixedOrder.get(bKey);

    if (aOrder === undefined && bOrder === undefined) return 0;
    if (aOrder === undefined) return 1;
    if (bOrder === undefined) return -1;
    return aOrder - bOrder;
  });
}

export function parseOptionIndex(optionId: string | number): number {
  const marker = "-option-";
  const value = String(optionId);
  const markerIndex = value.lastIndexOf(marker);
  if (markerIndex < 0) return -1;

  const parsed = Number(value.slice(markerIndex + marker.length));
  return Number.isFinite(parsed) ? parsed : -1;
}
