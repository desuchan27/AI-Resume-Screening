import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminManagementLayoutClient } from "./layout-client";

export default async function AdminManagementLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Check if user is SUPERADMIN
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session || session.user.role !== "SUPERADMIN") {
    redirect("/settings");
  }

  return <AdminManagementLayoutClient>{children}</AdminManagementLayoutClient>;
}
