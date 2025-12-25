import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
// import { LoginForm } from "@/components/forms/user-forms";
import { useEffect } from "react";
import { db } from "@/db/drizzle";
import { user } from "@/db/schema";
import { eq } from "drizzle-orm";
import { Title } from "@/components/typography/title";
import { NewAdminForm } from "@/components/forms/admin-forms";

export default async function GettingStartedPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session) {
    redirect("/admin");
  }

  const superAdmins = await db
    .select()
    .from(user)
    .where(eq(user.role, "SUPERADMIN"));

  if (superAdmins.length >= 1) {
    redirect("/login");
  }

  return (
    <div className="w-full md:max-w-2xl xl:max-w-7xl mx-auto flex flex-col gap-[1rem] md:py-[2rem]">
      <Title
        title="Welcome! Let’s Set Up Your First Superadmin"
        subtitle="It looks like no superadmin account exists yet. To get started with your admin dashboard, create your first superadmin by entering your email and password below. This account will have full control over managing users, settings, and the system."
      />
      <NewAdminForm />
    </div>
  );
}
