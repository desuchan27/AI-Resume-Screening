import { test } from "node:test";
import assert from "node:assert/strict";
import { parseServerEnv } from "@/env";

const VALID = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5433/screening",
  BETTER_AUTH_SECRET: "b".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3001",
  PORTAL_API_SECRET: "p".repeat(64),
  APPLICATION_TOKEN_SECRET: "a".repeat(64),
};

test("a complete environment parses, with optional services off and defaults filled in", () => {
  const env = parseServerEnv({ ...VALID, GEMINI_API_KEY: "", RATE_LIMIT_ENABLED: undefined });
  assert.equal(env.GEMINI_API_KEY, undefined);
  assert.equal(env.GEMINI_ANALYSIS_MODEL, "gemini-2.5-pro");
  assert.equal(env.RATE_LIMIT_ENABLED, true);
  assert.equal(parseServerEnv({ ...VALID, RATE_LIMIT_ENABLED: "false" }).RATE_LIMIT_ENABLED, false);
});

test("a missing or short key is named in the error without its value", () => {
  const { DATABASE_URL: _omitted, ...rest } = VALID;
  assert.throws(
    () => parseServerEnv({ ...rest, PORTAL_API_SECRET: "too-short-secret-value" }),
    (error: Error) =>
      error.message.includes("DATABASE_URL") &&
      error.message.includes("PORTAL_API_SECRET") &&
      !error.message.includes("too-short-secret-value"),
  );
});

test("a Resend key must look like one", () => {
  assert.throws(() => parseServerEnv({ ...VALID, RESEND_API_KEY: "sk_123" }), /RESEND_API_KEY/);
  assert.doesNotThrow(() => parseServerEnv({ ...VALID, RESEND_API_KEY: "re_123" }));
});

test("production requires CRON_SECRET", () => {
  assert.throws(() => parseServerEnv({ ...VALID, NODE_ENV: "production" }), /CRON_SECRET/);
  assert.doesNotThrow(() =>
    parseServerEnv({ ...VALID, NODE_ENV: "production", CRON_SECRET: "c".repeat(48) }),
  );
});
