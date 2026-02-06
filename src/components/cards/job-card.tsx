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
      <div
        className="group shrink-0 relative flex flex-col w-[250px] p-5 bg-white border border-slate-200 rounded-xl hover:border-black hover:shadow-md transition-all"
      >
        {/* Unpin Button */}
        {isPinned && onUnpin && (
          <button
            onClick={handleUnpinClick}
            className="absolute top-2 right-2 p-1 text-slate-400 hover:text-red-500 transition-colors z-10"
            title="Unpin"
          >
            <XIcon className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Job Title */}
        <Link
          href={`/recruitment/${job.slug}`}
          className="text-lg font-semibold text-black group-hover:text-slate-700 mb-3 truncate pr-6 hover:underline"
        >
          {job.title}
        </Link>

        {/* Stats Row */}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {/* Applicant Count */}
          <div className="flex items-center gap-1.5 text-slate-600">
            <UsersIcon className="w-4 h-4" />
            <span className="font-medium">{job.applicationCount}</span>
            <span className="text-slate-400">applicants</span>
          </div>

          {/* Today's Count */}
          {job.todayApplicants && job.todayApplicants > 0 && (
            <div className="flex items-center gap-1 px-2 py-0.5 bg-green-50 text-green-700 rounded-full text-xs font-medium">
              <TrendingUpIcon className="w-3 h-3" />
              +{job.todayApplicants} today
            </div>
          )}
        </div>

        {/* Deadline - only show for non-pinned or if deadline exists */}
        {!isPinned && (
          <div className="flex items-center gap-1.5 mt-3 text-xs text-slate-500">
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>{formatDeadline(job.deadline)}</span>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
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

// Backwards compatibility alias
export { JobCard as ActiveJobsCard };
