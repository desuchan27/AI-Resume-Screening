import { getJobBySlug } from "@/server/data/jobs";
import { notFound } from "next/navigation";
import { JobForm } from "@/components/job/job-form/job-form";

type PageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export default async function JobDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const job = await getJobBySlug(slug);
  if (!job) notFound();

  return (
    <div className="flex w-full flex-col gap-[1.5rem]">
      <JobForm type="edit" slug={slug} job={job} />
    </div>
  );
}
