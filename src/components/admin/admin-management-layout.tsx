"use client";

import { useState } from "react";
import { PageTabs } from "@/components/ui/page-tabs";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { AdminForm } from "@/components/admin/admin-form";
import type { Role } from "@/lib/roles";

type AdminManagementLayoutClientProps = {
  children: React.ReactNode;
  assignableRoles: Role[];
};

const pageTabs = [{ label: "Admins", href: "/settings/admins" }];

export function AdminManagementLayoutClient({
  children,
  assignableRoles,
}: AdminManagementLayoutClientProps) {
  const [showForm, setShowForm] = useState(false);

  return (
    <>
      <div className="flex flex-col gap-[3rem]">
        <div className="flex items-end justify-between border-b border-slate-200">
          <div className="flex-1">
            <PageTabs tabs={pageTabs} />
          </div>
          <div className="pb-[1rem]">
            <Button
              variant="primary"
              onClick={() => setShowForm(true)}
              rightIcon={<Plus className="h-4 w-4" />}
            >
              Add New Admin
            </Button>
          </div>
        </div>
        {children}
      </div>

      {showForm && (
        <AdminForm
          admin={null}
          assignableRoles={assignableRoles}
          onClose={() => setShowForm(false)}
        />
      )}
    </>
  );
}
