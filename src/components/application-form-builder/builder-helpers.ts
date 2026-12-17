import { normalizeFieldKey, toCanonicalFieldKey } from "@/lib/form-fields";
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
export const PRIMARY_CONTACT_FIELD_CANONICAL_MAP = new Set(["email", "phone"]);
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

export function getItemFieldKey(item: ApplicationFormItem): string {
  return toCanonicalFieldKey(item.fieldKey || item.label || "");
}

export function getVisibleOptions(item: ApplicationFormItem): string[] {
  return item.options && item.options.length > 0 ? item.options : ["", ""];
}

export function reorderFirstGroupPrimaryFields(items: ApplicationFormItem[]): ApplicationFormItem[] {
  const fixedOrder: Map<string, number> = new Map(
    FIRST_GROUP_FIXED_FIELD_ORDER.map((fieldKey, index) => [fieldKey, index]),
  );

  return [...items].sort((a, b) => {
    const aKey = toCanonicalFieldKey(a.fieldKey || a.label || "");
    const bKey = toCanonicalFieldKey(b.fieldKey || b.label || "");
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
