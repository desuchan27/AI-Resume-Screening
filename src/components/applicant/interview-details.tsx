"use client";

import { useState } from "react";
import { Calendar, MapPin, Edit2, Clock } from "lucide-react";
import { InterviewScheduleModal } from "@/components/modals/interview-schedule-modal";
import { Button } from "@/components/buttons/button";
import { ApplicationStatus } from "@/lib/application-status-config";
import { useRouter } from "next/navigation";

type InterviewDetailsProps = {
  applicationId: string;
  interview?: {
    id: string;
    date: Date;
    location: string;
    notes?: string | null;
  } | null;
  status: ApplicationStatus;
};

export function InterviewDetails({
  applicationId,
  interview,
  status,
}: InterviewDetailsProps) {
  const router = useRouter();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleSuccess = (newStatus: ApplicationStatus) => {
    router.refresh();
  };

  // If status is not INTERVIEW and no interview record, don't show anything
  if (status !== "INTERVIEW" && !interview) {
    return null;
  }

  return (
    <>
      <div className="mt-4 p-4 rounded-lg border bg-slate-50 border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold flex items-center gap-2 text-slate-900">
            <Calendar className="w-4 h-4" />
            {interview ? "Scheduled Interview" : "Interview Pending Scheduling"}
          </h3>
          <Button
            size="sm"
            variant={interview ? "ghost" : "primary"}
            className={interview ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100" : ""}
            onClick={() => setIsModalOpen(true)}
            leftIcon={interview ? <Edit2 className="w-3 h-3" /> : undefined}
          >
            {interview ? "Edit" : "Schedule Interview"}
          </Button>
        </div>

        {interview ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                Date & Time
              </label>
              <p className="text-slate-900 font-medium mt-1">
                {new Date(interview.date).toLocaleString([], {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                Location
              </label>
              <p className="text-slate-900 font-medium mt-1">
                {interview.location}
              </p>
            </div>
            {interview.notes && (
              <div className="md:col-span-2">
                <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Notes
                </label>
                <p className="text-slate-900 text-sm mt-1 whitespace-pre-wrap">
                  {interview.notes}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="text-sm text-slate-600">
            <p>
              The applicant status is set to <strong>Interview</strong>, but no interview details have been scheduled yet.
            </p>
          </div>
        )}
      </div>

      <InterviewScheduleModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        applicationId={applicationId}
        onSuccess={handleSuccess}
        existingInterview={interview}
      />
    </>
  );
}
