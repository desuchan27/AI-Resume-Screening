"use client";

import { useState } from "react";
import { Clock, ChevronDown, ChevronUp } from "lucide-react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type EmailLog = any;

interface ApplicantEmailViewProps {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  applicantEmail: string;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  applicantName: string;
  initialLogs?: EmailLog[];
}

export function ApplicantEmailView({ initialLogs = [] }: ApplicantEmailViewProps) {
  // Local state for logs (though we don't add new ones client-side anymore here)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [logs, setLogs] = useState<EmailLog[]>(initialLogs);
  
  // Expanded state for email logs
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const toggleLog = (id: string) => {
    if (expandedLogId === id) {
        setExpandedLogId(null);
    } else {
        setExpandedLogId(id);
    }
  };

  return (
    <div className="flex flex-col h-full">
        {/* History Section */}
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
                                        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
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
