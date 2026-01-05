import { getJobBySlug } from "@/server/job";
import { getApplicationsByJobId } from "@/server/application";
import { notFound } from "next/navigation";
import { RankingTable } from "@/components/tables/ranking-table";

export default async function JobPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  // Await params before accessing properties (Next.js 15 requirement)
  const { slug } = await params;
  const result = await getJobBySlug(slug);

  if (!result.success || !result.job) {
    notFound();
  }

  const applicationsResult = await getApplicationsByJobId(result.job.id);

  if (!applicationsResult.success || !applicationsResult.applications) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold text-red-600">
          Error loading applications
        </h1>
        <p className="text-slate-600 mt-2">
          {applicationsResult.message || "Failed to load applications"}
        </p>
      </div>
    );
  }

  return (
    <div className="p-8">
      <RankingTable
        applications={applicationsResult.applications}
        jobSlug={slug}
      />
    </div>
  );
}
