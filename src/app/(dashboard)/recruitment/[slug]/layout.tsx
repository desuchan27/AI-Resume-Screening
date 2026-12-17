import { getJobBySlug } from "@/server/data/jobs";
import { BreadcrumbProvider } from "@/contexts/breadcrumb-context";
import { JobHeaderWrapper } from "@/components/layout/job-header-wrapper";

export default async function RecruitmentLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}>) {
  const { slug } = await params;
  const job = await getJobBySlug(slug);

  const formatDeadline = (deadline: Date | null | undefined) => {
    if (!deadline) return "No deadline set";
    const date = new Date(deadline);
    return date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const jobTitle = job?.title || "Job Details";
  const deadlineText = job?.deadline
    ? `Deadline: ${formatDeadline(job.deadline)}`
    : "No deadline set";

  const pageTabs = [
    { label: "Ranking", href: `/recruitment/${slug}` },
    { label: "Job Details", href: `/recruitment/${slug}/details` },
  ];

  return (
    <BreadcrumbProvider>
      <div className="flex flex-col gap-[3rem]">
        <JobHeaderWrapper
          jobTitle={jobTitle}
          jobSlug={slug}
          deadlineText={deadlineText}
          pageTabs={pageTabs}
        />
        {children}
      </div>
    </BreadcrumbProvider>
  );
}
