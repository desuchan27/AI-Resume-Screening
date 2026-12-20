"use client";

import { useState } from "react";
import Link from "next/link";
import { UsersIcon, CalendarIcon, TrendingUpIcon, XIcon } from "lucide-react";
import { ConfirmationModal } from "@/components/ui/confirmation-modal";

type JobCardProps = {
  job: {
    id?: string;
    jobId?: string;
    title: string;
    slug: string;
    applicationCount: number;
    todayApplicants?: number;
    deadline?: Date | null;
  };
  variant?: "default" | "pinned";
  onUnpin?: (jobId: string) => void;
};

export function JobCard({ job, variant = "default", onUnpin }: JobCardProps) {
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const formatDate = (date: Date | null | undefined) => {
    if (!date) return null;
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  const formatDeadline = (date: Date | null | undefined) => {
    if (!date) return "No deadline";
    const now = new Date();
    const deadline = new Date(date);
    const diffDays = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return "Expired";
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    if (diffDays <= 7) return `${diffDays} days left`;
    return formatDate(date);
  };

  const jobId = job.jobId || job.id || "";
  const isPinned = variant === "pinned";

  const handleUnpinClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowConfirmModal(true);
  };

  const handleConfirmUnpin = () => {
    setShowConfirmModal(false);
    onUnpin?.(jobId);
  };

  return (
    <>
      <div className="group relative flex w-[250px] shrink-0 flex-col rounded-xl border border-slate-200 bg-white p-5 transition-all hover:border-black hover:shadow-md">
        {isPinned && onUnpin && (
          <button
            onClick={handleUnpinClick}
            className="absolute top-2 right-2 z-10 p-1 text-slate-400 transition-colors hover:text-red-500"
            title="Unpin"
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        )}

        <Link
          href={`/recruitment/${job.slug}`}
          className="mb-3 truncate pr-6 text-lg font-semibold text-black group-hover:text-slate-700 hover:underline"
        >
          {job.title}
        </Link>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <div className="flex items-center gap-1.5 text-slate-600">
            <UsersIcon className="h-4 w-4" />
            <span className="font-medium">{job.applicationCount}</span>
            <span className="text-slate-400">applicants</span>
          </div>

          {/* Today's Count */}
          {job.todayApplicants && job.todayApplicants > 0 && (
            <div className="flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">
              <TrendingUpIcon className="h-3 w-3" />+{job.todayApplicants} today
            </div>
          )}
        </div>

        {/* Deadline - only show for non-pinned or if deadline exists */}
        {!isPinned && (
          <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
            <CalendarIcon className="h-3.5 w-3.5" />
            <span>{formatDeadline(job.deadline)}</span>
          </div>
        )}
      </div>

      <ConfirmationModal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={handleConfirmUnpin}
        title="Unpin Job"
        description={`Are you sure you want to unpin "${job.title}" from your dashboard?`}
        confirmText="Unpin"
        cancelText="Cancel"
        variant="warning"
      />
    </>
  );
}
