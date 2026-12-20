import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PORTAL_HEADERS,
  signRequest,
  verifyRequest,
  type SignedRequest,
} from "@/lib/portal-signature";

const SECRET = "a".repeat(64);
const NOW = Date.UTC(2026, 11, 14, 12, 0, 0);

const request: SignedRequest = {
  method: "POST",
  path: "/api/public/v1/applications",
  body: JSON.stringify({ jobId: "job-1" }),
  applicantIp: "203.0.113.7",
  applicantSession: "session-1",
};

function signed(overrides: Partial<SignedRequest> = {}, signedAt = NOW) {
  const headers = signRequest(request, SECRET, signedAt);
  return {
    ...request,
    ...overrides,
    timestamp: headers[PORTAL_HEADERS.timestamp],
    signature: headers[PORTAL_HEADERS.signature],
  };
}

test("a signed request verifies", () => {
  assert.equal(verifyRequest(signed(), SECRET, NOW), true);
});

test("the applicant headers are only sent when present", () => {
  const headers = signRequest(
    { method: "GET", path: "/api/public/v1/jobs", body: "" },
    SECRET,
    NOW,
  );
  assert.deepEqual(
    Object.keys(headers).sort(),
    [PORTAL_HEADERS.signature, PORTAL_HEADERS.timestamp].sort(),
  );
});

test("any change to the signed parts fails", () => {
  assert.equal(
    verifyRequest(signed({ body: JSON.stringify({ jobId: "job-2" }) }), SECRET, NOW),
    false,
  );
  assert.equal(verifyRequest(signed({ path: "/api/public/v1/jobs" }), SECRET, NOW), false);
  assert.equal(verifyRequest(signed({ method: "DELETE" }), SECRET, NOW), false);
  assert.equal(verifyRequest(signed({ applicantIp: "198.51.100.1" }), SECRET, NOW), false);
  assert.equal(verifyRequest(signed({ applicantSession: "session-2" }), SECRET, NOW), false);
});

test("parts can't be shifted between the applicant headers", () => {
  const original = signRequest(
    { ...request, applicantIp: "1.2.3.4", applicantSession: "s" },
    SECRET,
    NOW,
  );
  const shifted = {
    ...request,
    applicantIp: "1.2.3",
    applicantSession: "4.s",
    timestamp: original[PORTAL_HEADERS.timestamp],
    signature: original[PORTAL_HEADERS.signature],
  };
  assert.equal(verifyRequest(shifted, SECRET, NOW), false);
});

test("a different secret fails", () => {
  assert.equal(verifyRequest(signed(), "b".repeat(64), NOW), false);
});

test("timestamps outside five minutes fail", () => {
  assert.equal(verifyRequest(signed({}, NOW - 300_000), SECRET, NOW), true);
  assert.equal(verifyRequest(signed({}, NOW - 301_000), SECRET, NOW), false);
  assert.equal(verifyRequest(signed({}, NOW - 600_000), SECRET, NOW), false);
  assert.equal(verifyRequest(signed({}, NOW + 301_000), SECRET, NOW), false);
});

test("missing or malformed headers fail", () => {
  const valid = signed();
  for (const timestamp of [null, "", "abc", "1.5", "-1"]) {
    assert.equal(verifyRequest({ ...valid, timestamp }, SECRET, NOW), false);
  }
  for (const signature of [
    null,
    "",
    "zz",
    valid.signature!.slice(1),
    valid.signature!.toUpperCase(),
  ]) {
    assert.equal(verifyRequest({ ...valid, signature }, SECRET, NOW), false);
  }
});
