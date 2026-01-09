"use client";

import { Breadcrumb } from "@/components/ui/breadcrumb";
import { useEffect } from "react";

type ApplicantBreadcrumbProps = {
  jobTitle: string;
  jobSlug: string;
  applicantName: string;
};

export function ApplicantBreadcrumbOverride({
  jobTitle,
  jobSlug,
  applicantName,
}: ApplicantBreadcrumbProps) {
  const breadcrumbItems = [
    { label: "Recruitment", href: "/recruitment" },
    { label: jobTitle, href: `/recruitment/${jobSlug}` },
    { label: "Applicants", href: `/recruitment/${jobSlug}` },
    { label: applicantName },
  ];

  return (
    <div className="fixed top-0 left-0 right-0 bg-white z-50 px-8 py-4">
      <Breadcrumb items={breadcrumbItems} />
    </div>
  );
}
