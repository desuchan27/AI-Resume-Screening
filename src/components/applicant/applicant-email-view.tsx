"use client";

import { useState } from "react";
import { Clock, ChevronDown, ChevronUp } from "lucide-react";
import { TableContainer, TableHeader, TableSection } from "@/components/ui/table-container";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type EmailLog = any;

interface ApplicantEmailViewProps {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  applicantEmail: string;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  applicantName: string;
  initialLogs?: EmailLog[];
}

export function ApplicantEmailView({
  initialLogs = [],
}: ApplicantEmailViewProps) {
  // Local state for logs
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [logs, setLogs] = useState<EmailLog[]>(initialLogs);

  // Selected state for email logs, default to first if available
  const [selectedLogId, setSelectedLogId] = useState<string | null>(
    initialLogs.length > 0 ? initialLogs[0].id : null
  );

  const selectedLog = logs.find((log) => log.id === selectedLogId);

  if (logs.length === 0) {
    return (
      <TableContainer className="h-full flex items-center justify-center p-8">
         <div className="text-center text-slate-500 italic">No emails sent yet.</div>
      </TableContainer>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full min-h-[500px]">
      {/* Main Content Area (Left) */}
      <div className="lg:col-span-2 flex flex-col gap-6">
        {selectedLog ? (
           <TableContainer className="h-full flex flex-col !p-0 overflow-hidden">
              <div className="p-6 border-b border-slate-100 bg-slate-50/50">
                  <h2 className="text-xl font-bold text-slate-900 mb-2">{selectedLog.subject}</h2>
                  <div className="flex items-center gap-2 text-sm text-slate-500">
                    <Clock className="w-4 h-4" />
                    <span>
                      {new Date(selectedLog.sentAt).toLocaleString([], {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
              </div>
              <div className="p-8 flex-1 overflow-y-auto bg-white">
                  <div className="text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {selectedLog.message}
                  </div>
              </div>
           </TableContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-slate-400 bg-slate-50 rounded-lg border border-slate-200 border-dashed">
            Select an email to view details
          </div>
        )}
      </div>

      {/* Sidebar List (Right) */}
      <div className="lg:col-span-1 flex flex-col h-full overflow-hidden">
        <TableContainer className="h-full flex flex-col !p-0">
          <TableHeader className="font-semibold text-[0.875rem]">
            History ({logs.length})
          </TableHeader>
          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {logs.map((log) => {
              const isSelected = selectedLogId === log.id;
              return (
              <div
                key={log.id}
                onClick={() => setSelectedLogId(log.id)}
                className={`p-4 cursor-pointer transition-colors bg-white hover:bg-slate-50 border-b border-slate-100 flex items-center`}
              >
                  {/* Status Indicator Bar */}
                  <div className={`w-1 h-8 rounded-full transition-colors mr-3 shrink-0 ${
                      isSelected ? "bg-accent" : "bg-transparent" // Using specific lime/green color from screenshot or similar accent
                  }`} />
                  
                  <div className="flex-1 min-w-0">
                    <div className={`font-semibold text-sm truncate mb-0.5 ${
                        isSelected ? "text-accent-900" : "text-slate-700"
                    }`}>
                        {log.subject}
                    </div>
                    <div className="text-xs text-left text-slate-500">
                        {new Date(log.sentAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit' })}
                    </div>
                 </div>
              </div>
            )})}
          </div>
        </TableContainer>
      </div>
    </div>
  );
}
