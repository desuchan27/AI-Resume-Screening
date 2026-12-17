import { TableContainer } from "@/components/ui/table-container";

export function JobListTableSkeleton() {
  return (
    <TableContainer>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:px-[0.875rem] [&>th]:py-[0.875rem] [&>th]:font-medium [&>th]:text-slate-600">
              <th>
                <div className="h-4 w-24 animate-pulse rounded bg-slate-200"></div>
              </th>
              <th>
                <div className="h-4 w-20 animate-pulse rounded bg-slate-200"></div>
              </th>
              <th>
                <div className="h-4 w-16 animate-pulse rounded bg-slate-200"></div>
              </th>
              <th>
                <div className="h-4 w-24 animate-pulse rounded bg-slate-200"></div>
              </th>
              <th>
                <div className="h-4 w-24 animate-pulse rounded bg-slate-200"></div>
              </th>
              <th>
                <div className="h-4 w-20 animate-pulse rounded bg-slate-200"></div>
              </th>
              <th className="w-12 !p-0"></th>
            </tr>
          </thead>
          <tbody>
            {[...Array(5)].map((_, index) => (
              <tr
                key={index}
                className="border-b border-slate-100 text-left text-[1rem] font-medium [&>td]:px-[0.875rem] [&>td]:py-[0.875rem]"
              >
                <td>
                  <div className="h-4 w-40 animate-pulse rounded bg-slate-200"></div>
                </td>
                <td>
                  <div className="h-4 w-8 animate-pulse rounded bg-slate-200"></div>
                </td>
                <td>
                  <div className="h-6 w-16 animate-pulse rounded-full bg-slate-200"></div>
                </td>
                <td>
                  <div className="h-4 w-28 animate-pulse rounded bg-slate-200"></div>
                </td>
                <td>
                  <div className="h-4 w-24 animate-pulse rounded bg-slate-200"></div>
                </td>
                <td>
                  <div className="h-4 w-24 animate-pulse rounded bg-slate-200"></div>
                </td>
                <td>
                  <div className="h-8 w-8 animate-pulse rounded-md bg-slate-200"></div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TableContainer>
  );
}

export function ApplicantsTableSkeleton() {
  return (
    <TableContainer>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:px-[0.875rem] [&>th]:py-[0.875rem] [&>th]:font-medium [&>th]:text-slate-600">
              <th>
                <div className="h-4 w-24 animate-pulse rounded bg-slate-200"></div>
              </th>
              <th>
                <div className="h-4 w-16 animate-pulse rounded bg-slate-200"></div>
              </th>
              <th>
                <div className="h-4 w-16 animate-pulse rounded bg-slate-200"></div>
              </th>
              <th>
                <div className="h-4 w-28 animate-pulse rounded bg-slate-200"></div>
              </th>
              <th>
                <div className="h-4 w-28 animate-pulse rounded bg-slate-200"></div>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...Array(5)].map((_, index) => (
              <tr
                key={index}
                className="border-b border-slate-100 text-left text-[1rem] font-medium [&>td]:px-[0.875rem] [&>td]:py-[0.875rem]"
              >
                <td>
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 animate-pulse rounded-full bg-slate-200"></div>
                    <div className="h-4 w-32 animate-pulse rounded bg-slate-200"></div>
                  </div>
                </td>
                <td>
                  <div className="h-4 w-40 animate-pulse rounded bg-slate-200"></div>
                </td>
                <td>
                  <div className="flex items-center gap-2">
                    <div className="h-3 w-3 animate-pulse rounded bg-slate-200"></div>
                    <div className="h-4 w-24 animate-pulse rounded bg-slate-200"></div>
                  </div>
                </td>
                <td>
                  <div className="ml-8 h-4 w-8 animate-pulse rounded bg-slate-200"></div>
                </td>
                <td>
                  <div className="h-4 w-24 animate-pulse rounded bg-slate-200"></div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TableContainer>
  );
}
