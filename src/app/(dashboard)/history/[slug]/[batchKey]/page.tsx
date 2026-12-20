import Link from "next/link";
import { notFound } from "next/navigation";
import { Users } from "lucide-react";
import {
  TableBody,
  TableContainer,
  TableHeader,
  TableSection,
} from "@/components/ui/table-container";
import { HistoryRankingTable } from "@/components/tables/history-ranking-table";
import { Title } from "@/components/ui/title";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { formatBatchUrl } from "@/lib/batch-url";
import { getBatch, listBatches, type BatchApplicationRow } from "@/server/data/batches";

function formatDate(date: Date) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function dateRange(applications: BatchApplicationRow[], closedAt: Date) {
  if (applications.length === 0) return `Closed ${formatDate(closedAt)}`;
  const first = Math.min(...applications.map((app) => app.submittedAt.getTime()));
  return `${formatDate(new Date(first))} - ${formatDate(closedAt)}`;
}

export default async function BatchHistoryPage({
  params,
}: {
  params: Promise<{ slug: string; batchKey: string }>;
}) {
  const { slug, batchKey } = await params;
  const [batches, current] = await Promise.all([listBatches(slug), getBatch(slug, batchKey)]);
  if (!current) notFound();
  const { batch, applications } = current;

  const breadcrumbItems = [
    { label: "Recruitment", href: "/recruitment" },
    { label: "History", href: "/history" },
    { label: batch.jobTitleSnapshot },
  ];

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="flex flex-col gap-[1rem]">
        <Breadcrumb items={breadcrumbItems} />
        <div className="flex flex-row items-start justify-between border-b border-slate-200 pb-[1rem]">
          <Title
            title={batch.jobTitleSnapshot}
            subtitle={dateRange(applications, batch.closedAt)}
            textAlign="left"
            className="!py-0"
          />
        </div>
      </div>

      <div className="flex gap-8">
        <div className="min-w-0 flex-1">
          <HistoryRankingTable applications={applications} jobSlug={slug} />
        </div>

        <div className="w-80 flex-shrink-0">
          <TableContainer className="sticky top-4">
            <TableHeader>
              <h3 className="flex items-center gap-2 text-[0.875rem] font-semibold">
                Archived {batches[0]?.jobTitleSnapshot}s
              </h3>
            </TableHeader>
            <TableBody className="max-h-[600px] flex-col gap-0 overflow-y-auto !p-0">
              {batches.length === 0 ? (
                <TableSection className="py-4 text-center text-sm text-slate-500">
                  No batches found
                </TableSection>
              ) : (
                batches.map((batch) => {
                  const url = formatBatchUrl(batch);
                  return (
                    <Link
                      key={batch.id}
                      href={`/history/${batch.jobSlugSnapshot}/${url}`}
                      className="block"
                    >
                      <TableSection
                        className={`transition-all ${
                          formatBatchUrl(batch) === batchKey ? "bg-slate-100" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="text-[0.875rem] font-semibold text-slate-900">
                          {batch.firstApplicationDate
                            ? `${formatDate(new Date(batch.firstApplicationDate))} - ${formatDate(new Date(batch.closedAt))}`
                            : formatDate(new Date(batch.closedAt))}
                        </div>
                        <div className="mt-2 flex items-center gap-3 text-xs text-slate-400">
                          <span className="flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {batch.applicationCount} applicants
                          </span>
                        </div>
                      </TableSection>
                    </Link>
                  );
                })
              )}
            </TableBody>
          </TableContainer>
        </div>
      </div>
    </div>
  );
}
