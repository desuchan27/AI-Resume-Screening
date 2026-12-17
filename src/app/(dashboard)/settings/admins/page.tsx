import { AdminManagementClient } from "./admin-management-client";
import { getAdminManagement } from "@/server/data/admin-accounts";

export const dynamic = "force-dynamic";

export default async function AdminManagementPage() {
  const { admins, me } = await getAdminManagement();
  return <AdminManagementClient admins={admins} me={me} />;
}
