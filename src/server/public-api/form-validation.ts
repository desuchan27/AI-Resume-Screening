import { z } from "zod";
import type { PublicFormGroup, PublicFormItem } from "@/server/public-api/contract";

const TEXT_MAX = 200;
const TEXTAREA_MAX = 5_000;

// Philippine mobile numbers: 09XXXXXXXXX, 639XXXXXXXXX or +639XXXXXXXXX; spaces and dashes are ignored.
const PH_MOBILE = /^(?:09|\+?639)\d{9}$/;

function blankToUndefined(value: unknown): unknown {
  if (typeof value === "string" && value.trim() === "") return undefined;
  if (Array.isArray(value) && value.length === 0) return undefined;
  return value;
}

function textRule(item: PublicFormItem, max: number): z.ZodType {
  if (item.fieldKey === "email") return z.email("Enter a valid email address.").max(254);
  if (item.fieldKey === "phone") {
    return z
      .string()
      .transform((value) => value.replace(/[\s-]/g, ""))
      .refine((value) => PH_MOBILE.test(value), "Enter a mobile number like 09171234567.");
  }
  return z.string().trim().min(1).max(max);
}

function choiceRule(item: PublicFormItem): z.ZodType<string> {
  const options = item.options.filter(Boolean);
  if (item.allowOther || options.length === 0) return z.string().trim().min(1).max(TEXT_MAX);
  return z.enum(options as [string, ...string[]]);
}

function ruleFor(item: PublicFormItem): z.ZodType {
  switch (item.type) {
    case "text":
      return textRule(item, TEXT_MAX);
    case "textarea":
      return textRule(item, TEXTAREA_MAX);
    case "radio":
      return choiceRule(item);
    case "multiCheckbox":
      return z
        .array(choiceRule(item))
        .min(1)
        .max(Math.max(item.options.length, 1) + (item.allowOther ? 5 : 0));
    case "consent":
      return item.isMandatory ? z.literal(true, "This consent is required.") : z.boolean();
  }
}

// Built per request from the job's enabled form items: mandatory items are required, answers must fit
// the item's type and options, and keys the form doesn't have are rejected rather than dropped.
export function buildResponsesSchema(formSchema: PublicFormGroup[]) {
  const shape: Record<string, z.ZodType> = {};
  for (const item of formSchema.flatMap((group) => group.items)) {
    if (!item.fieldKey || item.fieldKey in shape) continue;
    const rule = ruleFor(item);
    shape[item.fieldKey] = z.preprocess(
      blankToUndefined,
      item.isMandatory ? rule : rule.optional(),
    );
  }
  return z.strictObject(shape);
}
