"use client";

import Link from "next/link";
import type { InterviewApplicant } from "@/server/data/dashboard";
import { UserCircleIcon, CalendarIcon } from "lucide-react";
import Image from "next/image";

type InterviewTableProps = {
  applicants: InterviewApplicant[];
  loading?: boolean;
};

export function InterviewTable({ applicants, loading = false }: InterviewTableProps) {
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  if (applicants.length === 0) {
    return (
      <div className="py-8 text-center">
        <CalendarIcon className="w-10 h-10 mx-auto text-slate-300 mb-2" />
        <p className="text-sm text-slate-500">No interviews scheduled</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {applicants.map((applicant) => (
        <Link
          key={applicant.id}
          href={`/recruitment/${applicant.jobSlug}/applicants/${applicant.id}`}
          className="flex items-center gap-3 p-3 rounded-lg hover:bg-slate-50 transition-colors group"
        >
          {/* Avatar */}
          <div className="shrink-0">
            {applicant.applicantImage ? (
              <Image
                src={applicant.applicantImage}
                alt={`${applicant.firstName} ${applicant.lastName}`}
                width={36}
                height={36}
                className="rounded-full object-cover"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center">
                <UserCircleIcon className="w-5 h-5 text-slate-400" />
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate group-hover:text-black">
              {applicant.firstName} {applicant.lastName}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {applicant.jobTitle}
            </p>
          </div>

          {/* Date */}
          <span className="text-xs text-slate-400 shrink-0">
            {formatDate(applicant.updatedAt)}
          </span>
        </Link>
      ))}
    </div>
  );
}
