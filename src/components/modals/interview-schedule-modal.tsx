import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Calendar, MapPin, AlignLeft, Check, ChevronDown, ChevronUp, Mail } from "lucide-react";
import { createInterview, updateInterview } from "@/server/actions/interviews";
import { type ApplicationStatus } from "@/lib/application-status-config";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { getEmailTemplate } from "@/server/actions/email-templates";
import { EmailPreview } from "@/components/email/email-preview";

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
  applicantName?: string; // Helpful for preview
};

export function InterviewScheduleModal({
  isOpen,
  onClose,
  applicationId,
  onSuccess,
  existingInterview,
  applicantLink,
  applicantName = "Applicant",
}: InterviewScheduleModalProps) {
  const [date, setDate] = useState(
    existingInterview ? new Date(existingInterview.date).toISOString().split("T")[0] : "",
  );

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

  const [showEmailPreview, setShowEmailPreview] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [originalTemplate, setOriginalTemplate] = useState({ subject: "", message: "" });

  useEffect(() => {
    if (isOpen) {
      const fetchTemplate = async () => {
        const result = await getEmailTemplate({ status: "INTERVIEW" });
        const template = result.ok ? result.data : null;
        if (template) {
          setOriginalTemplate({ subject: template.subject, message: template.message });
          setEmailSubject(template.subject);
          setEmailMessage(template.message);
        }
      };

      fetchTemplate();
    }
  }, [isOpen]);

  const getPreviewMessage = () => {
    const msg = emailMessage || originalTemplate.message;

    const dateObj = date ? new Date(date) : new Date();
    const dateStr = dateObj.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const timeStr = time
      ? new Date(`2000-01-01T${time}`).toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "[Time]";

    return msg
      .replace(/{name}/g, applicantName)
      .replace(/{date}/g, date ? dateStr : "[Date]")
      .replace(/{time}/g, time ? timeStr : "[Time]")
      .replace(/{location}/g, location || "[Location]")
      .replace(/{notes}/g, notes ? `Note: ${notes}` : "");
  };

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
        result = await updateInterview({
          id: existingInterview.id,
          date: interviewDate,
          location,
          notes,
        });
      } else {
        result = await createInterview({
          jobApplicationId: applicationId,
          date: interviewDate,
          location,
          notes,
          emailData: showEmailPreview
            ? {
                subject: emailSubject,
                message: emailMessage,
              }
            : undefined,
        });
      }

      if (result.ok) {
        onSuccess("INTERVIEW");
        onClose();
      } else {
        setError(result.message);
      }
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm">
      <div
        className={`w-full rounded-xl bg-white shadow-xl ${showEmailPreview ? "max-w-4xl" : "max-w-md"} animate-in fade-in zoom-in-95 overflow-hidden transition-all duration-300`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">
            {existingInterview ? "Edit Interview Details" : "Schedule Interview"}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col md:flex-row">
          <form onSubmit={handleSubmit} className="min-w-[320px] flex-1 space-y-4 p-6">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  leftIcon={<Calendar className="h-4 w-4 text-slate-400" />}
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
                leftIcon={<MapPin className="h-4 w-4 text-slate-400" />}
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
            {!existingInterview && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <button
                  type="button"
                  onClick={() => setShowEmailPreview(!showEmailPreview)}
                  className="flex w-full items-center justify-between text-sm font-medium text-slate-700"
                >
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-slate-500" />
                    <span>Notify Applicant via Email</span>
                  </div>
                  {showEmailPreview ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                {showEmailPreview && (
                  <div className="mt-3 text-xs text-slate-500">
                    Customize the email notification before sending. Required details are
                    pre-filled.
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-3 pt-4">
              <div className="flex gap-3">
                <Button type="button" variant="outlined" onClick={onClose} className="flex-1">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={loading}
                  className="flex-1"
                  rightIcon={!loading && <Check className="h-4 w-4" />}
                >
                  {existingInterview
                    ? "Save Changes"
                    : showEmailPreview
                      ? "Schedule & Send"
                      : "Schedule Interview"}
                </Button>
              </div>

              {applicantLink && (
                <a
                  href={applicantLink}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-100 px-4 py-2 text-center text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200"
                >
                  View Full Application
                  <AlignLeft className="h-4 w-4" />
                </a>
              )}
            </div>

            {!existingInterview && !showEmailPreview && (
              <button
                type="button"
                onClick={() => {
                  onSuccess("INTERVIEW");
                  onClose();
                }}
                className="mt-2 w-full cursor-pointer text-center text-xs text-slate-500 underline hover:text-slate-700"
              >
                Skip scheduling and just set status
              </button>
            )}
          </form>

          {showEmailPreview && (
            <div className="flex min-w-[400px] flex-1 flex-col gap-4 border-t border-slate-200 bg-slate-50 p-6 md:border-t-0 md:border-l">
              <h3 className="text-sm font-semibold text-slate-900">Email Configuration</h3>

              <Input
                label="Subject Line"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
              />

              <div className="flex min-h-[300px] flex-1 flex-col gap-2">
                <label className="text-sm font-medium text-slate-700">Message & Preview</label>
                <div className="flex-1 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <textarea
                    className="h-[120px] w-full resize-none border-b border-slate-200 p-3 text-sm focus:bg-slate-50 focus:outline-none"
                    value={emailMessage}
                    onChange={(e) => setEmailMessage(e.target.value)}
                    placeholder="Email message..."
                  />
                  <div className="bg-slate-100 p-2">
                    <div className="mb-2 text-center text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Live Preview
                    </div>
                    <div>
                      <EmailPreview subject={emailSubject} message={getPreviewMessage()} />
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  Available variables:{" "}
                  <strong>{`{name}, {date}, {time}, {location}, {notes}`}</strong>
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;

  return createPortal(modalContent, document.body);
}
