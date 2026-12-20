import { test } from "node:test";
import assert from "node:assert/strict";
import {
  codeMatches,
  generateVerificationCode,
  hashVerificationCode,
  signApplicationToken,
  VERIFICATION_TOKEN_MINUTES,
  verifyApplicationToken,
} from "@/lib/application-token";

const SECRET = "s".repeat(64);
const NOW = Date.UTC(2026, 11, 14, 8, 0, 0);
const VERIFIED = { email: "ana@example.com", jobId: "job-1" };

test("codes are six digits", () => {
  for (let i = 0; i < 50; i++) assert.match(generateVerificationCode(), /^\d{6}$/);
});

test("a code matches only its own hash and secret", () => {
  const hash = hashVerificationCode("012345", SECRET);
  assert.equal(codeMatches("012345", hash, SECRET), true);
  assert.equal(codeMatches("012346", hash, SECRET), false);
  assert.equal(codeMatches("012345", hash, "t".repeat(64)), false);
  assert.equal(codeMatches("012345", "abcd", SECRET), false);
});

test("a token round-trips until it expires", () => {
  const token = signApplicationToken(VERIFIED, SECRET, NOW);
  assert.deepEqual(
    verifyApplicationToken(token, SECRET, NOW + (VERIFICATION_TOKEN_MINUTES * 60_000 - 1)),
    VERIFIED,
  );
  assert.equal(
    verifyApplicationToken(token, SECRET, NOW + VERIFICATION_TOKEN_MINUTES * 60_000 + 1),
    null,
  );
});

test("a tampered, foreign or malformed token is refused", () => {
  const token = signApplicationToken(VERIFIED, SECRET, NOW);
  const [, signature] = token.split(".");
  const forged = Buffer.from(
    JSON.stringify({ ...VERIFIED, email: "eve@example.com", exp: NOW + 60_000 }),
  ).toString("base64url");

  assert.equal(verifyApplicationToken(`${forged}.${signature}`, SECRET, NOW), null);
  assert.equal(verifyApplicationToken(token, "t".repeat(64), NOW), null);
  for (const bad of ["", "abc", "a.b.c", `${token}.x`])
    assert.equal(verifyApplicationToken(bad, SECRET, NOW), null);
});
