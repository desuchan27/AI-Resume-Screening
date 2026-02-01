"use client";

import { useState } from "react";
import { Button } from "@/components/buttons/button";
import { Input } from "@/components/forms/input";
import { Mail, Check, AlertCircle, Clock, ChevronDown, ChevronUp } from "lucide-react";
import { sendApplicantEmail } from "@/server/actions/email";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type EmailLog = any;

interface ApplicantEmailViewProps {
  applicantEmail: string;
  applicantName: string;
  initialLogs?: EmailLog[];
}

export function ApplicantEmailView({ applicantEmail, applicantName, initialLogs = [] }: ApplicantEmailViewProps) {
  const [subject, setSubject] = useState(`Message for ${applicantName}`);
  const [message, setMessage] = useState(`Dear ${applicantName},\n\n`);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Local state for logs to add new ones instantly
  const [logs, setLogs] = useState<EmailLog[]>(initialLogs);
  
  // Expanded state for email logs
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const handleSend = async () => {
    if (!subject.trim() || !message.trim()) {
      setError("Please fill in both subject and message.");
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const result = await sendApplicantEmail(applicantEmail, subject, message);
      
      if (result.success) {
        setSuccess(true);
        // Add new log optimistic update (or from server result if we returned it)
        const newLog = {
            id: "temp-" + Date.now(),
            recipientEmail: applicantEmail,
            subject: subject,
            message: message,
            status: "SENT",
            sentAt: new Date().toISOString()
        };
        setLogs([newLog, ...logs]);
      } else {
        setError(result.error || "Failed to send email");
      }
    } catch (err) {
      console.error("Failed to send email:", err);
      setError("An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSuccess(false);
    setSubject(`Message for ${applicantName}`);
    setMessage(`Dear ${applicantName},\n\n`);
  };

  const toggleLog = (id: string) => {
    if (expandedLogId === id) {
        setExpandedLogId(null);
    } else {
        setExpandedLogId(id);
    }
  };

  return (
    <div className="flex flex-col gap-8 h-full">
        {/* Compose Section */}
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden flex flex-col">
            {success ? (
                <div className="p-8 flex flex-col items-center justify-center text-center gap-4 animate-in fade-in duration-300">
                    <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center">
                    <Check className="w-8 h-8" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-900">Email Sent Successfully!</h3>
                    <p className="text-slate-500 max-w-sm">
                    Your message has been sent to {applicantName} ({applicantEmail}).
                    </p>
                    <Button variant="outlined" onClick={resetForm}>
                    Send Another Email
                    </Button>
                </div>
            ) : (
                <>
                {/* Header removed per user request */}

                <div className="p-6 flex flex-col gap-6">
                    <div className="space-y-4">
                        <Input 
                            label="Subject"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="Email subject..."
                            disabled={loading}
                        />
                        
                        <div>
                            <label className="text-sm font-medium text-slate-700 mb-1.5 block">Message</label>
                            <textarea 
                                className="w-full p-4 bg-white border border-slate-200 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-sans leading-relaxed min-h-[200px]"
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                placeholder="Write your message here..."
                                disabled={loading}
                            />
                        </div>
                    </div>

                    {error && (
                    <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg flex items-center gap-2">
                        <AlertCircle className="w-4 h-4" />
                        {error}
                    </div>
                    )}

                    <div className="flex justify-end pt-2">
                    <Button 
                        variant="accent" 
                        onClick={handleSend}
                        isLoading={loading}
                        rightIcon={<Mail className="w-4 h-4" />}
                        size="lg"
                        className="min-w-[150px]"
                    >
                        {loading ? "Sending..." : "Send Email"}
                    </Button>
                    </div>
                </div>
                </>
            )}
        </div>

        {/* History Section using a table-like structure or expandable cards */}
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden flex flex-col flex-1">
            <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Clock className="text-slate-500 w-5 h-5" />
                Email History
                </h2>
                <span className="text-xs font-medium px-2 py-1 bg-slate-200 text-slate-600 rounded-full">
                    {logs.length} Sent
                </span>
            </div>
            
            <div className="divide-y divide-slate-100 overflow-y-auto max-h-[600px]">
                {logs.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 italic">
                        No emails sent yet.
                    </div>
                ) : (
                    logs.map((log) => (
                        <div key={log.id} className="group transition-colors hover:bg-slate-50">
                            <div 
                                className="p-4 cursor-pointer flex items-center justify-between"
                                onClick={() => toggleLog(log.id)}
                            >
                                <div className="flex-1 min-w-0 pr-4">
                                    <div className="flex items-center justify-between mb-1">
                                        <h4 className="text-sm font-semibold text-slate-900 truncate pr-2">
                                            {log.subject}
                                        </h4>
                                        <span className="text-xs text-slate-500 whitespace-nowrap">
                                            {new Date(log.sentAt).toLocaleString([], {
                                                year: 'numeric', month: 'short', day: 'numeric',
                                                hour: '2-digit', minute: '2-digit'
                                            })}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 line-clamp-1">
                                        {log.message.replace(/<[^>]+>/g, '')} {/* Strip HTML for preview roughly */}
                                    </p>
                                </div>
                                <div className="text-slate-400">
                                    {expandedLogId === log.id ? (
                                        <ChevronUp className="w-4 h-4" />
                                    ) : (
                                        <ChevronDown className="w-4 h-4" />
                                    )}
                                </div>
                            </div>
                            
                            {/* Expanded Content */}
                            {expandedLogId === log.id && (
                                <div className="px-4 pb-4 pl-4 pt-0">
                                    <div className="bg-slate-50 rounded p-3 text-sm text-slate-700 whitespace-pre-wrap border border-slate-100">
                                        {log.message}
                                    </div>
                                </div>
                            )}
                        </div>
                    ))
                )}
            </div>
        </div>
    </div>
  );
}
