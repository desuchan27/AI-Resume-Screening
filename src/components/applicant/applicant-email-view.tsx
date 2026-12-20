"use client";

import { useState } from "react";
import { Clock } from "lucide-react";
import { TableContainer, TableHeader } from "@/components/ui/table-container";

type EmailLog = { id: string; subject: string; message: string; sentAt: Date };

interface ApplicantEmailViewProps {
  initialLogs?: EmailLog[];
}

export function ApplicantEmailView({ initialLogs = [] }: ApplicantEmailViewProps) {
  const logs = initialLogs;

  // Selected state for email logs, default to first if available
  const [selectedLogId, setSelectedLogId] = useState<string | null>(
    initialLogs.length > 0 ? initialLogs[0].id : null,
  );

  const selectedLog = logs.find((log) => log.id === selectedLogId);

  if (logs.length === 0) {
    return (
      <TableContainer className="flex h-full items-center justify-center p-8">
        <div className="text-center text-slate-500 italic">No emails sent yet.</div>
      </TableContainer>
    );
  }

  return (
    <div className="grid h-full min-h-[500px] grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-6 lg:col-span-2">
        {selectedLog ? (
          <TableContainer className="flex h-full flex-col overflow-hidden !p-0">
            <div className="border-b border-slate-100 bg-slate-50/50 p-6">
              <h2 className="mb-2 text-xl font-bold text-slate-900">{selectedLog.subject}</h2>
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Clock className="h-4 w-4" />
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
            <div className="flex-1 overflow-y-auto bg-white p-8">
              <div className="leading-relaxed whitespace-pre-wrap text-slate-700">
                {selectedLog.message}
              </div>
            </div>
          </TableContainer>
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400">
            Select an email to view details
          </div>
        )}
      </div>

      <div className="flex h-full flex-col overflow-hidden lg:col-span-1">
        <TableContainer className="flex h-full flex-col !p-0">
          <TableHeader className="text-[0.875rem] font-semibold">
            History ({logs.length})
          </TableHeader>
          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {logs.map((log) => {
              const isSelected = selectedLogId === log.id;
              return (
                <div
                  key={log.id}
                  onClick={() => setSelectedLogId(log.id)}
                  className={`flex cursor-pointer items-center border-b border-slate-100 bg-white p-4 transition-colors hover:bg-slate-50`}
                >
                  <div
                    className={`mr-3 h-8 w-1 shrink-0 rounded-full transition-colors ${
                      isSelected ? "bg-accent" : "bg-transparent" // Using specific lime/green color from screenshot or similar accent
                    }`}
                  />

                  <div className="min-w-0 flex-1">
                    <div
                      className={`mb-0.5 truncate text-sm font-semibold ${
                        isSelected ? "text-accent-900" : "text-slate-700"
                      }`}
                    >
                      {log.subject}
                    </div>
                    <div className="text-left text-xs text-slate-500">
                      {new Date(log.sentAt).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </TableContainer>
      </div>
    </div>
  );
}
