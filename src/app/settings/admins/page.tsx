import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAllAdmins } from "@/server/admin";
import { AdminManagementClient } from "./admin-management-client";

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
      <div className="flex flex-col gap-[1.5rem]">
        <h1 className="text-[2rem] font-bold">Admin Management</h1>
        <p className="text-red-600">Failed to load admins. Please try again.</p>
      </div>
    );
  }

  return <AdminManagementClient admins={result.admins} />;
}
