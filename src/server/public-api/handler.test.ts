import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { signRequest } from "@/lib/portal-signature";
import { PublicApiError } from "@/server/public-api/errors";
import { verifyPortalRequest } from "@/server/public-api/auth";
import { publicRoute } from "@/server/public-api/handler";
import { env } from "@/env";

const SECRET = env.PORTAL_API_SECRET;
const ORIGIN = "http://localhost:3000";
const PATH = "/api/public/v1/things?view=full";

function request(
  options: {
    method?: string;
    body?: string;
    signedBody?: string;
    signedAt?: number;
    sign?: boolean;
    secret?: string;
  } = {},
) {
  const method = options.method ?? "POST";
  const body = options.body ?? "";
  const headers =
    options.sign === false
      ? {}
      : signRequest(
          {
            method,
            path: PATH,
            body: options.signedBody ?? body,
            applicantIp: "203.0.113.7",
            applicantSession: "s-1",
          },
          options.secret ?? SECRET,
          options.signedAt,
        );
  return new Request(ORIGIN + PATH, { method, headers, body: method === "GET" ? undefined : body });
}

const context = { params: Promise.resolve({}) };

const echo = publicRoute({
  input: z.object({ name: z.string().min(1) }),
  handler: async ({ input, applicant }) => ({ greeting: `hi ${input.name}`, applicant }),
});

function silenceErrors(t: TestContext) {
  t.mock.method(console, "error", () => {});
}

test("a signed request reaches the handler with the applicant context", async () => {
  const res = await echo(request({ body: JSON.stringify({ name: "Ana" }) }), context);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    ok: true,
    data: { greeting: "hi Ana", applicant: { ip: "203.0.113.7", sessionId: "s-1" } },
  });
});

test("unsigned, expired and tampered requests get a bare 401", async () => {
  const body = JSON.stringify({ name: "Ana" });
  const cases = [
    request({ body, sign: false }),
    request({ body, signedAt: Date.now() - 10 * 60_000 }),
    request({ body, signedBody: JSON.stringify({ name: "Bea" }) }),
  ];

  for (const req of cases) {
    const res = await echo(req, context);
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), {
      ok: false,
      error: { code: "UNAUTHORIZED", message: "The request could not be authenticated." },
    });
  }
});

test("invalid JSON and schema failures are VALIDATION_FAILED with field paths", async () => {
  const badJson = await echo(request({ body: "{not json" }), context);
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error.code, "VALIDATION_FAILED");

  const badInput = await echo(request({ body: JSON.stringify({ name: "" }) }), context);
  const json = await badInput.json();
  assert.equal(badInput.status, 400);
  assert.equal(json.error.code, "VALIDATION_FAILED");
  assert.equal(json.error.fields[0].path, "name");
});

test("typed errors keep their code and status", async () => {
  const route = publicRoute({
    handler: async () => {
      throw new PublicApiError("NOT_FOUND");
    },
  });
  const res = await route(request({ method: "GET" }), context);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, "NOT_FOUND");
});

test("unknown errors become INTERNAL without their message", async (t) => {
  silenceErrors(t);
  const route = publicRoute({
    handler: async () => {
      throw new Error('relation "secret_table" does not exist');
    },
  });
  const res = await route(request({ method: "GET" }), context);
  const text = await res.text();
  assert.equal(res.status, 500);
  assert.equal(JSON.parse(text).error.code, "INTERNAL");
  assert.equal(text.includes("secret_table"), false);
});

test("while rotating, requests signed with the current or the previous secret pass", () => {
  const previous = "previous-secret-".padEnd(64, "p");
  const secrets = [SECRET, previous];
  assert.doesNotThrow(() => verifyPortalRequest(request({ method: "GET" }), "", secrets));
  const oldSigned = request({ method: "GET", secret: previous });
  assert.doesNotThrow(() => verifyPortalRequest(oldSigned, "", secrets));
  const otherSigned = request({ method: "GET", secret: "other-secret-".padEnd(64, "o") });
  assert.throws(() => verifyPortalRequest(otherSigned, "", secrets), PublicApiError);
});

test("responses carry no CORS headers", async () => {
  const res = await echo(request({ body: JSON.stringify({ name: "Ana" }) }), context);
  assert.equal(res.headers.get("access-control-allow-origin"), null);
});

test("the portal's request ID is logged, and a malformed one is replaced", async (t) => {
  const lines: Record<string, unknown>[] = [];
  t.mock.method(console, "info", (line: string) => lines.push(JSON.parse(line)));
  const body = JSON.stringify({ name: "Ana" });
  const sent = request({ body });
  sent.headers.set("x-request-id", "portal-req-12345678");
  await echo(sent, context);
  const forged = request({ body });
  forged.headers.set("x-request-id", "bad id; DROP");
  await echo(forged, context);
  assert.equal(lines[0].requestId, "portal-req-12345678");
  assert.match(String(lines[1].requestId), /^[0-9a-f-]{36}$/);
});
