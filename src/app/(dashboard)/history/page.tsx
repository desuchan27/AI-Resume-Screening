import { Archive } from "lucide-react";
import { BatchHistoryGroups } from "@/components/history/batch-history-groups";
import { Title } from "@/components/ui/title";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { listBatches } from "@/server/data/batches";

const BREADCRUMB = [{ label: "Recruitment", href: "/recruitment" }, { label: "History" }];

export default async function HistoryPage() {
  const batches = await listBatches();

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="flex flex-col gap-[1rem]">
        <Breadcrumb items={BREADCRUMB} />
        <div className="flex flex-row items-start justify-between border-b border-slate-200 pb-[1rem]">
          <Title
            title="Applicant History"
            subtitle="Browse archived batches of applicants from closed job postings."
            textAlign="left"
            className="!py-0"
          />
        </div>
      </div>

      {batches.length === 0 ? (
        <div className="py-16 text-center">
          <Archive className="mx-auto mb-4 h-16 w-16 text-slate-300" />
          <h2 className="mb-2 text-xl font-semibold text-slate-700">No archived batches yet</h2>
          <p className="text-slate-500">
            When you close a job posting, applicants will be archived here.
          </p>
        </div>
      ) : (
        <BatchHistoryGroups batches={batches} />
      )}
    </div>
  );
}
