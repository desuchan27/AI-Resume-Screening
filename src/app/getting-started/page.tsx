import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Title } from "@/components/typography/title";
import { NewAdminForm } from "@/components/forms/admin-forms";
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
    <div className="w-full md:max-w-2xl xl:max-w-7xl mx-auto flex flex-col gap-[1rem] md:py-[2rem]">
      <Title
        title="Welcome! Let’s Set Up the Owner Account"
        subtitle="No accounts exist yet. Create the owner account with your email and a password. The owner manages superadmins and admins, and there is only one."
      />
      <NewAdminForm />
    </div>
  );
}
