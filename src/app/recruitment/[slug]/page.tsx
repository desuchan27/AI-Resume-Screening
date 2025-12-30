import { getJobBySlug } from "@/server/job";
import { notFound } from "next/navigation";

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

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold">TODO: ranking table</h1>
    </div>
  );
}
