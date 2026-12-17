import { test } from "node:test";
import assert from "node:assert/strict";
import type { PublicFormGroup, PublicFormItem } from "@/server/public-api/contract";
import { buildResponsesSchema } from "@/server/public-api/form-validation";

function item(fieldKey: string, overrides: Partial<PublicFormItem> = {}): PublicFormItem {
  return {
    id: fieldKey,
    label: fieldKey,
    fieldKey,
    type: "text",
    isMandatory: true,
    description: "",
    placeholder: "",
    options: [],
    allowOther: false,
    autoFillEnabled: false,
    autoFillRequirementName: "",
    ...overrides,
  };
}

const form: PublicFormGroup[] = [
  {
    id: "g1",
    title: "Personal",
    description: "",
    pageTitle: "",
    order: 0,
    items: [
      item("first_name"),
      item("middle_initial", { isMandatory: false }),
      item("email"),
      item("phone"),
      item("work_setup", { type: "radio", options: ["On-site", "Hybrid", "Remote"] }),
      item("skills", { type: "multiCheckbox", options: ["React", "SQL"], isMandatory: false }),
      item("source", {
        type: "radio",
        options: ["Facebook"],
        allowOther: true,
        isMandatory: false,
      }),
      item("privacy", { type: "consent" }),
      item("motivation", { type: "textarea", isMandatory: false }),
    ],
  },
];

const valid = {
  first_name: "Ana",
  email: "ana@example.com",
  phone: "0917 123-4567",
  work_setup: "Remote",
  privacy: true,
};

const schema = buildResponsesSchema(form);

function errorPaths(input: unknown): string[] {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
}

test("a complete answer set passes and normalises the phone", () => {
  const parsed = schema.parse({
    ...valid,
    middle_initial: "",
    skills: ["SQL"],
    source: "A friend",
  });
  assert.equal(parsed.phone, "09171234567");
  assert.equal(parsed.middle_initial, undefined);
});

test("mandatory items are required", () => {
  assert.deepEqual(errorPaths({ ...valid, first_name: "  " }), ["first_name"]);
  assert.deepEqual(errorPaths({ ...valid, privacy: false }), ["privacy"]);
});

test("answers must fit the item type and options", () => {
  assert.deepEqual(errorPaths({ ...valid, email: "not-an-email" }), ["email"]);
  assert.deepEqual(errorPaths({ ...valid, phone: "12345" }), ["phone"]);
  assert.deepEqual(errorPaths({ ...valid, work_setup: "Mars" }), ["work_setup"]);
  assert.deepEqual(errorPaths({ ...valid, skills: ["React", "Cobol"] }), ["skills.1"]);
  assert.deepEqual(errorPaths({ ...valid, motivation: "x".repeat(5_001) }), ["motivation"]);
});

test("keys the form doesn't have are rejected", () => {
  assert.deepEqual(errorPaths({ ...valid, is_admin: true }), [""]);
});
