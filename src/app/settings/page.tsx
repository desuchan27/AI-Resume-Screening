import { FileText, Users, UserCircle } from "lucide-react";
import Link from "next/link";
import Separator from "@/components/layout/separator";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

async function SettingsPage() {
  // Check if user is SUPERADMIN
  const session = await auth.api.getSession({ headers: await headers() });
  const isSuperAdmin = session?.user?.role === "SUPERADMIN";
  

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="flex flex-col gap-[1.5rem]">
        <div className="flex flex-row justify-between items-start">
          <div className="flex flex-col gap-[0.5rem]">
            <h1 className="text-[2rem] font-bold">Settings</h1>
            <p className="text-[1rem] text-slate-600">
              Manage your system configuration and preferences.
            </p>
          </div>
        </div>
      </div>
      <Separator />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[1.5rem]">
        <Link
          href="/settings/requirements"
          className="group flex flex-col gap-[1rem] p-6 border border-slate-200 rounded-lg hover:border-slate-300 hover:shadow-md transition-all"
        >
          <div className="flex items-center gap-[0.75rem]">
            <div className="p-2 bg-slate-100 rounded-lg group-hover:bg-gray-200 transition-colors">
              <FileText className="w-5 h-5 text-slate-500" />
            </div>
            <h3 className="text-[1.125rem] font-semibold group-hover:text-slate-700">
              Requirement Management
            </h3>
          </div>
          <p className="text-[0.875rem] text-slate-600">
            Manage document requirements for job applications.
          </p>
        </Link>

        {isSuperAdmin && (
          <Link
            href="/settings/admins"
            className="group flex flex-col gap-[1rem] p-6 border border-slate-200 rounded-lg hover:border-slate-300 hover:shadow-md transition-all"
          >
            <div className="flex items-center gap-[0.75rem]">
              <div className="p-2 bg-gray-100 rounded-lg group-hover:bg-gray-200 transition-colors">
                <Users className="w-5 h-5 text-gray-500" />
              </div>
              <h3 className="text-[1.125rem] font-semibold group-hover:text-slate-700">
                Admin Management
              </h3>
            </div>
            <p className="text-[0.875rem] text-slate-600">
              Manage admin accounts and permissions.
            </p>
          </Link>
        )}

        <Link
          href="/settings/my-account"
          className="group flex flex-col gap-[1rem] p-6 border border-slate-200 rounded-lg hover:border-slate-300 hover:shadow-md transition-all"
        >
          <div className="flex items-center gap-[0.75rem]">
            <div className="p-2 bg-gray-100 rounded-lg group-hover:bg-gray-200 transition-colors">
              <UserCircle className="w-5 h-5 text-gray-500" />
            </div>
            <h3 className="text-[1.125rem] font-semibold group-hover:text-slate-700">
              My Account
            </h3>
          </div>
          <p className="text-[0.875rem] text-slate-600">
            Manage your personal information and password.
          </p>
        </Link>
      </div>
    </div>
  );
}

export default SettingsPage;

