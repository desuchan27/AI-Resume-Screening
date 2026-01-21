import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAllAdmins } from "@/server/admin";
import { AdminManagementClient } from "./admin-management-client";
import Separator from "@/components/layout/separator";

export default async function AdminManagementPage() {
  // Check if user is SUPERADMIN
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session || session.user.role !== "SUPERADMIN") {
    redirect("/settings");
  }

  // Fetch all admins
  const result = await getAllAdmins();

  if (!result.success || !result.admins) {
    return (
      <p className="text-red-600">Failed to load admins. Please try again.</p>
    );
  }

  return (
    <>
      <Separator />
      <AdminManagementClient admins={result.admins} />
    </>
  );
}
