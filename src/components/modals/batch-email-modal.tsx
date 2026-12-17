"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Mail, X, Loader2, AlertTriangle } from "lucide-react";
import { ConfirmationModal } from "@/components/ui/confirmation-modal";
import { ApplicationStatusBadge } from "@/components/application/application-status-badge";
import { APPLICATION_STATUS_CONFIG } from "@/lib/application-status-config";
import { sendApplicantMessage } from "@/server/actions/email";
import Image from "next/image";
import type { ApplicationStatus } from "@/types/job";

type Applicant = {
  id: string;
  name: string;
  email: string;
  status: ApplicationStatus;
  image?: string | null;
};

interface TemplateState {
  subject: string;
  message: string;
}

interface BatchEmailModalProps {
  onClose: () => void;
  selectedApplicants: Applicant[];
  onSuccess?: () => void;
  jobTitle?: string;
}

// Mounted only while open. The selection is copied once: the table rebuilds its array on every render, and the
// selection can't change while the modal covers it.
export function BatchEmailModal({
  onClose,
  selectedApplicants: initialApplicants,
  onSuccess,
  jobTitle = "Job",
}: BatchEmailModalProps) {
  const [selectedApplicants] = useState(initialApplicants);
  const [templates, setTemplates] = useState<Record<string, TemplateState>>({});
  const [loading, setLoading] = useState(false);
  const [sendingProgress, setSendingProgress] = useState<{
    sent: number;
    total: number;
  } | null>(null);
  const [fetchingTemplates, setFetchingTemplates] = useState(true);
  const [showCancelAlert, setShowCancelAlert] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const abortRef = useRef(false);

  const groupedApplicants = selectedApplicants.reduce<Record<string, Applicant[]>>(
    (acc: Record<string, Applicant[]>, app: Applicant) => {
      if (!acc[app.status]) acc[app.status] = [];
      acc[app.status].push(app);
      return acc;
    },
    {},
  );

  const statuses = Object.keys(groupedApplicants) as ApplicationStatus[];
  const [activeStatus, setActiveStatus] = useState<ApplicationStatus | "">(statuses[0] ?? "");

  useEffect(() => {
    const statusesToLoad = [...new Set(selectedApplicants.map((applicant) => applicant.status))];
    if (statusesToLoad.length === 0) return;

    const fetchTemplates = async () => {
      const newTemplates: Record<string, TemplateState> = {};

      const { getEmailTemplate } = await import("@/server/actions/email-templates");

      await Promise.all(
        statusesToLoad.map(async (status) => {
          try {
            const result = await getEmailTemplate({ status });
            if (result.ok) {
              newTemplates[status] = {
                subject: result.data.subject,
                message: result.data.message,
              };
            } else {
              newTemplates[status] = {
                subject: "Update on your Job Application",
                message: "Dear {name},\n\n",
              };
            }

            newTemplates[status].subject = newTemplates[status].subject.replace(
              /{jobTitle}/g,
              jobTitle,
            );
            newTemplates[status].message = newTemplates[status].message.replace(
              /{jobTitle}/g,
              jobTitle,
            );
          } catch (e) {
            console.error(`Failed to fetch template for ${status}`, e);
            newTemplates[status] = { subject: "", message: "" };
          }
        }),
      );

      // With one recipient, {name} can be filled in already, so the draft shows the real text.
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
  }, [selectedApplicants, jobTitle]);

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
  };

  const handleSendBatch = async () => {
    setLoading(true);
    abortRef.current = false;
    let sentCount = 0;
    let failedCount = 0;
    const total = selectedApplicants.length;
    setSendingProgress({ sent: 0, total });

    try {
      for (const applicant of selectedApplicants) {
        if (abortRef.current) break;

        const template = templates[applicant.status];
        if (!template) continue;

        const subject = template.subject
          .replace(/{name}/g, applicant.name)
          .replace(/{jobTitle}/g, jobTitle);
        const message = template.message
          .replace(/{name}/g, applicant.name)
          .replace(/{jobTitle}/g, jobTitle);

        const result = await sendApplicantMessage({
          applicationId: applicant.id,
          subject,
          message,
        });
        if (!result.ok) failedCount++;

        sentCount++;
        setSendingProgress({ sent: sentCount, total });
      }

      if (failedCount > 0) {
        alert(`${failedCount} of ${sentCount} emails couldn't be sent. The others were sent.`);
      }

      if (abortRef.current) {
        setLoading(false);
        setSendingProgress(null);
        return;
      }

      // A short pause so the progress bar visibly reaches the end before the modal closes.
      setTimeout(() => {
        onClose();
        if (onSuccess) onSuccess();
        setLoading(false);
        setSendingProgress(null);
      }, 1000);
    } catch (error) {
      console.error("Batch send error:", error);
      alert("An error occurred during batch sending. Some emails may not have sent.");
      setLoading(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
        <div className="relative flex h-[80vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
          <div className="z-10 flex items-start justify-between border-b border-slate-200 bg-white p-[1rem]">
            <div>
              <h2 className="flex items-center text-[1rem] font-bold text-slate-900">
                Send Email{selectedApplicants.length !== 1 ? "s" : ""}
              </h2>
              <p className="text-[0.875rem] text-slate-500">
                Sending to{" "}
                <span className="font-semibold text-slate-900">{selectedApplicants.length}</span>{" "}
                applicant{selectedApplicants.length !== 1 ? "s" : ""}
              </p>
            </div>
            <button
              onClick={handleClose}
              className="rounded-full p-2 text-gray-400 transition-colors hover:bg-slate-100 hover:text-gray-600"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
            <div className="flex flex-1 flex-col gap-6 overflow-y-auto">
              {fetchingTemplates ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-400">
                  <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
                  <p>Loading templates...</p>
                </div>
              ) : sendingProgress ? (
                <div className="flex h-full flex-col items-center justify-center gap-6">
                  <div className="w-full max-w-md space-y-2">
                    <div className="flex justify-between text-sm font-medium text-slate-700">
                      <span>Sending emails...</span>
                      <span>
                        {Math.round((sendingProgress.sent / sendingProgress.total) * 100)}%
                      </span>
                    </div>
                    <div className="h-4 overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                      <div
                        className="h-full bg-blue-500 transition-all duration-300 ease-out"
                        style={{
                          width: `${(sendingProgress.sent / sendingProgress.total) * 100}%`,
                        }}
                      />
                    </div>
                    <p className="mt-2 text-center text-xs text-slate-500">
                      Do not close this window.
                    </p>
                    <div className="mt-4 flex justify-center">
                      <Button variant="outlined" size="sm" onClick={handleClose}>
                        Cancel Sending
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {activeStatus && templates[activeStatus] ? (
                    <div className="flex flex-1 flex-col gap-0">
                      <div className="border-b border-slate-200 p-[1rem]">
                        <div className="mb-3 flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-500">Editing for:</span>
                          <ApplicationStatusBadge status={activeStatus} />
                          <span className="ml-auto text-xs text-slate-400">
                            {groupedApplicants[activeStatus]?.length} recipient(s)
                          </span>
                        </div>
                        <div className="flex flex-row gap-[0.5rem] overflow-x-auto">
                          {groupedApplicants[activeStatus]?.map((applicant: Applicant) => (
                            <div
                              key={applicant.id}
                              className="flex items-center gap-2 rounded-full border border-slate-200 p-[0.5rem] text-xs transition-colors hover:border-slate-200"
                              title={`${applicant.name} (${applicant.email})`}
                            >
                              {applicant.image ? (
                                <Image
                                  src={applicant.image as string}
                                  alt={applicant.name}
                                  width={24}
                                  height={24}
                                  className="h-5 w-5 rounded-full object-cover"
                                />
                              ) : (
                                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-500 text-xs font-semibold text-white">
                                  {applicant.name.charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div className="flex min-w-0 flex-col">
                                <span className="truncate font-semibold text-slate-700">
                                  {`${applicant.name} (${applicant.email})`}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col space-y-4 p-[1rem]">
                        <div className="space-y-1">
                          <label className="text-sm font-medium text-slate-700">Subject</label>
                          <input
                            className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                            value={templates[activeStatus].subject}
                            onChange={(e) => handleInputChange("subject", e.target.value)}
                            placeholder="Subject..."
                          />
                        </div>
                        <div className="flex flex-1 flex-col space-y-1">
                          <div className="flex justify-between">
                            <label className="text-sm font-medium text-slate-700">Message</label>
                            {selectedApplicants.length > 1 && (
                              <span className="rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-600">
                                Use {"{name}"} placeholder
                              </span>
                            )}
                          </div>
                          <textarea
                            className="w-full flex-1 resize-none rounded-lg border border-slate-200 bg-white p-4 font-sans text-sm leading-relaxed transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                            value={templates[activeStatus].message}
                            onChange={(e) => handleInputChange("message", e.target.value)}
                            placeholder="Your message..."
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-full items-center justify-center text-slate-400">
                      Select a status group to edit template
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="flex w-full flex-col border-l border-slate-200 bg-white lg:w-80">
              <div className="border-b border-slate-200 p-4">
                <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                  Recipient Groups
                </h3>
              </div>
              <div className="flex-1 overflow-y-auto">
                {statuses.map((status) => {
                  const count = groupedApplicants[status].length;
                  const isActive = activeStatus === status;
                  const statusKey = status.toUpperCase() as keyof typeof APPLICATION_STATUS_CONFIG;
                  const statusBg = APPLICATION_STATUS_CONFIG[statusKey]?.bgColor || "bg-slate-300";
                  return (
                    <button
                      key={status}
                      onClick={() => !loading && setActiveStatus(status)}
                      disabled={loading}
                      className={`group flex w-full items-center border-b border-slate-200 text-left ${
                        isActive ? "bg-slate-100" : "hover:bg-slate-50"
                      } relative p-[1rem]`}
                    >
                      <span
                        className={`h-8 w-8 flex-shrink-0 rounded-full ${statusBg} mr-3 flex items-center justify-center text-xs font-bold text-white`}
                      >
                        {count}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold">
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
                              (remainingCount > 0 ? ` (+${remainingCount} more)` : "")
                            );
                          })()}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="border-t border-slate-200 bg-white p-4">
                <Button
                  variant="accent"
                  size="md"
                  className="w-full"
                  onClick={handleSendBatch}
                  isLoading={loading}
                  disabled={fetchingTemplates}
                  rightIcon={<Mail className="h-4 w-4" />}
                >
                  {loading ? "Sending..." : `Send ${selectedApplicants.length} Emails`}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
      {showCancelAlert && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/20 p-4 backdrop-blur-[2px]">
          <div className="animate-in fade-in zoom-in-95 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-2xl duration-200">
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Stop sending emails?</h3>
                <p className="mt-2 text-sm text-slate-500">
                  Emails are currently being sent.{" "}
                  {sendingProgress
                    ? `${sendingProgress.sent} of ${sendingProgress.total} sent.`
                    : ""}
                  <br />
                  Stopping now will prevent the remaining emails from being sent.
                </p>
              </div>
              <div className="mt-2 flex w-full gap-3">
                <Button
                  variant="outlined"
                  className="flex-1"
                  onClick={() => setShowCancelAlert(false)}
                >
                  Continue
                </Button>
                <Button variant="destructive" className="flex-1" onClick={confirmStopSending}>
                  Stop Sending
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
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
