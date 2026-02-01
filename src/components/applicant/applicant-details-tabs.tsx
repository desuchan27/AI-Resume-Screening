"use client";

import { useState } from "react";
import { TabButton } from "@/components/buttons/tab-button";
import { ApplicantApplicationsTable } from "@/components/tables/applicant-applications-table";
import { ApplicantEmailView } from "@/components/applicant/applicant-email-view";
import { Title } from "../typography/title";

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

export function ApplicantDetailsTabs({
  applications,
  profile,
  emailLogs,
}: ApplicantDetailsTabsProps) {
  const [activeTab, setActiveTab] = useState<Tab>("history");

  return (
    <div className="flex flex-col gap-6">
      {/* Tab Header */}
      <div className="flex flex-col gap-0">
        <Title
              title="Application History"
              subtitle="History of all job positions applied for by this candidate."
              textAlign="left"
            />
        <div className="flex items-end justify-end border-b border-slate-200 w-full">
          <TabButton
            label="Application History"
            isActive={activeTab === "history"}
            onClick={() => setActiveTab("history")}
            className="mr-6"
          />
          <TabButton
            label="Emails"
            isActive={activeTab === "email"}
            onClick={() => setActiveTab("email")}
          />
        </div>
      </div>

      {/* Content Area */}
      <div>
        {activeTab === "history" ? (
          <div className="flex flex-col gap-[1rem]">
            <ApplicantApplicationsTable applications={applications} />
          </div>
        ) : (
          <div className="h-full">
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
