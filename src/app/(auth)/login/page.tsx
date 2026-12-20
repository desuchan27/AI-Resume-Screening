import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/auth-forms";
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
    <div className="mx-auto flex w-full flex-col gap-[1rem] md:max-w-2xl md:py-[2rem] xl:max-w-7xl">
      <LoginForm />
    </div>
  );
}
