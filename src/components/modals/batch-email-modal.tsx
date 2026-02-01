"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/buttons/button";
import { Input } from "@/components/forms/input";
import { Mail, Check, X, AlertCircle, Edit2, ChevronRight, Loader2 } from "lucide-react";
import { ApplicationStatusBadge } from "@/components/ui/application-status-badge";
import { sendApplicantEmail } from "@/server/actions/email";

// Valid status types from our system
type ApplicationStatus = "PENDING" | "QUALIFIED" | "UNQUALIFIED" | "WAITLISTED" | "INTERVIEW";

type Applicant = {
  id: string;
  name: string;
  email: string;
  status: string; // Using string type to match what's passed from table, but functionally ApplicationStatus
};

interface BatchEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedApplicants: Applicant[];
  onSuccess?: () => void;
}

// Template structure
interface TemplateState {
    subject: string;
    message: string;
}

export function BatchEmailModal({
  isOpen,
  onClose,
  selectedApplicants,
  onSuccess
}: BatchEmailModalProps) {
  // State
  const [activeStatus, setActiveStatus] = useState<string>("");
  const [templates, setTemplates] = useState<Record<string, TemplateState>>({});
  const [loading, setLoading] = useState(false);
  const [sendingProgress, setSendingProgress] = useState<{ sent: number; total: number } | null>(null);
  const [fetchingTemplates, setFetchingTemplates] = useState(true);

  // Group applicants by status
  const groupedApplicants = selectedApplicants.reduce((acc, app) => {
      if (!acc[app.status]) acc[app.status] = [];
      acc[app.status].push(app);
      return acc;
  }, {} as Record<string, Applicant[]>);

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
             const { getEmailTemplate } = await import("@/server/actions/email-templates");

             await Promise.all(statuses.map(async (status) => {
                 try {
                     // eslint-disable-next-line @typescript-eslint/no-explicit-any
                     const result = await getEmailTemplate(status as any);
                     if (result.success && result.template) {
                         newTemplates[status] = {
                             subject: result.template.subject,
                             message: result.template.message
                         };
                     } else {
                         // Fallback default
                         newTemplates[status] = {
                             subject: "Update on your Job Application",
                             message: "Dear {name},\n\n"
                         };
                     }
                 } catch (e) {
                     console.error(`Failed to fetch template for ${status}`, e);
                     newTemplates[status] = { subject: "", message: "" };
                 }
             }));

             // PRE-FILL SINGLE APPLICANT HANDLING
             // If we have exactly 1 applicant TOTAL, we can pre-fill their name immediately
             if (selectedApplicants.length === 1) {
                 const applicant = selectedApplicants[0];
                 const status = applicant.status;
                 if (newTemplates[status]) {
                     newTemplates[status].message = newTemplates[status].message.replace(/{name}/g, applicant.name);
                     newTemplates[status].subject = newTemplates[status].subject.replace(/{name}/g, applicant.name);
                 }
             }

             setTemplates(newTemplates);
             setFetchingTemplates(false);
        };

        fetchTemplates();
        setSendingProgress(null);
    }
  }, [isOpen, selectedApplicants.length]); // specialized dep array to avoid infinite loops if objects change refs

  const handleInputChange = (field: "subject" | "message", value: string) => {
      setTemplates(prev => ({
          ...prev,
          [activeStatus]: {
              ...prev[activeStatus],
              [field]: value
          }
      }));
  };

  const handleSendBatch = async () => {
    setLoading(true);
    let sentCount = 0;
    const total = selectedApplicants.length;
    setSendingProgress({ sent: 0, total });

    // Process sequentially or in small parallel batches to be nice to API
    // We'll do sequential for simplicity and progress tracking

    try {
        for (const applicant of selectedApplicants) {
            const template = templates[applicant.status];
            if (!template) continue;

            const subject = template.subject.replace(/{name}/g, applicant.name);
            const message = template.message.replace(/{name}/g, applicant.name);

            await sendApplicantEmail(applicant.email, subject, message);
            
            sentCount++;
            setSendingProgress({ sent: sentCount, total });
        }

        // Delay close slightly so user sees 100%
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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl h-[80vh] flex flex-col animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-white z-10">
          <div>
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <Mail className="text-blue-600" />
                  Batch Email Sending
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                  Sending to <span className="font-semibold text-slate-900">{selectedApplicants.length}</span> applicant{selectedApplicants.length !== 1 ? 's' : ''}
              </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors p-2 hover:bg-slate-100 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
            
            {/* Left: Editor (Flexible) */}
            <div className="flex-1 p-6 overflow-y-auto border-r border-slate-100 flex flex-col gap-6 bg-slate-50/30">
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
                                 <span>{Math.round((sendingProgress.sent / sendingProgress.total) * 100)}%</span>
                             </div>
                             <div className="h-4 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                                 <div 
                                    className="h-full bg-blue-500 transition-all duration-300 ease-out"
                                    style={{ width: `${(sendingProgress.sent / sendingProgress.total) * 100}%` }}
                                 />
                             </div>
                             <p className="text-center text-xs text-slate-500 mt-2">
                                 Do not close this window.
                             </p>
                        </div>
                    </div>
                ) : (
                    <>
                         {activeStatus && templates[activeStatus] ? (
                             <div className="bg-white border boundary-slate-200 rounded-xl p-6 shadow-sm flex-1 flex flex-col gap-4 animate-in fade-in slide-in-from-left-4 duration-300 key={activeStatus}">
                                <div className="flex items-center gap-2 pb-2 border-b border-slate-100 mb-2">
                                    <span className="text-sm font-medium text-slate-500">Editing for:</span>
                                    <ApplicationStatusBadge status={activeStatus as any} />
                                    <span className="text-xs text-slate-400 ml-auto">
                                        {groupedApplicants[activeStatus]?.length} recipient(s)
                                    </span>
                                </div>
                                
                                <div className="space-y-4 flex-1 flex flex-col">
                                    <div className="space-y-1">
                                         <label className="text-sm font-medium text-slate-700">Subject</label>
                                         <input 
                                             className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                                             value={templates[activeStatus].subject}
                                             onChange={(e) => handleInputChange("subject", e.target.value)}
                                             placeholder="Subject..."
                                         />
                                    </div>
                                    <div className="space-y-1 flex-1 flex flex-col">
                                         <div className="flex justify-between">
                                            <label className="text-sm font-medium text-slate-700">Message</label>
                                            {selectedApplicants.length > 1 && (
                                                <span className="text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                                                    Use {"{name}"} placeholder
                                                </span>
                                            )}
                                         </div>
                                         <textarea 
                                             className="w-full flex-1 p-4 bg-white border border-slate-200 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-sans leading-relaxed"
                                             value={templates[activeStatus].message}
                                             onChange={(e) => handleInputChange("message", e.target.value)}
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
                <div className="p-4 bg-slate-50 border-b border-slate-200">
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                        Recipient Groups
                    </h3>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                    {statuses.map(status => {
                        const count = groupedApplicants[status].length;
                        const isActive = activeStatus === status;
                        
                        return (
                            <button
                                key={status}
                                onClick={() => !loading && setActiveStatus(status)}
                                disabled={loading}
                                className={`w-full flex items-center justify-between p-3 rounded-lg text-left transition-all ${
                                    isActive 
                                        ? "bg-blue-50 border-blue-200 ring-1 ring-blue-200 shadow-sm"
                                        : "hover:bg-slate-50 border border-transparent"
                                }`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="relative">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                                            isActive ? "bg-blue-200 text-blue-700" : "bg-slate-100 text-slate-500"
                                        }`}>
                                            {count}
                                        </div>
                                        {isActive && <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-blue-500 border-2 border-white rounded-full" />}
                                    </div>
                                    <div>
                                        <p className={`text-sm font-semibold ${isActive ? "text-blue-900" : "text-slate-700"}`}>
                                            {status.charAt(0) + status.slice(1).toLowerCase()}
                                        </p>
                                        <p className="text-xs text-slate-400 truncate max-w-[120px]">
                                            {groupedApplicants[status].map(a => a.name.split(' ')[0]).join(', ')}
                                        </p>
                                    </div>
                                </div>
                                {isActive && <ChevronRight className="w-4 h-4 text-blue-400" />}
                            </button>
                        );
                    })}
                </div>
                
                {/* Send Button Area */}
                <div className="p-4 border-t border-slate-100 bg-white">
                     <Button 
                        variant="accent" 
                        size="lg"
                        className="w-full"
                        onClick={handleSendBatch}
                        isLoading={loading}
                        disabled={fetchingTemplates}
                        rightIcon={<Mail className="w-4 h-4" />}
                    >
                        {loading ? "Sending..." : `Send ${selectedApplicants.length} Emails`}
                    </Button>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
}
