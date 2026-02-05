"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { getBatchesBySlug } from "@/server/batch";
import { formatBatchUrl } from "@/lib/batch-utils";

export default function JobHistoryRedirect() {
  const params = useParams();
  const router = useRouter();
  const slug = params.slug as string;

  useEffect(() => {
    async function redirectToLatest() {
      const result = await getBatchesBySlug(slug);
      
      if (result.success && result.batches && result.batches.length > 0) {
        // Batches are already sorted by closedAt desc, so first is latest
        const latestBatch = result.batches[0];
        router.replace(`/history/${slug}/${formatBatchUrl(latestBatch)}`);
      } else {
        // No batches found, redirect to main history page
        router.replace("/history");
      }
    }
    redirectToLatest();
  }, [slug, router]);

  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <div className="animate-pulse text-slate-500">Redirecting to latest batch...</div>
    </div>
  );
}
