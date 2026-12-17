"use client";

import type { getApplicantHistory, listEmailsTo } from "@/server/data/applicants";
import { useState } from "react";
import { TabButton } from "@/components/ui/tab-button";
import { ApplicantApplicationsTable } from "@/components/tables/applicant-applications-table";
import { ApplicantEmailView } from "@/components/applicant/applicant-email-view";
import { Title } from "@/components/ui/title";

type Application = NonNullable<Awaited<ReturnType<typeof getApplicantHistory>>>["applications"][number];
type EmailLog = Awaited<ReturnType<typeof listEmailsTo>>[number];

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
  emailLogs,
}: ApplicantDetailsTabsProps) {
  const [activeTab, setActiveTab] = useState<Tab>("history");

  return (
    <div className="flex flex-col gap-6">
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

      <div>
        {activeTab === "history" ? (
          <div className="flex flex-col gap-[1rem]">
            <ApplicantApplicationsTable applications={applications} />
          </div>
        ) : (
          <div className="h-full">
            <ApplicantEmailView
              initialLogs={emailLogs}
            />
          </div>
        )}
      </div>
    </div>
  );
}
