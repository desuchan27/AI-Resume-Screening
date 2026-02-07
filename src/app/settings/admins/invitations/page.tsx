import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getPendingInvitations } from "@/server/admin";
import { InvitationTable } from "@/components/tables/invitation-table";

export default async function PendingInvitationsPage() {
  // Check if user is SUPERADMIN
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session || session.user.role !== "SUPERADMIN") {
    redirect("/settings");
  }

  // Fetch pending invitations
  const result = await getPendingInvitations();

  if (!result.success || !result.invitations) {
    return (
      <p className="text-red-600">Failed to load invitations. Please try again.</p>
    );
  }

  return (
    <InvitationTable invitations={result.invitations} />
  );
}
