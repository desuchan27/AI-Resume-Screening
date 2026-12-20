import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { getSession } from "@/server/auth/session";

// proxy.ts only sees that a session cookie exists; this checks that it belongs to a live session, so an
// expired or revoked cookie lands on the login page instead of an empty dashboard.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="flex">
      <Sidebar />
      <main className="min-h-screen flex-1 bg-white p-[1rem] md:p-[2rem] 2xl:p-[4rem]">
        {children}
      </main>
    </div>
  );
}
