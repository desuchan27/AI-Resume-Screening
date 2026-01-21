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
      <p className="text-red-600">Failed to load account information.</p>
    );
  }

  return (
    <>
      <Separator />
      <MyAccountForm user={result.user} />
    </>
  );
}
