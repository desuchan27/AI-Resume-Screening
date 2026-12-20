import { redirect } from "next/navigation";
import { formatBatchUrl } from "@/lib/batch-url";
import { listBatches } from "@/server/data/batches";

export default async function JobHistoryRedirect({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [latest] = await listBatches(slug);
  redirect(latest ? `/history/${slug}/${formatBatchUrl(latest)}` : "/history");
}
