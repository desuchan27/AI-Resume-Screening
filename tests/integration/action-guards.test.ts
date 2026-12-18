import assert from "node:assert/strict";
import path from "node:path";
import { beforeEach, describe, test, vi } from "vitest";
import { getSession } from "@/server/auth/session";
import { findServerActions, readPublicAllowList } from "../../scripts/lib/server-actions";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

type Action = (raw?: unknown) => Promise<{ ok: boolean; code?: string }>;
type Session = Awaited<ReturnType<typeof getSession>>;

const allowList = readPublicAllowList();
// Generated from the source, so a new action is covered the moment it is exported.
const guarded = findServerActions().filter((action) => !allowList[action.file]?.[action.name]);
const aboveAdmin = guarded.filter((action) =>
  /SUPERADMIN|OWNER|canManage/.test(action.access ?? ""),
);

async function load(file: string, name: string): Promise<Action> {
  const mod = (await import(path.resolve(file))) as Record<string, unknown>;
  assert.equal(typeof mod[name], "function", `${file} should export ${name} as a function`);
  return mod[name] as Action;
}

function signedInAs(role: "ADMIN" | "SUPERADMIN") {
  vi.mocked(getSession).mockResolvedValue({
    user: { id: "user-1", role, email: "admin@example.test" },
    session: { id: "session-1" },
  } as unknown as Session);
}

beforeEach(() => {
  vi.mocked(getSession).mockResolvedValue(null);
});

test("the action list is found", () => {
  assert.ok(guarded.length >= 20, `expected the server actions, found ${guarded.length}`);
  assert.ok(aboveAdmin.length > 0);
});

describe("without a session, every guarded action refuses before doing anything", () => {
  test.each(guarded.map((action) => [`${action.file}#${action.name}`, action] as const))(
    "%s",
    async (_label, action) => {
      const result = await (await load(action.file, action.name))({});
      assert.deepEqual([result.ok, result.code], [false, "UNAUTHENTICATED"]);
    },
  );
});

describe("an ADMIN is refused every action that needs a higher role", () => {
  test.each(aboveAdmin.map((action) => [`${action.file}#${action.name}`, action] as const))(
    "%s",
    async (_label, action) => {
      signedInAs("ADMIN");
      const result = await (await load(action.file, action.name))({ userId: "user-2" });
      assert.deepEqual([result.ok, result.code], [false, "FORBIDDEN"]);
    },
  );
});
