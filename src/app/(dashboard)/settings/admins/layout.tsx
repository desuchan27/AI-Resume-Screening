import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { assignableRoles, hasAtLeast } from "@/lib/roles";
import { AdminManagementLayoutClient } from "@/components/admin/admin-management-layout";

export default async function AdminManagementLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session || !hasAtLeast(session.user.role, "SUPERADMIN")) {
    redirect("/settings");
  }

  return (
    <AdminManagementLayoutClient assignableRoles={assignableRoles(session.user.role)}>
      {children}
    </AdminManagementLayoutClient>
  );
}
