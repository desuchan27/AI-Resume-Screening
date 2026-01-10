"use client";

import { useState } from "react";
import { Button } from "@/components/buttons/button";
import { ApplicationStatusDropdown } from "@/components/ui/application-status-dropdown";
import { Check } from "lucide-react";
import { updateApplicationStatus } from "@/server/application";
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
    } catch (error) {
      alert("An error occurred while updating status");
      setStatus(initialStatus);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex justify-end items-center gap-4 bg-white border-t border-slate-200 p-6">
      {/* Status Switcher */}
      <div className="flex items-center gap-3">
        <label className="text-sm font-medium text-gray-700">Status:</label>
        <ApplicationStatusDropdown
          value={status}
          onChange={handleStatusChange}
          disabled={isSaving}
        />
      </div>

      {/* Action Buttons */}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outlined"
          onClick={handleCancel}
          disabled={!hasChanges || isSaving}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="accent"
          onClick={handleSave}
          disabled={!hasChanges || isSaving}
          isLoading={isSaving}
          rightIcon={!isSaving && <Check className="w-5 h-5" />}
        >
          {isSaving ? "Saving..." : "Save Changes"}
        </Button>
      </div>
    </div>
  );
}
