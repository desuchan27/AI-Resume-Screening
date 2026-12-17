"use client";

import { useState } from "react";
import { ApplicationStatusDropdown } from "@/components/application/application-status-dropdown";
import { ApplicationStatusBadge } from "@/components/application/application-status-badge";
import { ApplicationStatus } from "@/lib/application-status-config";
import { Check, X } from "lucide-react";

type InlineStatusEditorProps = {
  applicationId: string;
  initialStatus: ApplicationStatus;
  onSave: (id: string, status: ApplicationStatus) => Promise<void>;
};

export function InlineStatusEditor({
  applicationId,
  initialStatus,
  onSave,
}: InlineStatusEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [status, setStatus] = useState<ApplicationStatus>(initialStatus);
  const [isSaving, setIsSaving] = useState(false);

  const hasChanges = status !== initialStatus;

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave(applicationId, status);
      setIsEditing(false);
    } catch (error) {
      console.error("Failed to save status:", error);
      setStatus(initialStatus);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setStatus(initialStatus);
    setIsEditing(false);
  };

  if (!isEditing) {
    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          setIsEditing(true);
        }}
        className="cursor-pointer hover:opacity-70 transition-opacity"
      >
        <ApplicationStatusBadge status={initialStatus} />
      </div>
    );
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex items-center gap-2"
    >
      <ApplicationStatusDropdown
        value={status}
        onChange={(newStatus) => setStatus(newStatus)}
        disabled={isSaving}
      />
      <button
        onClick={handleSave}
        disabled={!hasChanges || isSaving}
        className="p-1 rounded hover:bg-green-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        title="Save"
      >
        <Check className="w-4 h-4 text-green-600" />
      </button>
      <button
        onClick={handleCancel}
        disabled={isSaving}
        className="p-1 rounded hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        title="Cancel"
      >
        <X className="w-4 h-4 text-red-600" />
      </button>
    </div>
  );
}
