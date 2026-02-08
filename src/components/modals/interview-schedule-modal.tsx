import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Calendar, MapPin, AlignLeft, Check, ChevronDown, ChevronUp, Mail } from "lucide-react";
import { createInterview, updateInterview } from "@/server/interview";
import { ApplicationStatus } from "@/lib/application-status-config";
import { Input } from "@/components/forms/input";
import { Button } from "@/components/buttons/button";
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

  // Email Preview State
  const [showEmailPreview, setShowEmailPreview] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [originalTemplate, setOriginalTemplate] = useState({ subject: "", message: "" });
  const [isLoadingTemplate, setIsLoadingTemplate] = useState(false);

  // Fetch template on open (only if creating new or if we want to allow re-sending update email? 
  // For now, let's assume we allow sending email on create and maybe update if desired.
  // The user request specifically mentioned "sending messages", implying the creation flow primarily.)
  useEffect(() => {
    if (isOpen) {
      const fetchTemplate = async () => {
        setIsLoadingTemplate(true);
        const { template } = await getEmailTemplate("INTERVIEW");
        if (template) {
          setOriginalTemplate({ subject: template.subject, message: template.message });
          // Initialize editable fields with template defaults
          setEmailSubject(template.subject);
          setEmailMessage(template.message);
        }
        setIsLoadingTemplate(false);
      };
      
      fetchTemplate();
    }
  }, [isOpen]);

  // Generate preview content based on current inputs
  const getPreviewMessage = () => {
    let msg = emailMessage || originalTemplate.message;
    
    // Format date/time for preview
    const dateObj = date ? new Date(date) : new Date();
    const dateStr = dateObj.toLocaleDateString("en-US", { 
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' 
    });
    const timeStr = time ? new Date(`2000-01-01T${time}`).toLocaleTimeString("en-US", { 
        hour: '2-digit', minute: '2-digit' 
    }) : "[Time]";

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
      
      const emailData = showEmailPreview ? {
          subject: emailSubject,
          message: emailMessage, // Note: We pass the RAW message with placeholders needed by server? 
          // ACTUALLY: The server action usually handles placeholder replacement.
          // IF we allow the user to EDIT the text, they might have removed placeholders or typed static text.
          // Strategy: Pass the fully formulated message?
          // The server action currently does placeholder replacement on the TEMPLATE.
          // If we pass custom message, we probably want to send the FINAL message from here OR 
          // we pass the message with placeholders preserved if the user didn't touch them.
          // BUT: The user sees the PREVIEW with replacements.
          // BETTER APPROACH: The user edits the TEMPLATE (with placeholders) but sees the PREVIEW.
          // If they type static text "Monday at 10am", that's fine too.
          // Let's rely on the server to replace placeholders if they exist.
      } : undefined;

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
            // Pass email data
            emailData: showEmailPreview ? {
                subject: emailSubject,
                message: emailMessage
            } : undefined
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
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
      <div 
        className={`bg-white rounded-xl shadow-xl w-full ${showEmailPreview ? 'max-w-4xl' : 'max-w-md'} transition-all duration-300 overflow-hidden animate-in fade-in zoom-in-95`}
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

        <div className="flex flex-col md:flex-row">
            {/* Form Side */}
            <form onSubmit={handleSubmit} className="p-6 space-y-4 flex-1 min-w-[320px]">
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

            {/* Email Toggle */}
            {!existingInterview && (
                <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                    <button
                        type="button"
                        onClick={() => setShowEmailPreview(!showEmailPreview)}
                        className="flex items-center justify-between w-full text-sm font-medium text-slate-700"
                    >
                        <div className="flex items-center gap-2">
                            <Mail className="w-4 h-4 text-slate-500" />
                            <span>Notify Applicant via Email</span>
                        </div>
                        {showEmailPreview ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    
                    {showEmailPreview && (
                         <div className="mt-3 text-xs text-slate-500">
                            Customize the email notification before sending. Required details are pre-filled.
                         </div>
                    )}
                </div>
            )}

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
                    {existingInterview ? "Save Changes" : showEmailPreview ? "Schedule & Send" : "Schedule Interview"}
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
            
            {!existingInterview && !showEmailPreview && (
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

            {/* Preview Side */}
            {showEmailPreview && (
                <div className="border-t md:border-t-0 md:border-l border-slate-200 p-6 flex-1 bg-slate-50 flex flex-col gap-4 min-w-[400px]">
                    <h3 className="text-sm font-semibold text-slate-900">Email Configuration</h3>
                    
                    <Input
                        label="Subject Line"
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                    />
                    
                    <div className="flex-1 flex flex-col gap-2 min-h-[300px]">
                        <label className="text-sm font-medium text-slate-700">Message & Preview</label>
                         <div className="flex-1 border border-slate-200 rounded-lg overflow-hidden bg-white">
                             {/* Tabs like switcher for Edit vs Preview could go here, but split view is handled by just editing raw text and seeing preview?
                                 Or just show the preview and assume 'edit' means editing the variables in the form?
                                 User request: "preview to modal... especially modifiable interview date".
                                 So they likely want to edit the TEXT of the email.
                              */}
                               <textarea 
                                    className="w-full p-3 text-sm h-[120px] border-b border-slate-200 resize-none focus:outline-none focus:bg-slate-50"
                                    value={emailMessage}
                                    onChange={(e) => setEmailMessage(e.target.value)}
                                    placeholder="Email message..."
                               />
                               <div className="h-[300px] bg-slate-100 p-2 overflow-y-auto">
                                    <div className="text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider text-center">Live Preview</div>
                                    <div className="h-full">
                                        <EmailPreview 
                                            subject={emailSubject}
                                            message={getPreviewMessage()}
                                        />
                                    </div>
                               </div>
                         </div>
                         <p className="text-xs text-slate-500">
                            Available variables: <strong>{`{name}, {date}, {time}, {location}, {notes}`}</strong>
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
