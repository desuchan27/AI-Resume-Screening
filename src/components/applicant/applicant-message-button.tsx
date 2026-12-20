"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { MailIcon, X, Calendar, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { sendApplicantMessage } from "@/server/actions/email";
import { updateInterview, createInterview } from "@/server/actions/interviews";
import type { ScheduledInterview } from "@/server/data/interviews";
import { EmailPreview } from "@/components/email/email-preview";
import type { ApplicationStatus } from "@/types/job";

interface ApplicantMessageButtonProps {
  applicantId: string;
  applicantEmail: string;
  applicantName: string;
  currentStatus: ApplicationStatus;
  jobTitle: string;
  interview: ScheduledInterview | null;
}

export function ApplicantMessageButton({
  applicantId,
  applicantEmail,
  applicantName,
  currentStatus,
  jobTitle,
  interview,
}: ApplicantMessageButtonProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button rightIcon={<MailIcon />} variant="accent" onClick={() => setIsOpen(true)}>
        Send a message
      </Button>

      {isOpen && (
        <MessageModal
          onClose={() => setIsOpen(false)}
          applicantId={applicantId}
          applicantEmail={applicantEmail}
          applicantName={applicantName}
          currentStatus={currentStatus}
          jobTitle={jobTitle}
          interview={interview}
        />
      )}
    </>
  );
}

interface MessageModalProps {
  onClose: () => void;
  applicantId: string;
  applicantEmail: string;
  applicantName: string;
  currentStatus: ApplicationStatus;
  jobTitle: string;
  interview: ScheduledInterview | null;
}

async function fetchTemplateForStatus(status: ApplicationStatus) {
  try {
    const { getEmailTemplate } = await import("@/server/actions/email-templates");
    const result = await getEmailTemplate({ status });
    if (result.ok) {
      return {
        subject: result.data.subject,
        message: result.data.message,
      };
    }
  } catch {
    // The modal opens with empty fields for the admin to fill in.
  }
  return null;
}

// Mounted only while open, so every opening starts from the initial state below.
function MessageModal({
  onClose,
  applicantId,
  applicantEmail,
  applicantName,
  currentStatus,
  jobTitle,
  interview,
}: MessageModalProps) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [interviewId, setInterviewId] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("Online Meeting");
  const [notes, setNotes] = useState("");

  const isInterview = currentStatus === "INTERVIEW";

  useEffect(() => {
    const initialize = async () => {
      if (isInterview && interview) {
        setInterviewId(interview.id);
        const interviewDate = new Date(interview.date);
        // The date and time inputs work in local time.
        const year = interviewDate.getFullYear();
        const month = String(interviewDate.getMonth() + 1).padStart(2, "0");
        const day = String(interviewDate.getDate()).padStart(2, "0");
        setDate(`${year}-${month}-${day}`);
        const hours = interviewDate.getHours().toString().padStart(2, "0");
        const minutes = interviewDate.getMinutes().toString().padStart(2, "0");
        setTime(`${hours}:${minutes}`);
        setLocation(interview.location || "");
        setNotes(interview.notes || "");
      }

      const tmpl = await fetchTemplateForStatus(currentStatus);
      if (tmpl) {
        setSubject(tmpl.subject.replace(/{name}/g, applicantName).replace(/{jobTitle}/g, jobTitle));
        setMessage(tmpl.message.replace(/{name}/g, applicantName).replace(/{jobTitle}/g, jobTitle));
      } else {
        setSubject("");
        setMessage(`Dear ${applicantName},\n\n`);
      }
    };

    initialize();
  }, [currentStatus, applicantName, isInterview, interview, jobTitle]);

  const getPreviewMessage = () => {
    let msg = message;

    msg = msg.replace(/{jobTitle}/g, jobTitle);

    if (isInterview) {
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

      msg = msg
        .replace(/{date}/g, date ? dateStr : "[Date]")
        .replace(/{time}/g, time ? timeStr : "[Time]")
        .replace(/{location}/g, location || "[Location]")
        .replace(/{notes}/g, notes ? `Note: ${notes}` : "");
    }

    return msg.replace(/{name}/g, applicantName);
  };

  const handleSend = async () => {
    if (!subject.trim() || !message.trim()) {
      setError("Please fill in both subject and message.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const finalMessage = getPreviewMessage();
      let emailSent = false;

      if (isInterview) {
        if (!date || !time || !location) {
          setError("Please provide Date, Time, and Location for the interview.");
          setLoading(false);
          return;
        }

        const dateTimeString = `${date}T${time}`;
        const interviewDate = new Date(dateTimeString);

        if (isNaN(interviewDate.getTime())) {
          setError("Invalid date or time.");
          setLoading(false);
          return;
        }

        if (interviewId) {
          const updated = await updateInterview({
            id: interviewId,
            date: interviewDate,
            location,
            notes,
          });
          if (!updated.ok) throw new Error(updated.message);
          // updateInterview doesn't send email, so the message is sent below.
        } else {
          // createInterview sends the email itself.
          const created = await createInterview({
            jobApplicationId: applicantId,
            date: interviewDate,
            location,
            notes,
            emailData: {
              subject,
              message: finalMessage,
            },
          });
          if (!created.ok) throw new Error(created.message);
          emailSent = true;
        }
      }

      if (!emailSent) {
        const result = await sendApplicantMessage({
          applicationId: applicantId,
          subject,
          message: finalMessage,
        });
        if (!result.ok) {
          throw new Error(result.message);
        }
      }

      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm">
      <div className="animate-in fade-in zoom-in-95 my-auto flex w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl duration-200">
        <div className="flex items-center justify-between border-b border-gray-100 p-6">
          <h2 className="text-xl font-bold text-slate-900">
            {isInterview ? "Schedule & Send Message" : "Send Message"}
          </h2>
          <button
            onClick={onClose}
            className="rounded-full p-1 text-gray-400 transition-colors hover:bg-slate-100 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto p-6">
          {success ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-green-600">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                <MailIcon className="h-8 w-8" />
              </div>
              <p className="text-lg font-bold">
                Email sent {isInterview && "& Interview Updated"} successfully!
              </p>
              <p className="mt-2 text-sm text-green-700">
                The applicant will receive your message shortly.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-8 lg:flex-row">
              <div className="flex min-w-[320px] flex-1 flex-col gap-5">
                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium text-gray-700">To</label>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 font-mono text-sm text-gray-600">
                    {applicantEmail}
                  </div>
                </div>

                {isInterview && (
                  <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <h3 className="mb-2 text-sm font-semibold text-slate-900">Interview Details</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <Input
                        label="Date"
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        leftIcon={<Calendar className="h-4 w-4 text-slate-400" />}
                      />
                      <Input
                        label="Time"
                        type="time"
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                      />
                    </div>
                    <Input
                      label="Location / Link"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Google Meet Link"
                      leftIcon={<MapPin className="h-4 w-4 text-slate-400" />}
                    />
                    <Input
                      label="Notes (Optional)"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Instructions for applicant..."
                    />
                  </div>
                )}

                <Input
                  label="Subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  isMandatory
                  placeholder="Enter email subject..."
                />

                <div className="flex-1">
                  <Input
                    variant="textarea"
                    label="Message"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={isInterview ? 8 : 12}
                    isMandatory
                    placeholder="Type your message here..."
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Use <strong>{`{name}`}</strong> for applicant name.
                    {isInterview && (
                      <span>
                        {" "}
                        Also available: <strong>{`{date}, {time}, {location}, {notes}`}</strong>
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex min-w-[320px] flex-1 flex-col gap-2">
                <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Live Preview
                </h3>
                <div className="h-full min-h-[400px] flex-1 overflow-hidden rounded-xl border border-slate-200 shadow-sm">
                  <EmailPreview subject={subject} message={getPreviewMessage()} />
                </div>
              </div>
            </div>
          )}
        </div>
        {!success && (
          <div className="flex justify-end gap-3 border-t border-gray-100 bg-gray-50 p-6">
            <Button variant="outlined" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button
              variant="accent"
              onClick={handleSend}
              isLoading={loading}
              rightIcon={<MailIcon className="h-4 w-4" />}
            >
              Send Email {isInterview && "& Update Interview"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
