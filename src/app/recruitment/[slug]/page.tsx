import { getJobBySlug } from "@/server/job";
import { notFound } from "next/navigation";

export default async function JobPage({
  params,
}: {
  params: { slug: string };
}) {
  const { slug } = params;
  const result = await getJobBySlug(slug);

  if (!result.success || !result.job) {
    notFound();
  }

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold">{result.job.title}</h1>
    </div>
  );
}
