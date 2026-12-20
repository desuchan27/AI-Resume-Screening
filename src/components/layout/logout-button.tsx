"use client";

import { authClient } from "@/lib/auth-client";
import { LogOutIcon } from "lucide-react";

export function LogoutButton() {
  const handleLogout = async () => {
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          window.location.href = "/login"; // redirect to login page
        },
      },
    });
  };

  return (
    <button
      onClick={handleLogout}
      className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-red-50"
    >
      <LogOutIcon className="h-5 w-5" />
      <span>Logout</span>
    </button>
  );
}
