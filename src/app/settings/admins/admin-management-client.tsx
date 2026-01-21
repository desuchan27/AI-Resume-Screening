"use client";

import { useState } from "react";
import { Button } from "@/components/buttons/button";
import { Plus } from "lucide-react";
import { AdminTable } from "@/components/tables/admin-table";
import { AdminForm } from "@/components/forms/admin-form";

type Admin = {
  id: string;
  name: string;
  firstName: string;
  middleInitial: string | null;
  lastName: string;
  email: string;
  role: "ADMIN" | "SUPERADMIN";
  createdAt: Date;
};

type AdminManagementClientProps = {
  admins: Admin[];
};

export function AdminManagementClient({ admins }: AdminManagementClientProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<Admin | null>(null);

  const handleEdit = (admin: Admin) => {
    setEditingAdmin(admin);
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingAdmin(null);
  };

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="flex justify-end">
        <Button
          variant="primary"
          onClick={() => setShowForm(true)}
          rightIcon={<Plus className="w-4 h-4" />}
        >
          Add New Admin
        </Button>
      </div>

      <AdminTable admins={admins} onEdit={handleEdit} />

      {showForm && (
        <AdminForm
          admin={editingAdmin}
          onClose={handleCloseForm}
        />
      )}
    </div>
  );
}
