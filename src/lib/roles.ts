export const ROLES = ["ADMIN", "SUPERADMIN", "OWNER"] as const;
export type Role = (typeof ROLES)[number];

const RANK: Record<Role, number> = { ADMIN: 1, SUPERADMIN: 2, OWNER: 3 };

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  SUPERADMIN: "Superadmin",
  OWNER: "Owner",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

// An unknown role ranks below ADMIN, so a bad value is refused instead of admitted.
export function hasAtLeast(actor: string | null | undefined, minimum: Role): boolean {
  return isRole(actor) && RANK[actor] >= RANK[minimum];
}

// A superadmin may give the superadmin role, but only the owner can manage a superadmin afterwards (see canManage).
export function assignableRoles(actor: string | null | undefined): Role[] {
  if (actor === "OWNER" || actor === "SUPERADMIN") return ["SUPERADMIN", "ADMIN"];
  return [];
}

// A superadmin manages admins only, and nobody manages the owner (requirement R3).
export function canManage(actor: string | null | undefined, target: string | null | undefined): boolean {
  if (actor === "OWNER") return target === "SUPERADMIN" || target === "ADMIN";
  if (actor === "SUPERADMIN") return target === "ADMIN";
  return false;
}
