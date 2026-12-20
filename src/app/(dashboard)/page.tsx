import { DashboardView } from "@/components/dashboard/dashboard-view";
import { getSession } from "@/server/auth/session";
import { getDashboard } from "@/server/data/dashboard";

export default async function DashboardPage() {
  const [session, dashboard] = await Promise.all([getSession(), getDashboard()]);
  return <DashboardView firstName={session?.user.firstName || "there"} {...dashboard} />;
}
