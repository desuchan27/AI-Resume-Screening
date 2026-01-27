"use client";

import { useState } from "react";
import { Button } from "@/components/buttons/button";
import { ApplicationStatusDropdown } from "@/components/ui/application-status-dropdown";
import { Check, RefreshCcw } from "lucide-react";
import { updateApplicationStatus, reAnalyzeApplication } from "@/server/application";
import { useRouter } from "next/navigation";

type ApplicationStatus =
  | "PENDING"
  | "QUALIFIED"
  | "UNQUALIFIED"
  | "WAITLISTED"
  | "INTERVIEW";

type ApplicantStatusControlsProps = {
  applicationId: string;
  initialStatus: ApplicationStatus;
};

export function ApplicantStatusControls({
  applicationId,
  initialStatus,
}: ApplicantStatusControlsProps) {
  const router = useRouter();
  const [status, setStatus] = useState<ApplicationStatus>(initialStatus);
  const [isSaving, setIsSaving] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const hasChanges = status !== initialStatus;

  const handleStatusChange = (newStatus: string) => {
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

  return (
    <div className="flex justify-between items-center bg-white border-t border-slate-200 p-6">
      {/* Left: Re-Analyze Button */}
      <div>
        <Button
          type="button"
          variant="outlined" 
          onClick={handleReAnalyze}
          disabled={isSaving || isAnalyzing}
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
            disabled={isSaving || isAnalyzing}
          />
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outlined"
            onClick={handleCancel}
            disabled={!hasChanges || isSaving || isAnalyzing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="accent"
            onClick={handleSave}
            disabled={!hasChanges || isSaving || isAnalyzing}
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
