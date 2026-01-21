import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/my-account";
import { MyAccountForm } from "@/components/forms/my-account-form";
import Separator from "@/components/layout/separator";

export default async function MyAccountPage() {
  // Check if user is authenticated
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  // Fetch current user's data
  const result = await getCurrentUser();

  if (!result.success || !result.user) {
    return (
      <div className="flex flex-col gap-[1.5rem]">
        <h1 className="text-[2rem] font-bold">My Account</h1>
        <p className="text-red-600">Failed to load account information.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="flex flex-col gap-[1.5rem]">
        <div className="flex flex-row justify-between items-start">
          <div className="flex flex-col gap-[0.5rem]">
            <h1 className="text-[2rem] font-bold">My Account</h1>
            <p className="text-[1rem] text-slate-600">
              Manage your personal information and password.
            </p>
          </div>
        </div>
      </div>

      <Separator />

      <MyAccountForm user={result.user} />
    </div>
  );
}
