"use client";

import {
  HomeIcon,
  PlusIcon,
  BriefcaseIcon,
  UsersIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "@/components/layout/logout-button";

const RecruitmentLinks = [
  {
    href: "/",
    label: "Dashboard",
    icon: HomeIcon,
  },
  {
    href: "/recruitment",
    label: "Recruitment",
    icon: BriefcaseIcon,
  },
  {
    href: "/add-job",
    label: "New Job",
    icon: PlusIcon,
  },
  {
    href: "/applicants",
    label: "Applicants",
    icon: UsersIcon,
  },
];

const AccountLinks = [
  {
    href: "/settings",
    label: "Settings",
    icon: SettingsIcon,
  },
];

function SidebarLink({
  href,
  icon: Icon,
  children,
}: {
  href: string;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isActive =
    href === "/"
      ? pathname === "/"
      : pathname === href ||
        pathname.startsWith(`${href}/`) ||
        (href === "/recruitment" && pathname.startsWith("/history"));

  return (
    <li>
      <Link
        href={href}
        className={`flex items-center gap-3 rounded-lg px-3 py-2 transition-colors ${
          isActive ? "bg-slate-100" : "hover:bg-slate-50"
        }`}
        aria-current={isActive ? "page" : undefined}
      >
        <Icon className="h-5 w-5" />
        <span>{children}</span>
      </Link>
    </li>
  );
}

export function Sidebar() {
  return (
    <nav className="sticky top-0 left-0 flex h-screen w-48 flex-col gap-8 border-r border-slate-200 bg-white px-[1rem] py-[1.5rem] xl:w-64">
      <h2 className="text-2xl font-bold">AI Job Screening</h2>

      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h3 className="px-3 text-sm font-semibold text-gray-600">Recruitment</h3>
          <ul className="flex flex-col gap-1">
            {RecruitmentLinks.map((link) => (
              <SidebarLink key={link.href} href={link.href} icon={link.icon}>
                {link.label}
              </SidebarLink>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="px-3 text-sm font-semibold text-gray-600">Account</h3>
          <ul className="flex flex-col gap-1">
            {AccountLinks.map((link) => (
              <SidebarLink key={link.href} href={link.href} icon={link.icon}>
                {link.label}
              </SidebarLink>
            ))}
            <LogoutButton />
          </ul>
        </div>
      </div>
    </nav>
  );
}
