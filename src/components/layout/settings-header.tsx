"use client";

import { Breadcrumb } from "@/components/ui/breadcrumb";
import { usePathname } from "next/navigation";

type SettingsHeaderProps = {
  title: string;
  description: string;
  breadcrumbItems: { label: string; href?: string }[];
};

export function SettingsHeader({ title, description, breadcrumbItems }: SettingsHeaderProps) {
  return (
    <div className="flex flex-col gap-[1.5rem]">
      {breadcrumbItems.length > 0 && <Breadcrumb items={breadcrumbItems} />}
      <div className="flex flex-col gap-[0.5rem]">
        <h1 className="text-[2rem] font-bold">{title}</h1>
        <p className="text-[1rem] text-slate-600">{description}</p>
      </div>
    </div>
  );
}
