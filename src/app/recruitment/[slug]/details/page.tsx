import { getJobBySlug } from "@/server/job";
import { notFound } from "next/navigation";
import { JobDetailsEditor } from "@/components/forms/job-forms";

type PageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export default async function JobDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const result = await getJobBySlug(slug);

  if (!result.success || !result.job) {
    notFound();
  }

  return (
    <div className="w-full flex flex-col gap-[1.5rem]">
      <JobDetailsEditor slug={slug} />
    </div>
  );
}
