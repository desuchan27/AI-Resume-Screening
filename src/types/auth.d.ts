// src/types/auth.d.ts (or in the same file for now)

export type UserRole = import("@/lib/roles").Role;

export interface SessionUser {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  image?: string;
}

export interface AppSession {
  user: SessionUser;
  expiresAt?: Date;
}
