import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db/drizzle";
import { user } from "@/db/schema";
import { eq } from "drizzle-orm";
import { LoginForm } from "@/components/forms/admin-forms";

export default async function LoginPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session) {
    redirect("/");
  }

  const superAdmins = await db
    .select()
    .from(user)
    .where(eq(user.role, "SUPERADMIN"));

  if (superAdmins.length === 0) {
    redirect("/getting-started");
  }

  return (
    <div className="w-full md:max-w-2xl xl:max-w-7xl mx-auto flex flex-col gap-[1rem] md:py-[2rem]">
      <LoginForm />
    </div>
  );
}
