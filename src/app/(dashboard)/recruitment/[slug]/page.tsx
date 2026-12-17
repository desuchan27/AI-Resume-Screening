import { listApplicationsForJob } from "@/server/data/applications";
import { getJobBySlug } from "@/server/data/jobs";
import { notFound } from "next/navigation";
import { RankingTable } from "@/components/tables/ranking-table";
import { SetBreadcrumb } from "@/components/ui/set-breadcrumb";
import { LinkButton } from "@/components/buttons/link-button";
import { Users, RefreshCw } from "lucide-react";

export default async function JobPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const job = await getJobBySlug(slug);
  if (!job) notFound();
  const applications = await listApplicationsForJob(job.id);

  const breadcrumbItems = [
    { label: "Recruitment", href: "/recruitment" },
    { label: job.title },
  ];

  const isClosed = job.status === "CLOSED";
  const hasNoApplicants = applications.length === 0;
  const showEmptyState = isClosed && hasNoApplicants;

  return (
    <>
      <SetBreadcrumb items={breadcrumbItems} />
      <div className="p-8">
        {showEmptyState ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Users className="w-16 h-16 text-slate-300 mb-4" />
            <h2 className="text-xl font-semibold text-slate-700 mb-2">
              No applicants yet
            </h2>
            <p className="text-slate-500 mb-4">
              This job is closed and has no current applicants. Reopen the job to start receiving applications.
            </p>
            <LinkButton
              href={`/recruitment/${slug}/details`}
              variant="accent"
              leftIcon={<RefreshCw className="w-4 h-4" />}
            >
              Reopen Job
            </LinkButton>
          </div>
        ) : (
          <RankingTable
            applications={applications}
            jobSlug={slug}
            jobTitle={job.title}
          />
        )}
      </div>
    </>
  );
}
