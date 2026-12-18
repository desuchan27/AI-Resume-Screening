import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hasAtLeast } from "@/lib/roles";
import { getAllAdmins } from "@/server/admin";
import { AdminManagementClient } from "./admin-management-client";

export const dynamic = "force-dynamic";

export default async function AdminManagementPage() {
  // The layout checks this too, but a layout and its page render in parallel, so the page can't rely on it.
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session || !hasAtLeast(session.user.role, "SUPERADMIN")) {
    redirect("/settings");
  }

  const result = await getAllAdmins();

  if (!result.ok) {
    return (
      <p className="text-red-600">Failed to load admins. Please try again.</p>
    );
  }

  return <AdminManagementClient admins={result.data.admins} me={result.data.me} />;
}
