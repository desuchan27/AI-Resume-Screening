"use client";

import { useState } from "react";
import { TabButton } from "@/components/buttons/tab-button";
import { ApplicantApplicationsTable } from "@/components/tables/applicant-applications-table";
import { ApplicantEmailView } from "@/components/applicant/applicant-email-view";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Application = any; 
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type EmailLog = any; // We can define strict type or use any for now since it comes from server

interface ApplicantDetailsTabsProps {
  applications: Application[];
  profile: {
    email: string;
    name: string;
  };
  emailLogs: EmailLog[];
}

type Tab = "history" | "email";

export function ApplicantDetailsTabs({ applications, profile, emailLogs }: ApplicantDetailsTabsProps) {
  const [activeTab, setActiveTab] = useState<Tab>("history");

  return (
    <div className="flex flex-col gap-6">
      {/* Tab Header */}
      <div className="flex items-end border-b border-slate-200 w-full">
        <TabButton 
          label="Application History" 
          isActive={activeTab === "history"} 
          onClick={() => setActiveTab("history")}
          className="mr-6"
        />
        <TabButton 
          label="Email View" 
          isActive={activeTab === "email"} 
          onClick={() => setActiveTab("email")}
        />
      </div>

      {/* Content Area */}
      <div>
          {activeTab === "history" ? (
            <div className="bg-white rounded-lg border border-slate-200 p-[2rem] animate-in fade-in duration-200">
              <h2 className="text-xl font-bold mb-4">Application History</h2>
              <div className="text-sm text-slate-600 mb-6">
                 History of all job positions applied for by this candidate.
              </div>
              <ApplicantApplicationsTable applications={applications} />
            </div>
          ) : (
            <div className="h-full animate-in fade-in duration-200">
              <ApplicantEmailView 
                applicantEmail={profile.email} 
                applicantName={profile.name} 
                initialLogs={emailLogs}
              />
            </div>
          )}
      </div>
    </div>
  );
}
