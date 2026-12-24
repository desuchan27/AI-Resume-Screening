import { TableContainer } from "@/components/ui/table-container";

export function JobListTableSkeleton() {
  return (
    <TableContainer>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:font-medium [&>th]:text-slate-600 [&>th]:px-[0.875rem] [&>th]:py-[0.875rem]">
              <th>
                <div className="h-4 w-24 bg-slate-200 rounded animate-pulse"></div>
              </th>
              <th>
                <div className="h-4 w-20 bg-slate-200 rounded animate-pulse"></div>
              </th>
              <th>
                <div className="h-4 w-16 bg-slate-200 rounded animate-pulse"></div>
              </th>
              <th>
                <div className="h-4 w-24 bg-slate-200 rounded animate-pulse"></div>
              </th>
              <th>
                <div className="h-4 w-24 bg-slate-200 rounded animate-pulse"></div>
              </th>
              <th>
                <div className="h-4 w-20 bg-slate-200 rounded animate-pulse"></div>
              </th>
              <th className="!p-0 w-12"></th>
            </tr>
          </thead>
          <tbody>
            {[...Array(5)].map((_, index) => (
              <tr
                key={index}
                className="border-b border-slate-100 text-[1rem] text-left font-medium [&>td]:py-[0.875rem] [&>td]:px-[0.875rem]"
              >
                <td>
                  <div className="h-4 w-40 bg-slate-200 rounded animate-pulse"></div>
                </td>
                <td>
                  <div className="h-4 w-8 bg-slate-200 rounded animate-pulse"></div>
                </td>
                <td>
                  <div className="h-6 w-16 bg-slate-200 rounded-full animate-pulse"></div>
                </td>
                <td>
                  <div className="h-4 w-28 bg-slate-200 rounded animate-pulse"></div>
                </td>
                <td>
                  <div className="h-4 w-24 bg-slate-200 rounded animate-pulse"></div>
                </td>
                <td>
                  <div className="h-4 w-24 bg-slate-200 rounded animate-pulse"></div>
                </td>
                <td>
                  <div className="h-8 w-8 bg-slate-200 rounded-md animate-pulse"></div>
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
            <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:font-medium [&>th]:text-slate-600 [&>th]:px-[0.875rem] [&>th]:py-[0.875rem]">
              <th>
                <div className="h-4 w-24 bg-slate-200 rounded animate-pulse"></div>
              </th>
              <th>
                <div className="h-4 w-16 bg-slate-200 rounded animate-pulse"></div>
              </th>
              <th>
                <div className="h-4 w-16 bg-slate-200 rounded animate-pulse"></div>
              </th>
              <th>
                <div className="h-4 w-28 bg-slate-200 rounded animate-pulse"></div>
              </th>
              <th>
                <div className="h-4 w-28 bg-slate-200 rounded animate-pulse"></div>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...Array(5)].map((_, index) => (
              <tr
                key={index}
                className="border-b border-slate-100 text-[1rem] text-left font-medium [&>td]:py-[0.875rem] [&>td]:px-[0.875rem]"
              >
                <td>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-200 animate-pulse"></div>
                    <div className="h-4 w-32 bg-slate-200 rounded animate-pulse"></div>
                  </div>
                </td>
                <td>
                  <div className="h-4 w-40 bg-slate-200 rounded animate-pulse"></div>
                </td>
                <td>
                  <div className="flex items-center gap-2">
                    <div className="h-3 w-3 bg-slate-200 rounded animate-pulse"></div>
                    <div className="h-4 w-24 bg-slate-200 rounded animate-pulse"></div>
                  </div>
                </td>
                <td>
                  <div className="h-4 w-8 bg-slate-200 rounded animate-pulse ml-8"></div>
                </td>
                <td>
                  <div className="h-4 w-24 bg-slate-200 rounded animate-pulse"></div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TableContainer>
  );
}