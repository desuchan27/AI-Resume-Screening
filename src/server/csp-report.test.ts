import { test } from "node:test";
import assert from "node:assert/strict";
import { isReportRateLimited, readCspViolations } from "@/server/csp-report";

function post(body: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/csp-report", { method: "POST", body, headers });
}

test("reads the legacy report format and keeps only origins and the first path segment", async () => {
  const report = {
    "csp-report": {
      "document-uri": "https://admin.test/setup-password/secret-token?x=1",
      "violated-directive": "script-src-elem",
      "blocked-uri": "https://evil.test/x.js?leak=1",
      "source-file": "https://admin.test/_next/static/chunk.js",
      disposition: "report",
    },
  };
  const [violation] = await readCspViolations(post(JSON.stringify(report)));
  assert.deepEqual(violation, {
    directive: "script-src-elem",
    blocked: "https://evil.test",
    page: "/setup-password",
    source: "https://admin.test",
    disposition: "report",
  });
});

test("reads the Reporting API format and ignores other report types", async () => {
  const reports = [
    { type: "deprecation", body: { message: "x" } },
    {
      type: "csp-violation",
      body: {
        documentURL: "https://portal.test/jobs/a/apply",
        effectiveDirective: "img-src",
        blockedURL: "inline",
        disposition: "enforce",
      },
    },
  ];
  const violations = await readCspViolations(post(JSON.stringify(reports)));
  assert.equal(violations.length, 1);
  assert.equal(violations[0].blocked, "inline");
  assert.equal(violations[0].page, "/jobs");
});

test("oversized or malformed bodies are dropped", async () => {
  assert.deepEqual(await readCspViolations(post("x".repeat(11 * 1024))), []);
  assert.deepEqual(await readCspViolations(post("{not json")), []);
  assert.deepEqual(await readCspViolations(post(JSON.stringify({ other: 1 }))), []);
});

test("a client is limited to 30 reports a minute", () => {
  const now = 1_000_000;
  for (let i = 0; i < 30; i += 1) assert.equal(isReportRateLimited("1.2.3.4", now), false);
  assert.equal(isReportRateLimited("1.2.3.4", now), true);
  assert.equal(isReportRateLimited("5.6.7.8", now), false);
  assert.equal(isReportRateLimited("1.2.3.4", now + 60_001), false);
});
