import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Title } from "@/components/ui/title";
import { NewAdminForm } from "@/components/auth/auth-forms";
import { isFirstRun } from "@/server/data/admin-accounts";

export default async function GettingStartedPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session) {
    redirect("/");
  }

  if (!(await isFirstRun())) {
    redirect("/login");
  }

  return (
    <div className="mx-auto flex w-full flex-col gap-[1rem] md:max-w-2xl md:py-[2rem] xl:max-w-7xl">
      <Title
        title="Welcome! Let’s Set Up the Owner Account"
        subtitle="No accounts exist yet. Create the owner account with your email and a password. The owner manages superadmins and admins, and there is only one."
      />
      <NewAdminForm />
    </div>
  );
}
