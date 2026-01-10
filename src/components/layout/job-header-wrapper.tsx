"use client";

import { useBreadcrumb } from "@/contexts/breadcrumb-context";
import { JobHeader } from "@/components/layout/job-header";

type PageTab = {
  label: string;
  href: string;
};

type JobHeaderWrapperProps = {
  jobTitle: string;
  deadlineText: string;
  pageTabs: PageTab[];
};

export function JobHeaderWrapper({
  jobTitle,
  deadlineText,
  pageTabs,
}: JobHeaderWrapperProps) {
  const { items } = useBreadcrumb();

  return (
    <JobHeader
      breadcrumbItems={items}
      jobTitle={jobTitle}
      deadlineText={deadlineText}
      pageTabs={pageTabs}
    />
  );
}
