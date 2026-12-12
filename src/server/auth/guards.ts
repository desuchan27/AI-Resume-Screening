import "server-only";
import { getSession } from "@/server/auth/session";

const ROLE_RANK = { ADMIN: 1, SUPERADMIN: 2 } as const;

export type Role = keyof typeof ROLE_RANK;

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

// Ranked, so requireRole("ADMIN") also admits a SUPERADMIN.
export async function requireRole(minimum: Role) {
  const session = await requireSession();
  const rank = ROLE_RANK[session.user.role as Role] ?? 0;
  if (rank < ROLE_RANK[minimum]) {
    throw new AuthError("FORBIDDEN");
  }
  return session;
}
