"use client";

import { useState } from "react";
import { Calendar, Edit2 } from "lucide-react";
import { InterviewScheduleModal } from "@/components/modals/interview-schedule-modal";
import { Button } from "@/components/ui/button";
import { type ApplicationStatus } from "@/lib/application-status-config";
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

export function InterviewDetails({ applicationId, interview, status }: InterviewDetailsProps) {
  const router = useRouter();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleSuccess = () => {
    router.refresh();
  };

  // If status is not INTERVIEW and no interview record, don't show anything
  if (status !== "INTERVIEW" && !interview) {
    return null;
  }

  return (
    <>
      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Calendar className="h-4 w-4" />
            {interview ? "Scheduled Interview" : "Interview Pending Scheduling"}
          </h3>
          <Button
            size="sm"
            variant={interview ? "ghost" : "primary"}
            className={interview ? "text-slate-600 hover:bg-slate-100 hover:text-slate-900" : ""}
            onClick={() => setIsModalOpen(true)}
            leftIcon={interview ? <Edit2 className="h-3 w-3" /> : undefined}
          >
            {interview ? "Edit" : "Schedule Interview"}
          </Button>
        </div>

        {interview ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="text-xs font-medium tracking-wider text-slate-500 uppercase">
                Date & Time
              </label>
              <p className="mt-1 font-medium text-slate-900">
                {new Date(interview.date).toLocaleString([], {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
            </div>
            <div>
              <label className="text-xs font-medium tracking-wider text-slate-500 uppercase">
                Location
              </label>
              <p className="mt-1 font-medium text-slate-900">{interview.location}</p>
            </div>
            {interview.notes && (
              <div className="md:col-span-2">
                <label className="text-xs font-medium tracking-wider text-slate-500 uppercase">
                  Notes
                </label>
                <p className="mt-1 text-sm whitespace-pre-wrap text-slate-900">{interview.notes}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="text-sm text-slate-600">
            <p>
              The applicant status is set to <strong>Interview</strong>, but no interview details
              have been scheduled yet.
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
