"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/buttons/button";
import { Input } from "@/components/forms/input";
import {
  Mail,
  Check,
  X,
  AlertCircle,
  Edit2,
  ChevronRight,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { ConfirmationModal } from "@/components/ui/confirmation-modal";
import { ApplicationStatusBadge } from "@/components/ui/application-status-badge";
import { APPLICATION_STATUS_CONFIG } from "@/lib/application-status-config";
import { sendApplicantEmail } from "@/server/actions/email";
import Image from "next/image";

// Valid status types from our system
type ApplicationStatus =
  | "PENDING"
  | "QUALIFIED"
  | "UNQUALIFIED"
  | "WAITLISTED"
  | "INTERVIEW";

type Applicant = {
  id: string;
  name: string;
  email: string;
  status: string; // Using string type to match what's passed from table, but functionally ApplicationStatus
  image?: string | null; // Add optional image field for profile pictures, allowing null
};

interface TemplateState {
  subject: string;
  message: string;
}

interface BatchEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedApplicants: Applicant[];
  onSuccess?: () => void;
  jobTitle?: string;
}

export function BatchEmailModal({
  isOpen,
  onClose,
  selectedApplicants,
  onSuccess,
  jobTitle = "Job",
}: BatchEmailModalProps) {
  // State
  const [activeStatus, setActiveStatus] = useState<string>("");
  const [templates, setTemplates] = useState<Record<string, TemplateState>>({});
  const [loading, setLoading] = useState(false);
  const [sendingProgress, setSendingProgress] = useState<{
    sent: number;
    total: number;
  } | null>(null);
  const [fetchingTemplates, setFetchingTemplates] = useState(true);
  const [showCancelAlert, setShowCancelAlert] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  // Abort control
  const abortRef = useRef(false);

  // Group applicants by status
  const groupedApplicants = selectedApplicants.reduce<
    Record<string, Applicant[]>
  >((acc: Record<string, Applicant[]>, app: Applicant) => {
    if (!acc[app.status]) acc[app.status] = [];
    acc[app.status].push(app);
    return acc;
  }, {});

  const statuses = Object.keys(groupedApplicants);

  // Fetch templates on mount (or when selection changes)
  useEffect(() => {
    if (isOpen && statuses.length > 0) {
      setFetchingTemplates(true);
      // Initialize active status if not set
      if (!activeStatus || !statuses.includes(activeStatus)) {
        setActiveStatus(statuses[0]);
      }

      const fetchTemplates = async () => {
        const newTemplates: Record<string, TemplateState> = {};

        // Dynamic import to avoid server-side issues if any, though likely fine as client comp
        const { getEmailTemplate } =
          await import("@/server/actions/email-templates");

        await Promise.all(
          statuses.map(async (status) => {
            try {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const result = await getEmailTemplate(status as any);
              if (result.success && result.template) {
                newTemplates[status] = {
                  subject: result.template.subject,
                  message: result.template.message,
                };
              } else {
                // Fallback default
                newTemplates[status] = {
                  subject: "Update on your Job Application",
                  message: "Dear {name},\n\n",
                };
              }
              
              // NEW: Replace {jobTitle} immediately in the template draft
              newTemplates[status].subject = newTemplates[status].subject.replace(/{jobTitle}/g, jobTitle);
              newTemplates[status].message = newTemplates[status].message.replace(/{jobTitle}/g, jobTitle);

            } catch (e) {
              console.error(`Failed to fetch template for ${status}`, e);
              newTemplates[status] = { subject: "", message: "" };
            }
          }),
        );

        // PRE-FILL SINGLE APPLICANT HANDLING
        // If we have exactly 1 applicant TOTAL, we can pre-fill their name immediately
        if (selectedApplicants.length === 1) {
          const applicant = selectedApplicants[0];
          const status = applicant.status;
          if (newTemplates[status]) {
            newTemplates[status].message = newTemplates[status].message.replace(
              /{name}/g,
              applicant.name,
            );
            newTemplates[status].subject = newTemplates[status].subject.replace(
              /{name}/g,
              applicant.name,
            );
          }
        }

        setTemplates(newTemplates);
        setFetchingTemplates(false);
      };

      fetchTemplates();
      setSendingProgress(null);
      setShowCancelAlert(false);
      abortRef.current = false;
    }
  }, [isOpen, selectedApplicants.length]); // specialized dep array to avoid infinite loops if objects change refs

  const handleInputChange = (field: "subject" | "message", value: string) => {
    setTemplates((prev) => ({
      ...prev,
      [activeStatus]: {
        ...prev[activeStatus],
        [field]: value,
      },
    }));
  };

  const handleClose = () => {
    if (loading) {
      setShowCancelAlert(true);
    } else {
      setShowCloseConfirm(true);
    }
  };

  const handleConfirmClose = () => {
    setShowCloseConfirm(false);
    onClose();
  };

  const handleCancelClose = () => {
    setShowCloseConfirm(false);
  };

  const confirmStopSending = () => {
    abortRef.current = true;
    setShowCancelAlert(false);
    // We don't close immediately here, the loop will detect abort -> break -> cleanup -> close
    // Or we can force state update if loop is stuck awaiting, but loop checks ref.
  };

  const handleSendBatch = async () => {
    setLoading(true);
    abortRef.current = false;
    let sentCount = 0;
    const total = selectedApplicants.length;
    setSendingProgress({ sent: 0, total });

    try {
      for (const applicant of selectedApplicants) {
        if (abortRef.current) {
          console.log("Batch sending aborted by user.");
          break;
        }

        const template = templates[applicant.status];
        if (!template) continue;

        // {jobTitle} should be already replaced in the draft, but we run it again just in case
        let subject = template.subject.replace(/{name}/g, applicant.name);
        subject = subject.replace(/{jobTitle}/g, jobTitle);

        let message = template.message.replace(/{name}/g, applicant.name);
        message = message.replace(/{jobTitle}/g, jobTitle);

        await sendApplicantEmail(applicant.email, subject, message);

        sentCount++;
        setSendingProgress({ sent: sentCount, total });
      }

      // Delay close slightly so user sees 100% or final state
      if (!abortRef.current) {
        setTimeout(() => {
          onClose();
          if (onSuccess) onSuccess();
          setLoading(false);
          setSendingProgress(null);
        }, 1000);
      } else {
        // Aborted
        setLoading(false);
        setSendingProgress(null);
        // Optional: Show "Sending Cancelled" feedback or just stay on modal?
        // Usually if I cancel, I might want to see where I left off or just close.
        // For now let's just stop the spinner.
        // But if user confirmed "Stop Sending", they likely want to close or fix something.
        // Let's keep modal open so they can decide what to do (e.g. close manually).
      }
    } catch (error) {
      console.error("Batch send error:", error);
      alert(
        "An error occurred during batch sending. Some emails may not have sent.",
      );
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
        <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl h-[80vh] flex flex-col overflow-hidden relative">
          {/* Header */}
          <div className="flex items-start justify-between p-[1rem] border-b border-slate-200 bg-white z-10">
            <div>
              <h2 className="text-[1rem] font-bold text-slate-900 flex items-center">
                Send Email{selectedApplicants.length !== 1 ? "s" : ""}
              </h2>
              <p className="text-[0.875rem] text-slate-500">
                Sending to{" "}
                <span className="font-semibold text-slate-900">
                  {selectedApplicants.length}
                </span>{" "}
                applicant{selectedApplicants.length !== 1 ? "s" : ""}
              </p>
            </div>
            <button
              onClick={handleClose}
              className="text-gray-400 hover:text-gray-600 transition-colors p-2 hover:bg-slate-100 rounded-full"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Content Body */}
          <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
            {/* Left: Editor (Flexible) */}
            <div className="flex-1 overflow-y-auto flex flex-col gap-6">
              {fetchingTemplates ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                  <p>Loading templates...</p>
                </div>
              ) : sendingProgress ? (
                <div className="h-full flex flex-col items-center justify-center gap-6">
                  <div className="w-full max-w-md space-y-2">
                    <div className="flex justify-between text-sm font-medium text-slate-700">
                      <span>Sending emails...</span>
                      <span>
                        {Math.round(
                          (sendingProgress.sent / sendingProgress.total) * 100,
                        )}
                        %
                      </span>
                    </div>
                    <div className="h-4 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                      <div
                        className="h-full bg-blue-500 transition-all duration-300 ease-out"
                        style={{
                          width: `${(sendingProgress.sent / sendingProgress.total) * 100}%`,
                        }}
                      />
                    </div>
                    <p className="text-center text-xs text-slate-500 mt-2">
                      Do not close this window.
                    </p>
                    <div className="flex justify-center mt-4">
                      <Button
                        variant="outlined"
                        size="sm"
                        onClick={handleClose}
                      >
                        Cancel Sending
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {activeStatus && templates[activeStatus] ? (
                    <div className="flex-1 flex flex-col gap-0">
                      <div className="p-[1rem] border-b border-slate-200">
                        <div className="flex items-center gap-2 mb-3">
                          <span className="text-sm font-medium text-slate-500">
                            Editing for:
                          </span>
                          <ApplicationStatusBadge
                            status={activeStatus as any}
                          />
                          <span className="text-xs text-slate-400 ml-auto">
                            {groupedApplicants[activeStatus]?.length}{" "}
                            recipient(s)
                          </span>
                        </div>

                        {/* Gmail-style recipient badges */}
                        <div className="flex flex-row overflow-x-auto gap-[0.5rem]">
                          {groupedApplicants[activeStatus]?.map(
                            (applicant: Applicant) => (
                              <div
                                key={applicant.id}
                                className="flex items-center gap-2 border border-slate-200 hover:border-slate-200 rounded-full p-[0.5rem] text-xs transition-colors"
                                title={`${applicant.name} (${applicant.email})`}
                              >
                                {/* Avatar */}
                                {applicant.image ? (
                                  <Image
                                    src={applicant.image as string}
                                    alt={applicant.name}
                                    width={24}
                                    height={24}
                                    className="w-5 h-5 rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center text-white text-xs font-semibold">
                                    {applicant.name.charAt(0).toUpperCase()} 
                                  </div>
                                )}

                                {/* Name */}
                                <div className="flex flex-col min-w-0">
                                  <span className="text-slate-700 font-semibold truncate">
                                    {`${applicant.name} (${applicant.email})`}
                                  </span>
                                </div>
                              </div>
                            ),
                          )}
                        </div>
                      </div>

                      <div className="p-[1rem] space-y-4 flex-1 flex flex-col">
                        <div className="space-y-1">
                          <label className="text-sm font-medium text-slate-700">
                            Subject
                          </label>
                          <input
                            className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                            value={templates[activeStatus].subject}
                            onChange={(e) =>
                              handleInputChange("subject", e.target.value)
                            }
                            placeholder="Subject..."
                          />
                        </div>
                        <div className="space-y-1 flex-1 flex flex-col">
                          <div className="flex justify-between">
                            <label className="text-sm font-medium text-slate-700">
                              Message
                            </label>
                            {selectedApplicants.length > 1 && (
                              <span className="text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                                Use {"{name}"} placeholder
                              </span>
                            )}
                          </div>
                          <textarea
                            className="w-full flex-1 p-4 bg-white border border-slate-200 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-sans leading-relaxed"
                            value={templates[activeStatus].message}
                            onChange={(e) =>
                              handleInputChange("message", e.target.value)
                            }
                            placeholder="Your message..."
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-400">
                      Select a status group to edit template
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Right: Sidebar (Select groups) */}
            <div className="w-full lg:w-80 bg-white border-l border-slate-200 flex flex-col">
              <div className="p-4 border-b border-slate-200">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Recipient Groups
                </h3>
              </div>
              <div className="flex-1 overflow-y-auto">
                {statuses.map((status) => {
                  const count = groupedApplicants[status].length;
                  const isActive = activeStatus === status;
                  // Use shared config for status color
                  const statusKey =
                    status.toUpperCase() as keyof typeof APPLICATION_STATUS_CONFIG;
                  const statusBg =
                    APPLICATION_STATUS_CONFIG[statusKey]?.bgColor ||
                    "bg-slate-300";
                  return (
                    <button
                      key={status}
                      onClick={() => !loading && setActiveStatus(status)}
                      disabled={loading}
                      className={`w-full flex items-center text-left group border-b border-slate-200
                                                            ${
                                                              isActive
                                                                ? " bg-slate-100"
                                                                : "hover:bg-slate-50"
                                                            }
                                                            p-[1rem] relative`}
                    >
                      {/* Badge with count inside colored circle (Facebook style) */}
                      <span
                        className={`flex-shrink-0 w-8 h-8 rounded-full ${statusBg} flex items-center justify-center text-white text-xs font-bold mr-3`}
                      >
                        {count}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold truncate">
                            {status.charAt(0) + status.slice(1).toLowerCase()}
                          </span>
                        </div>
                        <p
                          className="text-xs text-slate-400"
                          title={groupedApplicants[status]
                            .map((a: Applicant) => `${a.name} (${a.email})`)
                            .join(", ")}
                        >
                          {(() => {
                            const firstNames = groupedApplicants[status].map(
                              (a: Applicant) => a.name.split(" ")[0],
                            );
                            const displayNames = firstNames.slice(0, 3);
                            const remainingCount = firstNames.length - 3;
                            return (
                              displayNames.join(", ") +
                              (remainingCount > 0
                                ? ` (+${remainingCount} more)`
                                : "")
                            );
                          })()}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Send Button Area */}
              <div className="p-4 border-t border-slate-200 bg-white">
                <Button
                  variant="accent"
                  size="md"
                  className="w-full"
                  onClick={handleSendBatch}
                  isLoading={loading}
                  disabled={fetchingTemplates}
                  rightIcon={<Mail className="w-4 h-4" />}
                >
                  {loading
                    ? "Sending..."
                    : `Send ${selectedApplicants.length} Emails`}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interruption Alert Modal */}
      {showCancelAlert && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/20 backdrop-blur-[2px]">
          <div className="bg-white rounded-xl shadow-2xl p-6 max-w-sm w-full animate-in fade-in zoom-in-95 duration-200 border border-slate-200">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Stop sending emails?
                </h3>
                <p className="text-sm text-slate-500 mt-2">
                  Emails are currently being sent.{" "}
                  {sendingProgress
                    ? `${sendingProgress.sent} of ${sendingProgress.total} sent.`
                    : ""}
                  <br />
                  Stopping now will prevent the remaining emails from being
                  sent.
                </p>
              </div>
              <div className="flex gap-3 w-full mt-2">
                <Button
                  variant="outlined"
                  className="flex-1"
                  onClick={() => setShowCancelAlert(false)}
                >
                  Continue
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1"
                  onClick={confirmStopSending}
                >
                  Stop Sending
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Close Confirmation Modal */}
      <ConfirmationModal
        isOpen={showCloseConfirm}
        onClose={handleCancelClose}
        onConfirm={handleConfirmClose}
        title="Close Batch Email Modal?"
        description="Are you sure you want to close this window? Any unsent changes will be lost."
        confirmText="Close"
        cancelText="Cancel"
        variant="warning"
      />
    </>
  );
}
