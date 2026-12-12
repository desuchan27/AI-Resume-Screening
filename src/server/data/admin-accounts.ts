import "server-only";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { account, accountSetupToken, jobPosting, user } from "@/db/schema";
import type { Role } from "@/lib/roles";

export async function isFirstRun(): Promise<boolean> {
  const [{ total }] = await db.select({ total: count() }).from(user);
  return total === 0;
}

export async function countJobsCreatedBy(userId: string): Promise<number> {
  const [{ total }] = await db.select({ total: count() }).from(jobPosting).where(eq(jobPosting.createdBy, userId));
  return total;
}

export type AdminListItem = {
  id: string;
  name: string;
  firstName: string;
  middleInitial: string | null;
  lastName: string;
  email: string;
  role: Role;
  createdAt: Date;
  status: "ACTIVE" | "WAITING_FOR_SETUP";
  setupLinkExpiresAt: Date | null;
};

export async function listAdminAccounts(): Promise<AdminListItem[]> {
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      firstName: user.firstName,
      middleInitial: user.middleInitial,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      credentialId: account.id,
    })
    .from(user)
    .leftJoin(account, and(eq(account.userId, user.id), eq(account.providerId, "credential")));

  const openLinks = await db
    .select({ userId: accountSetupToken.userId, expiresAt: accountSetupToken.expiresAt })
    .from(accountSetupToken)
    .where(and(isNull(accountSetupToken.usedAt), gt(accountSetupToken.expiresAt, new Date())));
  const linkExpiry = new Map(openLinks.map((link) => [link.userId, link.expiresAt]));

  return rows.map(({ credentialId, ...row }) => ({
    ...row,
    status: credentialId ? "ACTIVE" : "WAITING_FOR_SETUP",
    setupLinkExpiresAt: credentialId ? null : (linkExpiry.get(row.id) ?? null),
  }));
}
