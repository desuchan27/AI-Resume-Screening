"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { X, Calendar, MapPin, AlignLeft, Check } from "lucide-react";
import { createInterview, updateInterview } from "@/server/interview";
import { ApplicationStatus } from "@/lib/application-status-config";
import { Input } from "@/components/forms/input";
import { Button } from "@/components/buttons/button";

type InterviewScheduleModalProps = {
  isOpen: boolean;
  onClose: () => void;
  applicationId: string;
  onSuccess: (status: ApplicationStatus) => void;
  existingInterview?: {
    id: string;
    date: Date;
    location: string;
    notes?: string | null;
  } | null;
  applicantLink?: string;
};

export function InterviewScheduleModal({
  isOpen,
  onClose,
  applicationId,
  onSuccess,
  existingInterview,
  applicantLink,
}: InterviewScheduleModalProps) {
  // Initialize state from existingInterview if available
  const [date, setDate] = useState(
    existingInterview ? new Date(existingInterview.date).toISOString().split("T")[0] : ""
  );
  
  // Extract time from Date object if existing
  const getInitialTime = () => {
      if (!existingInterview) return "";
      const d = new Date(existingInterview.date);
      return d.toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit" });
  };

  const [time, setTime] = useState(getInitialTime());
  const [location, setLocation] = useState(existingInterview?.location || "Online Meeting");
  const [notes, setNotes] = useState(existingInterview?.notes || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const dateTimeString = `${date}T${time}`;
      const interviewDate = new Date(dateTimeString);

      if (isNaN(interviewDate.getTime())) {
        setError("Invalid date or time");
        setLoading(false);
        return;
      }

      let result;
      
      if (existingInterview?.id) {
          // Update existing
          result = await updateInterview(existingInterview.id, {
              jobApplicationId: applicationId,
              date: interviewDate,
              location,
              notes,
          });
      } else {
          // Create new
          result = await createInterview({
            jobApplicationId: applicationId,
            date: interviewDate,
            location,
            notes,
          });
      }

      if (result.success) {
        onSuccess("INTERVIEW");
        onClose();
      } else {
        setError(result.error as string);
      }
    } catch (err) {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div 
        className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-lg font-semibold text-slate-900">
            {existingInterview ? "Edit Interview Details" : "Schedule Interview"}
          </h2>
          <button 
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                leftIcon={<Calendar className="w-4 h-4 text-slate-400" />}
              />
              <Input
                label="Time"
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>

            <Input
              label="Location / Link"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Google Meet Link or Office Address"
              leftIcon={<MapPin className="w-4 h-4 text-slate-400" />}
            />

            <Input
              label="Notes (Optional)"
              variant="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional instructions for the applicant..."
              rows={3}
            />
          </div>

          {error && (
            <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg border border-red-100">
              {error}
            </div>
          )}

          <div className="pt-4 flex flex-col gap-3">
            <div className="flex gap-3">
              <Button
                type="button"
                variant="outlined"
                onClick={onClose}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                isLoading={loading}
                className="flex-1"
                rightIcon={!loading && <Check className="w-4 h-4" />}
              >
                {existingInterview ? "Save Changes" : "Schedule Interview"}
              </Button>
            </div>

            {applicantLink && (
              <a
                href={applicantLink}
                className="w-full text-center py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition-colors flex items-center justify-center gap-2 text-sm"
              >
                View Full Application
                <AlignLeft className="w-4 h-4" />
              </a>
            )}
          </div>
          
          {!existingInterview && (
            <button
                type="button"
                onClick={() => {
                    onSuccess("INTERVIEW");
                    onClose();
                }}
                className="w-full text-center text-xs text-slate-500 hover:text-slate-700 mt-2 underline cursor-pointer"
              >
                Skip scheduling and just set status
            </button>
          )}
        </form>
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;

  return createPortal(modalContent, document.body);
}
