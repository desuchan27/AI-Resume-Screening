import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { bindLogContext, logger, redact, withLogContext } from "@/lib/logger";

function captureLines(t: TestContext, method: "info" | "warn" | "error"): unknown[] {
  const lines: unknown[] = [];
  t.mock.method(console, method, (line: string) => lines.push(JSON.parse(line)));
  return lines;
}

test("personal data is redacted by key name, at any depth, and IDs stay readable", () => {
  assert.deepEqual(
    redact({
      applicationId: "app-1",
      email: "ana@example.test",
      applicant: { firstName: "Ana", phone: "09171234567", files: [{ fileUrl: "https://x" }] },
    }),
    {
      applicationId: "app-1",
      email: "[redacted]",
      applicant: {
        firstName: "[redacted]",
        phone: "[redacted]",
        files: [{ fileUrl: "[redacted]" }],
      },
    },
  );
});

test("errors keep their name, code and cause but drop query parameters", () => {
  const cause = Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
  const error = new Error(
    'Failed query: select * from "user" where email = $1\nparams: ana@example.test',
    {
      cause,
    },
  );
  const logged = redact(error) as Record<string, unknown>;
  assert.equal(logged.name, "Error");
  assert.ok(String(logged.message).endsWith("params: [redacted]"));
  assert.ok(!JSON.stringify(logged).includes("ana@example.test"));
  assert.deepEqual((logged.cause as Record<string, unknown>).code, "ECONNREFUSED");
});

test("each line is JSON with level, event, time and context", (t) => {
  const lines = captureLines(t, "warn");
  logger.warn("rate_limit.hit", { rule: "submit", email: "ana@example.test" });
  const [line] = lines as Record<string, unknown>[];
  assert.equal(line.level, "warn");
  assert.equal(line.event, "rate_limit.hit");
  assert.equal(line.rule, "submit");
  assert.equal(line.email, "[redacted]");
  assert.ok(!Number.isNaN(Date.parse(String(line.time))));
});

test("context from withLogContext reaches nested and deferred calls", async (t) => {
  const lines = captureLines(t, "info");
  let deferred: () => void = () => {};
  await withLogContext({ requestId: "req-1" }, async () => {
    await Promise.resolve();
    logger.info("submission.created", { applicationId: "app-1" });
    deferred = bindLogContext(() => logger.info("screening.completed"));
  });
  deferred();
  logger.info("outside");
  const ids = (lines as Record<string, unknown>[]).map((line) => line.requestId);
  assert.deepEqual(ids, ["req-1", "req-1", undefined]);
});
