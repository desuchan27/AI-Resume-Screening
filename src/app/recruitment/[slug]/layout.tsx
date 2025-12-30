import Separator from "@/components/layout/separator";
import { Title } from "@/components/typography/title";
import { getJobBySlug } from "@/server/job";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { PageTabs } from "@/components/ui/page-tabs";

export default async function RecruitmentLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}>) {
  // Await params before accessing properties (Next.js 15 requirement)
  const { slug } = await params;

  // Fetch job data to get title and deadline
  const result = await getJobBySlug(slug);
  const job = result.success && result.job ? result.job : null;

  // Format deadline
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

  // Breadcrumb items
  const breadcrumbItems = [
    { label: "Recruitment", href: "/recruitment" },
    { label: jobTitle },
  ];

  // Page tabs
  const pageTabs = [
    { label: "Ranking", href: `/recruitment/${slug}` },
    { label: "Job Details", href: `/recruitment/${slug}/details` },
  ];

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="flex flex-col gap-[1rem]">
        <Breadcrumb items={breadcrumbItems} />
        <div className="flex flex-col md:flex-row justify-between border-b border-slate-200">
          <div className="flex flex-row justify-between items-center">
            <Title
              title={jobTitle}
              subtitle={deadlineText}
              textAlign="left"
              className="!pt-0 !pb-[1rem]"
            />
          </div>
          <PageTabs tabs={pageTabs} />
        </div>
      </div>
      {children}
    </div>
  );
}
