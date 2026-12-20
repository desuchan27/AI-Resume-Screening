import { test } from "node:test";
import assert from "node:assert/strict";
import { buildContentSecurityPolicy, createNonce } from "@/lib/csp";

function directive(policy: string, name: string): string[] {
  const found = policy.split("; ").find((part) => part.startsWith(`${name} `));
  return found ? found.split(" ").slice(1) : [];
}

test("production policy allows only nonced scripts and blocks framing and plugins", () => {
  const policy = buildContentSecurityPolicy({ nonce: "abc123", isDev: false });
  assert.deepEqual(directive(policy, "script-src"), [
    "'self'",
    "'nonce-abc123'",
    "'strict-dynamic'",
  ]);
  assert.deepEqual(directive(policy, "frame-ancestors"), ["'none'"]);
  assert.deepEqual(directive(policy, "object-src"), ["'none'"]);
  assert.deepEqual(directive(policy, "report-uri"), ["/api/csp-report"]);
  assert.ok(policy.endsWith("upgrade-insecure-requests"));
  assert.ok(!policy.includes("unsafe-eval"));
});

test("development adds unsafe-eval and does not upgrade http requests", () => {
  const policy = buildContentSecurityPolicy({ nonce: "n", isDev: true });
  assert.ok(directive(policy, "script-src").includes("'unsafe-eval'"));
  assert.ok(!policy.includes("upgrade-insecure-requests"));
});

test("allowed origins are appended to their directive only", () => {
  const policy = buildContentSecurityPolicy({
    nonce: "n",
    isDev: false,
    allow: { "img-src": ["https://*.ufs.sh"], "connect-src": ["https://example.test"] },
  });
  assert.deepEqual(directive(policy, "img-src"), ["'self'", "data:", "blob:", "https://*.ufs.sh"]);
  assert.deepEqual(directive(policy, "connect-src"), ["'self'", "https://example.test"]);
  assert.deepEqual(directive(policy, "default-src"), ["'self'"]);
});

test("nonces are unique and valid base64", () => {
  const a = createNonce();
  const b = createNonce();
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9+/]+={0,2}$/);
});
