import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { beforeEach, describe, test, vi } from "vitest";
import { db } from "@/db/drizzle";
import { accountSetupToken, session, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import {
  completeAccountSetup,
  createAdminAccount,
  getSetupLinkProfile,
  resendSetupLink,
  updateAdminAccount,
} from "@/server/services/admin-accounts";
import { insertAdmin } from "../support/fixtures";

const PASSWORD = "correct-horse-battery-1";

let printed: string[] = [];

// With email off outside production, the setup link is printed for the developer; tests read it there.
function lastSetupToken(): string {
  const line = [...printed].reverse().find((entry) => entry.includes("/setup-password/"));
  assert.ok(line, "no setup link was printed");
  return line.split("/setup-password/")[1].trim();
}

function profile(email: string, role = "ADMIN") {
  return { email, firstName: "Bea", middleInitial: "C.", lastName: "Reyes", role };
}

async function accountCode(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    return (error as { code?: string }).code;
  }
}

beforeEach(() => {
  printed = [];
  vi.spyOn(console, "info").mockImplementation((line: string) => printed.push(String(line)));
});

describe("creating an account and setting its password", () => {
  test("an owner adds a superadmin, who sets a password from the link and can then sign in", async () => {
    const owner = await insertAdmin("OWNER");
    const { userId, emailSent } = await createAdminAccount(
      owner,
      profile("bea@example.test", "SUPERADMIN"),
    );
    assert.equal(emailSent, false);

    const token = lastSetupToken();
    const shown = await getSetupLinkProfile(token);
    assert.equal(shown.email, "bea@example.test");
    assert.equal(shown.middleInitial, "C");
    assert.equal(shown.role, "SUPERADMIN");

    await completeAccountSetup(token, PASSWORD);

    const [created] = await db.select().from(user).where(eq(user.id, userId));
    assert.equal(created.emailVerified, true);
    assert.equal(created.name, "Bea C. Reyes");
    const signedIn = await auth.api.signInEmail({
      body: { email: "bea@example.test", password: PASSWORD },
    });
    assert.equal(signedIn.user.id, userId);
    assert.equal(await accountCode(completeAccountSetup(token, PASSWORD)), "LINK_INVALID");
  });

  test("roles can only be given by someone allowed to give them", async () => {
    const superadmin = await insertAdmin("SUPERADMIN");
    const admin = await insertAdmin("ADMIN");
    assert.equal(
      await accountCode(createAdminAccount(superadmin, profile("x@example.test", "OWNER"))),
      "ROLE_NOT_ALLOWED",
    );
    assert.equal(
      await accountCode(createAdminAccount(admin, profile("y@example.test"))),
      "ROLE_NOT_ALLOWED",
    );
  });

  test("a taken email and malformed profiles are refused", async () => {
    const owner = await insertAdmin("OWNER");
    await createAdminAccount(owner, profile("taken@example.test"));
    assert.equal(
      await accountCode(createAdminAccount(owner, profile("TAKEN@example.test"))),
      "EMAIL_TAKEN",
    );
    assert.equal(
      await accountCode(
        createAdminAccount(owner, { ...profile("z@example.test"), firstName: " " }),
      ),
      "INVALID_INPUT",
    );
    assert.equal(
      await accountCode(createAdminAccount(owner, profile("not-an-email"))),
      "INVALID_INPUT",
    );
  });

  test("a short password is refused and leaves the link usable", async () => {
    const owner = await insertAdmin("OWNER");
    await createAdminAccount(owner, profile("short@example.test"));
    const token = lastSetupToken();
    assert.equal(await accountCode(completeAccountSetup(token, "short")), "INVALID_INPUT");
    await completeAccountSetup(token, PASSWORD);
  });
});

describe("setup links", () => {
  test("resending closes the earlier link, and a finished account can't get another", async () => {
    const owner = await insertAdmin("OWNER");
    const { userId } = await createAdminAccount(owner, profile("resend@example.test"));
    const first = lastSetupToken();

    await resendSetupLink(owner, userId);
    const second = lastSetupToken();

    assert.notEqual(first, second);
    assert.equal(await accountCode(getSetupLinkProfile(first)), "LINK_INVALID");
    await completeAccountSetup(second, PASSWORD);
    assert.equal(await accountCode(resendSetupLink(owner, userId)), "ALREADY_SET_UP");
  });

  test("an expired link is refused with its own code", async () => {
    const owner = await insertAdmin("OWNER");
    const { userId } = await createAdminAccount(owner, profile("late@example.test"));
    await db
      .update(accountSetupToken)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(accountSetupToken.userId, userId));
    assert.equal(await accountCode(getSetupLinkProfile(lastSetupToken())), "LINK_EXPIRED");
  });

  test("a made-up token is refused", async () => {
    assert.equal(await accountCode(getSetupLinkProfile("made-up-token")), "LINK_INVALID");
  });
});

describe("editing an account", () => {
  async function withSession(userId: string) {
    await db.insert(session).values({
      id: crypto.randomUUID(),
      token: crypto.randomUUID(),
      userId,
      expiresAt: new Date(Date.now() + 60_000),
      updatedAt: new Date(),
    });
  }

  async function sessionCount(userId: string) {
    return (await db.select().from(session).where(eq(session.userId, userId))).length;
  }

  test("demoting a superadmin signs them out", async () => {
    const owner = await insertAdmin("OWNER");
    const target = await insertAdmin("SUPERADMIN");
    await withSession(target.id);

    await updateAdminAccount(owner, target, { ...profile(target.email), role: "ADMIN" });

    const [updated] = await db.select().from(user).where(eq(user.id, target.id));
    assert.equal(updated.role, "ADMIN");
    assert.equal(await sessionCount(target.id), 0);
  });

  test("a new email signs the person out and must be verified again", async () => {
    const owner = await insertAdmin("OWNER");
    const target = await insertAdmin("ADMIN");
    await withSession(target.id);

    await updateAdminAccount(owner, target, profile("new-address@example.test"));

    const [updated] = await db.select().from(user).where(eq(user.id, target.id));
    assert.equal(updated.emailVerified, false);
    assert.equal(await sessionCount(target.id), 0);
  });

  test("a name change keeps the person signed in", async () => {
    const owner = await insertAdmin("OWNER");
    const target = await insertAdmin("ADMIN");
    await withSession(target.id);

    await updateAdminAccount(owner, target, { ...profile(target.email), firstName: "Bianca" });

    assert.equal(await sessionCount(target.id), 1);
  });
});
