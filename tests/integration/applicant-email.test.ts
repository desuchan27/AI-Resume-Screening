import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { sendApplicantMessage } from "@/server/actions/email";
import { getSession } from "@/server/auth/session";
import { sendApplicantMessage as deliver } from "@/server/services/email/applicant";
import { insertApplication, insertJob } from "../support/fixtures";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/server/services/email/applicant", () => ({
  sendApplicantMessage: vi.fn(async () => ({ ok: true })),
}));

type Session = Awaited<ReturnType<typeof getSession>>;

test("an admin's message goes to the address on the application, never one from the request", async () => {
  vi.mocked(getSession).mockResolvedValue({
    user: { id: "admin-1", role: "ADMIN", email: "admin@example.test" },
    session: { id: "session-1" },
  } as unknown as Session);
  const job = await insertJob();
  const application = await insertApplication(job.id, { email: "ana@example.test" });

  const result = await sendApplicantMessage({
    applicationId: application.id,
    subject: "Interview",
    message: "See you Monday.",
    to: "attacker@example.test",
  } as Parameters<typeof sendApplicantMessage>[0]);

  assert.equal(result.ok, true);
  assert.deepEqual(vi.mocked(deliver).mock.calls, [
    [{ to: "ana@example.test", subject: "Interview", message: "See you Monday." }],
  ]);
});

test("an unknown application gets NOT_FOUND and sends nothing", async () => {
  vi.mocked(getSession).mockResolvedValue({
    user: { id: "admin-1", role: "ADMIN", email: "admin@example.test" },
    session: { id: "session-1" },
  } as unknown as Session);
  vi.mocked(deliver).mockClear();

  const result = await sendApplicantMessage({
    applicationId: "missing",
    subject: "Interview",
    message: "Hi",
  });

  assert.deepEqual([result.ok, !result.ok && result.code], [false, "NOT_FOUND"]);
  assert.equal(vi.mocked(deliver).mock.calls.length, 0);
});
