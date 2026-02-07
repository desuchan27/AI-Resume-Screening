import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PageTabs } from "@/components/ui/page-tabs";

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

  const pageTabs = [
    { label: "Admins", href: "/settings/admins" },
    { label: "Pending Invitations", href: "/settings/admins/invitations" },
  ];

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="flex justify-end border-b border-slate-200">
        <PageTabs tabs={pageTabs} />
      </div>
      {children}
    </div>
  );
}
