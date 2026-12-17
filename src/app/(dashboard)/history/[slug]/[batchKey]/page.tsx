import Link from "next/link";
import { notFound } from "next/navigation";
import { Users } from "lucide-react";
import { TableBody, TableContainer, TableHeader, TableSection } from "@/components/container/table-container";
import { HistoryRankingTable } from "@/components/tables/history-ranking-table";
import { Title } from "@/components/typography/title";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { formatBatchUrl } from "@/lib/batch-utils";
import { getBatch, listBatches, type BatchApplicationRow } from "@/server/data/batches";

function formatDate(date: Date) {
  return new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function dateRange(applications: BatchApplicationRow[], closedAt: Date) {
  if (applications.length === 0) return `Closed ${formatDate(closedAt)}`;
  const first = Math.min(...applications.map((app) => app.submittedAt.getTime()));
  return `${formatDate(new Date(first))} - ${formatDate(closedAt)}`;
}

export default async function BatchHistoryPage({ params }: { params: Promise<{ slug: string; batchKey: string }> }) {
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
        <div className="flex flex-row justify-between items-start border-b border-slate-200 pb-[1rem]">
          <Title
            title={batch.jobTitleSnapshot}
            subtitle={dateRange(applications, batch.closedAt)}
            textAlign="left"
            className="!py-0"
          />
        </div>
      </div>

      <div className="flex gap-8">
        <div className="flex-1 min-w-0">
          <HistoryRankingTable applications={applications} jobSlug={slug} />
        </div>

        <div className="w-80 flex-shrink-0">
          <TableContainer className="sticky top-4">
            <TableHeader>
              <h3 className="font-semibold text-[0.875rem] flex items-center gap-2">
                Archived {batches[0]?.jobTitleSnapshot}s
              </h3>
            </TableHeader>
            <TableBody className="flex-col gap-0 !p-0 max-h-[600px] overflow-y-auto">
              {batches.length === 0 ? (
                <TableSection className="text-sm text-slate-500 py-4 text-center">No batches found</TableSection>
              ) : (
                batches.map((batch) => {
                  const url = formatBatchUrl(batch);
                  return (
                    <Link
                        key={batch.id}
                        href={`/history/${batch.jobSlugSnapshot}/${url}`}
                        className="block"
                      >
                    <TableSection className={`transition-all ${
                          formatBatchUrl(batch) === batchKey
                            ? "bg-slate-100"
                            : "hover:bg-slate-50"
                        }`}>
                      
                        <div className="font-semibold text-[0.875rem] text-slate-900">
                          {batch.firstApplicationDate
                            ? `${formatDate(new Date(batch.firstApplicationDate))} - ${formatDate(new Date(batch.closedAt))}`
                            : formatDate(new Date(batch.closedAt))}
                        </div>
                        <div className="flex items-center gap-3 mt-2 text-xs text-slate-400">
                          <span className="flex items-center gap-1">
                            <Users className="w-3 h-3" />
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
