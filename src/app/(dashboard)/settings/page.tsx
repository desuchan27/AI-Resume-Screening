import { Users, UserCircle, MailIcon } from "lucide-react";
import Link from "next/link";
import { Separator } from "@/components/ui/separator";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { hasAtLeast } from "@/lib/roles";

async function SettingsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  const canManageAdmins = hasAtLeast(session?.user?.role, "SUPERADMIN");

  const pages = [
    {
      label: "My Account",
      description: "Manage your personal information and password.",
      icon: <UserCircle className="h-5 w-5 text-slate-500" />,
      href: "/settings/my-account",
    },
    {
      label: "Email Management",
      description: "Manage email templates and settings.",
      icon: <MailIcon className="h-5 w-5 text-slate-500" />,
      href: "/settings/email-management",
    },
  ];

  return (
    <>
      <Separator />
      <div className="grid grid-cols-1 gap-[1.5rem] md:grid-cols-2 lg:grid-cols-3">
        {pages.map((page) => (
          <Link
            key={page.href}
            href={page.href}
            className="group flex flex-col gap-[1rem] rounded-lg border border-slate-200 p-6 transition-all hover:border-slate-300 hover:shadow-md"
          >
            <div className="flex items-center gap-[0.75rem]">
              <div className="rounded-lg bg-slate-100 p-2 transition-colors group-hover:bg-gray-200">
                {page.icon}
              </div>
              <h3 className="text-[1.125rem] font-semibold group-hover:text-slate-700">
                {page.label}
              </h3>
            </div>
            <p className="text-[0.875rem] text-slate-600">{page.description}</p>
          </Link>
        ))}

        {canManageAdmins && (
          <Link
            href="/settings/admins"
            className="group flex flex-col gap-[1rem] rounded-lg border border-slate-200 p-6 transition-all hover:border-slate-300 hover:shadow-md"
          >
            <div className="flex items-center gap-[0.75rem]">
              <div className="rounded-lg bg-gray-100 p-2 transition-colors group-hover:bg-gray-200">
                <Users className="h-5 w-5 text-gray-500" />
              </div>
              <h3 className="text-[1.125rem] font-semibold group-hover:text-slate-700">
                Admin Management
              </h3>
            </div>
            <p className="text-[0.875rem] text-slate-600">Manage admin accounts and permissions.</p>
          </Link>
        )}
      </div>
    </>
  );
}

export default SettingsPage;
