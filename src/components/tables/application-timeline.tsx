"use client";

import Link from "next/link";
import type { RecentApplication } from "@/server/data/dashboard";
import { UserCircleIcon, ClockIcon } from "lucide-react";
import Image from "next/image";
import { TableSection } from "@/components/ui/table-container";

type ApplicationTimelineProps = {
  applications: RecentApplication[];
  loading?: boolean;
};

export function ApplicationTimeline({
  applications,
  loading = false,
}: ApplicationTimelineProps) {
  const formatDate = (date: Date) => {
    const now = new Date();
    const appDate = new Date(date);
    const diffMs = now.getTime() - appDate.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return appDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg animate-pulse"
          >
            <div className="w-9 h-9 rounded-full bg-slate-200" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-slate-200 rounded w-3/4" />
              <div className="h-3 bg-slate-200 rounded w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (applications.length === 0) {
    return (
      <div className="py-8 text-center">
        <ClockIcon className="w-10 h-10 mx-auto text-slate-300 mb-2" />
        <p className="text-sm text-slate-500">No recent applications</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-0">
      {applications.map((app) => (
        <TableSection
          key={app.id}
          className="flex items-start gap-3 p-3 hover:bg-slate-50 transition-colors"
        >
          {/* Avatar */}
          <div className="shrink-0 mt-0.5">
            {app.applicantImage ? (
              <Image
                src={app.applicantImage}
                alt={`${app.firstName} ${app.lastName}`}
                width={36}
                height={36}
                className="rounded-full object-cover aspect-square"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center">
                <UserCircleIcon className="w-5 h-5 text-slate-400" />
              </div>
            )}
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <p className="text-sm text-slate-600 leading-relaxed">
              <Link
                href={`/recruitment/${app.jobSlug}/applicants/${app.id}`}
                className="font-semibold text-black hover:underline"
              >
                {app.firstName} {app.lastName}
              </Link>{" "}
              submitted an application in{" "}
              <Link
                href={`/recruitment/${app.jobSlug}`}
                className="font-bold text-black hover:underline"
              >
                {app.jobTitle}
              </Link>
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {formatDate(app.createdAt)}
            </p>
          </div>
        </TableSection>
      ))}
    </div>
  );
}
