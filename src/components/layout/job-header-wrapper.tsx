"use client";

import { useBreadcrumb } from "@/contexts/breadcrumb-context";
import { JobHeader } from "@/components/layout/job-header";

type PageTab = {
  label: string;
  href: string;
};

type JobHeaderWrapperProps = {
  jobTitle: string;
  jobSlug: string;
  deadlineText: string;
  pageTabs: PageTab[];
  showHistoryButton?: boolean;
};

export function JobHeaderWrapper({
  jobTitle,
  jobSlug,
  deadlineText,
  pageTabs,
  showHistoryButton = true,
}: JobHeaderWrapperProps) {
  const { items } = useBreadcrumb();

  return (
    <JobHeader
      breadcrumbItems={items}
      jobTitle={jobTitle}
      jobSlug={jobSlug}
      deadlineText={deadlineText}
      pageTabs={pageTabs}
      showHistoryButton={showHistoryButton}
    />
  );
}

