"use client";

import { useState } from "react";
import { AdminTable } from "@/components/tables/admin-table";
import { AdminForm } from "@/components/forms/admin-form";
import { assignableRoles } from "@/lib/roles";
import type { AdminListItem } from "@/server/data/admin-accounts";

type AdminManagementClientProps = {
  admins: AdminListItem[];
  me: { id: string; role: string };
};

export function AdminManagementClient({ admins, me }: AdminManagementClientProps) {
  const [editingAdmin, setEditingAdmin] = useState<AdminListItem | null>(null);

  return (
    <>
      <AdminTable admins={admins} me={me} onEdit={setEditingAdmin} />

      {editingAdmin && (
        <AdminForm
          admin={editingAdmin}
          assignableRoles={assignableRoles(me.role)}
          onClose={() => setEditingAdmin(null)}
        />
      )}
    </>
  );
}
