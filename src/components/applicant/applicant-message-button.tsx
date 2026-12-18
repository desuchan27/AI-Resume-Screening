"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/buttons/button";
import { MailIcon, X, Calendar, MapPin } from "lucide-react";
import { Input } from "@/components/forms/input";
import { sendApplicantMessage } from "@/server/actions/email";
import { getInterviewByApplicationId, updateInterview, createInterview } from "@/server/interview";
import { EmailPreview } from "@/components/email/email-preview";
import type { ApplicationStatus } from "@/types/job";

interface ApplicantMessageButtonProps {
  applicantId: string;
  applicantEmail: string;
  applicantName: string;
  currentStatus: ApplicationStatus;
  jobTitle: string;
}

export function ApplicantMessageButton({
  applicantId,
  applicantEmail,
  applicantName,
  currentStatus,
  jobTitle,
}: ApplicantMessageButtonProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        rightIcon={<MailIcon />}
        variant="accent"
        onClick={() => setIsOpen(true)}
      >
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
}

async function fetchTemplateForStatus(status: ApplicationStatus) {
  try {
    const { getEmailTemplate } = await import("@/server/actions/email-templates");
    const result = await getEmailTemplate({ status });
    if (result.ok) {
        return {
            subject: result.data.subject,
            message: result.data.message
        };
    }
  } catch (e) {
      console.error("Failed to fetch template", e);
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
          if (isInterview) {
              try {
                  const result = await getInterviewByApplicationId({ applicationId: applicantId });
                  const interview = result.ok ? result.data : null;
                  if (interview) {
                      setInterviewId(interview.id);
                      if (interview.date) {
                          const interviewDate = new Date(interview.date);
                          // The date and time inputs work in local time.
                          const year = interviewDate.getFullYear();
                          const month = String(interviewDate.getMonth() + 1).padStart(2, '0');
                          const day = String(interviewDate.getDate()).padStart(2, '0');
                          setDate(`${year}-${month}-${day}`);
                          
                          const hours = interviewDate.getHours().toString().padStart(2, '0');
                          const minutes = interviewDate.getMinutes().toString().padStart(2, '0');
                          setTime(`${hours}:${minutes}`);
                      }
                      setLocation(interview.location || "");
                      setNotes(interview.notes || "");
                  }
              } catch (err) {
                  console.error("Failed to fetch interview details", err);
              }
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
  }, [currentStatus, applicantName, applicantId, isInterview, jobTitle]);

  const getPreviewMessage = () => {
    let msg = message;
    
    msg = msg.replace(/{jobTitle}/g, jobTitle);

    if (isInterview) {
        const dateObj = date ? new Date(date) : new Date();
        const dateStr = dateObj.toLocaleDateString("en-US", { 
            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' 
        });
        const timeStr = time ? new Date(`2000-01-01T${time}`).toLocaleTimeString("en-US", { 
            hour: '2-digit', minute: '2-digit' 
        }) : "[Time]";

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
             const updated = await updateInterview({ id: interviewId, date: interviewDate, location, notes });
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
                     message: finalMessage
                 }
             });
             if (!created.ok) throw new Error(created.message);
             emailSent = true;
         }
      }

      if (!emailSent) {
          const result = await sendApplicantMessage({ applicationId: applicantId, subject, message: finalMessage });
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
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 my-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <h2 className="text-xl font-bold text-slate-900">
             {isInterview ? "Schedule & Send Message" : "Send Message"}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors p-1 hover:bg-slate-100 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto max-h-[80vh]">
          {success ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-green-600">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                <MailIcon className="w-8 h-8" />
              </div>
              <p className="text-lg font-bold">Email sent {isInterview && "& Interview Updated"} successfully!</p>
              <p className="text-sm text-green-700 mt-2">The applicant will receive your message shortly.</p>
            </div>
          ) : (
            <div className="flex flex-col lg:flex-row gap-8">
               <div className="flex-1 flex flex-col gap-5 min-w-[320px]">
                  {error && (
                    <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm flex gap-2 items-start">
                       <span>{error}</span>
                    </div>
                  )}
                  
                  <div className="flex flex-col gap-2">
                     <label className="text-sm font-medium text-gray-700">To</label>
                     <div className="px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-600 text-sm font-mono">
                        {applicantEmail}
                     </div>
                  </div>

                  {isInterview && (
                      <div className="p-4 border border-slate-200 bg-slate-50 rounded-lg space-y-4">
                          <h3 className="text-sm font-semibold text-slate-900 mb-2">Interview Details</h3>
                          <div className="grid grid-cols-2 gap-4">
                              <Input
                                  label="Date"
                                  type="date"
                                  value={date}
                                  onChange={(e) => setDate(e.target.value)}
                                  leftIcon={<Calendar className="w-4 h-4 text-slate-400" />}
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
                              leftIcon={<MapPin className="w-4 h-4 text-slate-400" />}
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
                    <p className="text-xs text-slate-500 mt-1">
                        Use <strong>{`{name}`}</strong> for applicant name.
                        {isInterview && <span> Also available: <strong>{`{date}, {time}, {location}, {notes}`}</strong></span>}
                    </p>
                  </div>
               </div>
               <div className="flex-1 flex flex-col gap-2 min-w-[320px]">
                   <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Live Preview</h3>
                   <div className="flex-1 border border-slate-200 rounded-xl overflow-hidden shadow-sm h-full min-h-[400px]">
                       <EmailPreview 
                           subject={subject}
                           message={getPreviewMessage()}
                       />
                   </div>
               </div>
            </div>
          )}
        </div>
        {!success && (
          <div className="p-6 border-t border-gray-100 flex justify-end gap-3 bg-gray-50">
            <Button variant="outlined" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button 
              variant="accent" 
              onClick={handleSend} 
              isLoading={loading}
              rightIcon={<MailIcon className="w-4 h-4" />}
            >
              Send Email {isInterview && "& Update Interview"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
