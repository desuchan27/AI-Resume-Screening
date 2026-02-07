"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { PageTabs } from "@/components/ui/page-tabs";
import { Button } from "@/components/buttons/button";
import { Plus } from "lucide-react";
import { AdminForm } from "@/components/forms/admin-form";

type AdminManagementLayoutClientProps = {
  children: React.ReactNode;
};

export function AdminManagementLayoutClient({
  children,
}: AdminManagementLayoutClientProps) {
  const pathname = usePathname();
  const [showForm, setShowForm] = useState(false);
  
  const pageTabs = [
    { label: "Admins", href: "/settings/admins" },
    { label: "Pending Invitations", href: "/settings/admins/invitations" },
  ];

  // Only show the Add New Admin button on the main admins page
  const showAddButton = pathname === "/settings/admins";

  return (
    <>
      <div className="flex flex-col gap-[3rem]">
        <div className="flex justify-between items-end border-b border-slate-200">
          <div className="flex-1">
            <PageTabs tabs={pageTabs} />
          </div>
          {showAddButton && (
            <div className="pb-[1rem]">
              <Button
                variant="primary"
                onClick={() => setShowForm(true)}
                rightIcon={<Plus className="w-4 h-4" />}
              >
                Add New Admin
              </Button>
            </div>
          )}
        </div>
        {children}
      </div>

      {showForm && (
        <AdminForm admin={null} onClose={() => setShowForm(false)} />
      )}
    </>
  );
}
