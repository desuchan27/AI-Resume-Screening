"use client";

import { usePathname } from "next/navigation";
import { SettingsHeader } from "./settings-header";
import { useBreadcrumb } from "@/contexts/breadcrumb-context";
import { useEffect } from "react";

const PAGE_CONFIG: Record<string, { title: string; description: string }> = {
  "/settings": {
    title: "Settings",
    description: "Manage your system configuration and preferences.",
  },
  "/settings/admins": {
    title: "Admin Management",
    description: "Manage administrator accounts and permissions.",
  },
  "/settings/my-account": {
    title: "My Account",
    description: "Manage your personal information and password.",
  },
  "/settings/requirements": {
    title: "Requirement Management",
    description: "Manage document requirements for job applications.",
  },
  "/settings/email-management": {
    title: "Email Management",
    description: "Manage email templates and settings.",
  },
};

export function SettingsHeaderWrapper() {
  const pathname = usePathname();
  const { items, setItems } = useBreadcrumb();
  
  // Find the config that matches the current path
  const config = PAGE_CONFIG[pathname] || {
    title: "Settings",
    description: "Manage your system configuration",
  };

  useEffect(() => {
    const breadcrumbItems = [];
    
    // Only add breadcrumbs if not on main settings page
    if (pathname !== "/settings") {
      breadcrumbItems.push({ label: "Settings", href: "/settings" });
      breadcrumbItems.push({ label: config.title });
    }

    setItems(breadcrumbItems);
  }, [pathname, config.title, setItems]);

  return (
    <SettingsHeader
      title={config.title}
      description={config.description}
      breadcrumbItems={items}
    />
  );
}
