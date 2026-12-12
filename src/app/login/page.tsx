import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/forms/admin-forms";
import { isFirstRun } from "@/server/data/admin-accounts";

export default async function LoginPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session) {
    redirect("/");
  }

  if (await isFirstRun()) {
    redirect("/getting-started");
  }

  return (
    <div className="w-full md:max-w-2xl xl:max-w-7xl mx-auto flex flex-col gap-[1rem] md:py-[2rem]">
      <LoginForm />
    </div>
  );
}
