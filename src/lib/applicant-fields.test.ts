import { normalizeFieldKey, toCanonicalFieldKey } from "@/lib/form-fields";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getBestMatchedValue,
  keyMatchesSource,
  normalizeRecordKeys,
  pickFirstMatch,
} from "@/lib/applicant-fields";

test("field keys are lowercased snake_case without punctuation", () => {
  assert.equal(normalizeFieldKey("  Mobile No. "), "mobile_no");
  assert.equal(normalizeFieldKey("First-Name"), "first_name");
  assert.equal(normalizeFieldKey("E-mail"), "e_mail");
  assert.equal(normalizeFieldKey("!!!"), "");
});

test("contact aliases collapse to email and phone", () => {
  assert.equal(toCanonicalFieldKey("Email Address"), "email");
  assert.equal(toCanonicalFieldKey("Contact Number"), "phone");
  assert.equal(toCanonicalFieldKey("mobile"), "phone");
  assert.equal(toCanonicalFieldKey("Course"), "course");
});

test("record keys are normalized and empty keys dropped", () => {
  assert.deepEqual(normalizeRecordKeys({ "First Name": "Ana", "!!": "x" }), { first_name: "Ana" });
  assert.deepEqual(normalizeRecordKeys(null), {});
});

test("keys match by containment, ignoring separators", () => {
  assert.equal(keyMatchesSource("phone_number", "phone"), true);
  assert.equal(keyMatchesSource("emailaddress", "email_address"), true);
  assert.equal(keyMatchesSource("course", "phone"), false);
  assert.equal(keyMatchesSource("", "phone"), false);
});

test("values are found by exact key first, then by a matching key", () => {
  const values = { mobile_number: "09171234567", email: "ana@example.com" };
  assert.equal(getBestMatchedValue(values, "email"), "ana@example.com");
  assert.equal(getBestMatchedValue(values, "mobile"), "09171234567");
  assert.equal(getBestMatchedValue(values, "surname"), undefined);
  assert.equal(pickFirstMatch(values, "phone", "mobile"), "09171234567");
  assert.equal(pickFirstMatch(values, "surname"), "");
});
