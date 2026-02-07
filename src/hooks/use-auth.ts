"use client";

import { authClient } from "@/lib/auth-client";

export function useAuth() {
  const { data: session, isPending, error } = authClient.useSession();

  return {
    user: session?.user ?? null,
    session,
    isPending,
    error,
    isAuthenticated: !!session?.user,
    firstName: session?.user?.firstName || "there",
    fullName: session?.user?.name || "User",
  };
}
