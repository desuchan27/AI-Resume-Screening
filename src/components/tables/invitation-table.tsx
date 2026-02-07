"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelInvitation } from "@/server/admin";
import { Button } from "@/components/buttons/button";
import { TableContainer } from "@/components/container/table-container";
import { Trash2 } from "lucide-react";

type PendingInvitation = {
  id: string;
  email: string;
  firstName: string;
  middleInitial: string | null;
  lastName: string;
  role: "ADMIN" | "SUPERADMIN";
  expiresAt: Date;
  createdAt: Date;
};

type InvitationTableProps = {
  invitations: PendingInvitation[];
};

export function InvitationTable({ invitations }: InvitationTableProps) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getTimeRemaining = (expiresAt: Date) => {
    const now = new Date();
    const expiry = new Date(expiresAt);
    const diff = expiry.getTime() - now.getTime();
    
    if (diff <= 0) return "Expired";
    
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (hours < 1) return `${minutes}m remaining`;
    if (hours < 24) return `${hours}h ${minutes}m remaining`;
    
    const days = Math.floor(hours / 24);
    return `${days}d remaining`;
  };

  const handleCancelInvitation = async (invitationId: string, email: string) => {
    if (!confirm(`Are you sure you want to cancel the invitation for ${email}?`)) {
      return;
    }

    setDeletingId(invitationId);

    try {
      const result = await cancelInvitation(invitationId);
      
      if (result.success) {
        router.refresh();
      } else {
        alert(result.message || "Failed to cancel invitation");
      }
    } catch (error) {
      alert("An error occurred. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  if (invitations.length === 0) {
    return (
      <TableContainer>
        <div className="text-center py-12">
          <p className="text-slate-500 text-[1rem]">No pending invitations</p>
        </div>
      </TableContainer>
    );
  }

  return (
    <TableContainer>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 text-left">
              <th className="font-semibold text-slate-600 py-[0.875rem] px-[0.875rem] w-[25%]">
                Name
              </th>
              <th className="font-semibold text-slate-600 py-[0.875rem] px-[0.875rem] w-[25%]">
                Email
              </th>
              <th className="font-semibold text-slate-600 py-[0.875rem] px-[0.875rem] w-[15%]">
                Role
              </th>
              <th className="font-semibold text-slate-600 py-[0.875rem] px-[0.875rem] w-[15%]">
                Expires
              </th>
              <th className="font-semibold text-slate-600 py-[0.875rem] px-[0.875rem] w-[15%]">
                Sent
              </th>
              <th className="font-semibold text-slate-600 py-[0.875rem] px-[0.875rem] w-[5%]">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {invitations.map((invitation) => (
              <tr
                key={invitation.id}
                className="border-b border-slate-100 hover:bg-slate-50 transition-colors text-[1rem] text-left font-medium [&>td]:py-[0.875rem] [&>td]:px-[0.875rem]"
              >
                <td className="font-semibold text-slate-900">
                  {`${invitation.firstName} ${invitation.middleInitial ? invitation.middleInitial.charAt(0) + "." : ""} ${invitation.lastName}`.trim()}
                </td>
                <td className="text-slate-600">{invitation.email}</td>
                <td className="text-slate-700">
                  <span className={`inline-block px-2 py-1 rounded text-xs font-semibold ${
                    invitation.role === "SUPERADMIN"
                      ? "bg-accent/10 text-accent"
                      : "bg-slate-100 text-slate-700"
                  }`}>
                    {invitation.role}
                  </span>
                </td>
                <td className="text-slate-600 text-sm">
                  <span className="text-amber-600 font-medium">
                    {getTimeRemaining(invitation.expiresAt)}
                  </span>
                </td>
                <td className="text-slate-500 font-normal text-sm">
                  {formatDate(invitation.createdAt)}
                </td>
                <td>
                  <Button
                    variant="outlined"
                    size="sm"
                    iconOnly
                    onClick={() => handleCancelInvitation(invitation.id, invitation.email)}
                    disabled={deletingId === invitation.id}
                    isLoading={deletingId === invitation.id}
                    title="Cancel invitation"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TableContainer>
  );
}
