"use client";

import { useState } from "react";
import { Button } from "@/components/buttons/button";
import { ApplicationStatusDropdown } from "@/components/ui/application-status-dropdown";
import { Check, RefreshCcw } from "lucide-react";
import { updateApplicationStatus, reAnalyzeApplication } from "@/server/application";
import { useRouter } from "next/navigation";
import { InterviewScheduleModal } from "@/components/modals/interview-schedule-modal";

type ApplicationStatus =
  | "PENDING"
  | "QUALIFIED"
  | "UNQUALIFIED"
  | "WAITLISTED"
  | "INTERVIEW";

type ApplicantStatusControlsProps = {
  applicationId: string;
  initialStatus: ApplicationStatus;
  isArchived?: boolean;
};

export function ApplicantStatusControls({
  applicationId,
  initialStatus,
  isArchived = false,
}: ApplicantStatusControlsProps) {
  const router = useRouter();
  const [status, setStatus] = useState<ApplicationStatus>(initialStatus);
  const [isSaving, setIsSaving] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isInterviewModalOpen, setIsInterviewModalOpen] = useState(false);
  
  const hasChanges = status !== initialStatus;

  // For archived applicants, restrict allowed statuses
  // Only allow "QUALIFIED", "WAITLISTED", and their current status
  const allowedStatuses: ApplicationStatus[] | undefined = isArchived
    ? (["QUALIFIED", "WAITLISTED", initialStatus] as ApplicationStatus[]).filter(
        (value, index, self) => self.indexOf(value) === index
      )
    : undefined;

  // Rule: If archived, ONLY allow editing if the applicant is currently QUALIFIED or WAITLISTED.
  // Unqualified (or others) should be locked in history.
  const isLocked = isArchived && !["QUALIFIED", "WAITLISTED"].includes(initialStatus);

  const handleStatusChange = (newStatus: string) => {
    if (newStatus === "INTERVIEW") {
      setIsInterviewModalOpen(true);
      // We don't setStatus here immediately, we let the modal handle it
      return;
    }
    setStatus(newStatus as ApplicationStatus);
  };

  const handleCancel = () => {
    setStatus(initialStatus);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const result = await updateApplicationStatus(applicationId, status);
      if (result.success) {
        router.refresh();
      } else {
        alert(result.message || "Failed to update status");
        setStatus(initialStatus);
      }
    } catch {
      alert("An error occurred while updating status");
      setStatus(initialStatus);
    } finally {
      setIsSaving(false);
    }
  };

  const handleReAnalyze = async () => {
    if (!confirm("This will trigger a new AI analysis based on the current documents. Continue?")) return;
    
    setIsAnalyzing(true);
    try {
      const result = await reAnalyzeApplication(applicationId);
      if (result.success) {
        // Force refresh to show new analysis
        router.refresh();
      } else {
        alert(result.message || "Failed to re-analyze application");
      }
    } catch (e) {
      alert("An error occurred during re-analysis");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleInterviewScheduled = (newStatus: ApplicationStatus) => {
    // The modal already created the interview AND updated the status on the server.
    // So we just update local state and refresh.
    setStatus(newStatus);
    router.refresh();
  };

  return (
    <div className="flex justify-between items-center bg-white border-t border-slate-200 p-6">
      {/* Interview Modal */}
      <InterviewScheduleModal
        isOpen={isInterviewModalOpen}
        onClose={() => setIsInterviewModalOpen(false)}
        applicationId={applicationId}
        onSuccess={handleInterviewScheduled}
      />

      {/* Left: Re-Analyze Button */}
      <div>
        <Button
          type="button"
          variant="outlined" 
          onClick={handleReAnalyze}
          disabled={isSaving || isAnalyzing || isArchived}
          leftIcon={<RefreshCcw className={`w-4 h-4 ${isAnalyzing ? "animate-spin" : ""}`} />}
        >
          {isAnalyzing ? "Analyzing..." : "Re-Analyze with AI"}
        </Button>
      </div>

      {/* Right: Status Controls */}
      <div className="flex justify-end items-center gap-4">
        {/* Status Switcher */}
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-gray-700">Status:</label>
          <ApplicationStatusDropdown
            value={status}
            onChange={handleStatusChange}
            disabled={isSaving || isAnalyzing || isLocked}
            allowedStatuses={allowedStatuses}
          />
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outlined"
            onClick={handleCancel}
            disabled={!hasChanges || isSaving || isAnalyzing || isLocked}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="accent"
            onClick={handleSave}
            disabled={!hasChanges || isSaving || isAnalyzing || isLocked}
            isLoading={isSaving}
            rightIcon={!isSaving && <Check className="w-5 h-5" />}
          >
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}
