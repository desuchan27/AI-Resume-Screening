import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { user } from "@/db/schema";
import { canManage, hasAtLeast, type Role } from "@/lib/roles";
import { getSession } from "@/server/auth/session";

export type { Role };

export class AuthError extends Error {
  constructor(readonly code: "UNAUTHENTICATED" | "FORBIDDEN") {
    super(code);
    this.name = "AuthError";
  }
}

export async function requireSession() {
  const session = await getSession();
  if (!session) {
    throw new AuthError("UNAUTHENTICATED");
  }
  return session;
}

// Ranked, so requireRole("ADMIN") also admits a SUPERADMIN and the OWNER.
export async function requireRole(minimum: Role) {
  const session = await requireSession();
  if (!hasAtLeast(session.user.role, minimum)) {
    throw new AuthError("FORBIDDEN");
  }
  return session;
}

// A missing target is refused like a forbidden one, so the error doesn't reveal which ids exist.
export async function requireCanManage(targetUserId: string) {
  const session = await requireRole("SUPERADMIN");
  if (session.user.id === targetUserId) {
    throw new AuthError("FORBIDDEN");
  }
  const [target] = await db
    .select({ id: user.id, role: user.role, email: user.email })
    .from(user)
    .where(eq(user.id, targetUserId))
    .limit(1);
  if (!target || !canManage(session.user.role, target.role)) {
    throw new AuthError("FORBIDDEN");
  }
  return { session, target };
}
