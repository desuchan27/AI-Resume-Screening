"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/buttons/button";
import { MailIcon, X } from "lucide-react";
import { Input } from "@/components/forms/input";
import { sendApplicantEmail } from "@/server/actions/email";

interface ApplicantMessageButtonProps {
  applicantId: string;
  applicantEmail: string;
  applicantName: string;
  currentStatus: string;
}

export function ApplicantMessageButton({
  applicantEmail,
  applicantName,
  currentStatus,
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

      <MessageModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        applicantEmail={applicantEmail}
        applicantName={applicantName}
        currentStatus={currentStatus}
      />
    </>
  );
}

interface MessageModalProps {
  isOpen: boolean;
  onClose: () => void;
  applicantEmail: string;
  applicantName: string;
  currentStatus: string;
}

function MessageModal({
  isOpen,
  onClose,
  applicantEmail,
  applicantName,
  currentStatus,
}: MessageModalProps) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSuccess(false);
      setLoading(false);
      
      const { defaultSubject, defaultMessage } = getEmailTemplate(currentStatus, applicantName);
      setSubject(defaultSubject);
      setMessage(defaultMessage);
    }
  }, [isOpen, currentStatus, applicantName]);

  const handleSend = async () => {
    if (!subject.trim() || !message.trim()) {
      setError("Please fill in both subject and message.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await sendApplicantEmail(applicantEmail, subject, message);
      
      if (result.success) {
        setSuccess(true);
        setTimeout(() => {
          onClose();
        }, 1500);
      } else {
        setError(result.error || "Failed to send email.");
      }
    } catch (err) {
      setError("An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <h2 className="text-xl font-bold text-slate-900">Send Message</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors p-1 hover:bg-slate-100 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto">
          {success ? (
            <div className="flex flex-col items-center justify-center py-8 text-center text-green-600">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                <MailIcon className="w-8 h-8" />
              </div>
              <p className="text-lg font-bold">Email sent successfully!</p>
              <p className="text-sm text-green-700 mt-2">The applicant will receive your message shortly.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {error && (
                <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm flex gap-2 items-start">
                   {/* Error Icon could go here */}
                   <span>{error}</span>
                </div>
              )}
              
              <div className="flex flex-col gap-2">
                 <label className="text-sm font-medium text-gray-700">To</label>
                 <div className="px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-600 text-sm font-mono">
                    {applicantEmail}
                 </div>
              </div>
              
              <Input
                label="Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                isMandatory
                autoFocus
                placeholder="Enter email subject..."
              />
              
              <Input
                variant="textarea"
                label="Message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={12}
                isMandatory
                placeholder="Type your message here..."
              />
            </div>
          )}
        </div>

        {/* Footer */}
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
              Send Email
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// Template Helper
function getEmailTemplate(status: string, name: string) {
  let defaultSubject = "";
  let defaultMessage = "";

  switch (status) {
    case "QUALIFIED":
      defaultSubject = "Update on your Job Application - Qualified";
      defaultMessage = `Dear ${name},

We are pleased to inform you that your application has been reviewed, and you have met our initial qualifications!

We would like to proceed with your application. Our team will be in touch shortly with the next steps.

Best regards,
The Recruitment Team`;
      break;

    case "UNQUALIFIED":
      defaultSubject = "Update on your Job Application";
      defaultMessage = `Dear ${name},

Thank you for your interest in joining our team.

After careful review of your application, we regret to inform you that we will not be moving forward with your candidacy at this time.

We appreciate the time you took to apply and wish you the best in your job search.

Sincerely,
The Recruitment Team`;
      break;

    case "WAITLISTED":
      defaultSubject = "Update on your Job Application - Waitlisted";
      defaultMessage = `Dear ${name},

Thank you for your application.

We were impressed with your qualifications, but we are currently reviewing other candidates. We have placed your application on our waitlist and will contact you if a position becomes available that matches your skills.

Thank you for your patience.

Best regards,
The Recruitment Team`;
      break;
      
    case "INTERVIEW":
      defaultSubject = "Invitation to Interview";
      defaultMessage = `Dear ${name},

We are excited to invite you to an interview!

We were impressed by your application and would like to get to know you better. Please let us know your availability for the coming week.

We look forward to meeting you.

Best regards,
The Recruitment Team`;
      break;

    case "PENDING":
    default:
      defaultSubject = "Regarding your Job Application";
      defaultMessage = `Dear ${name},

`;
      break;
  }

  return { defaultSubject, defaultMessage };
}
