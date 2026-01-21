"use client";

import { useState } from "react";
import {
  SearchIcon,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Eye,
  User as UserIcon,
  Phone,
  ArrowRight,
} from "lucide-react";
import { TableContainer } from "@/components/container/table-container";
import { Input } from "@/components/forms/input";
import { Button } from "@/components/buttons/button";
import { useRouter } from "next/navigation";

// Define the Applicant type based on your schema or query result
type Applicant = {
  id: string; // latest app id
  firstName: string;
  middleInitial: string | null;
  lastName: string;
  email: string;
  phone: string;
  applicantImage: string | null;
  createdAt: Date; // Use Date object for internal logic, string handling if needed
  totalApplications?: number;
};

type ApplicantsTableProps = {
  applicants: Applicant[];
};

type SortOption = "name" | "email" | "date" | "applications";

export function ApplicantsTable({ applicants }: ApplicantsTableProps) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortOption>("date");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [itemsPerPageInput, setItemsPerPageInput] = useState("20");

  const handleColumnSort = (column: SortOption) => {
    if (sortBy === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortDirection("asc");
    }
  };

  const renderSortIcon = (column: SortOption) => {
    if (sortBy !== column) {
      return <ArrowUpDown className="w-4 h-4 ml-1 inline-block opacity-40" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="w-4 h-4 ml-1 inline-block" />
    ) : (
      <ArrowDown className="w-4 h-4 ml-1 inline-block" />
    );
  };

  const filteredApplicants = applicants.filter((app) => {
    if (!searchTerm) return true;
    const lowerTerm = searchTerm.toLowerCase();
    const fullName = `${app.firstName} ${app.middleInitial || ""} ${app.lastName}`.toLowerCase();
    return (
      fullName.includes(lowerTerm) ||
      app.email.toLowerCase().includes(lowerTerm)
    );
  });

  const sortedApplicants = [...filteredApplicants].sort((a, b) => {
    let comparison = 0;
    const nameA = `${a.firstName} ${a.lastName}`;
    const nameB = `${b.firstName} ${b.lastName}`;

    switch (sortBy) {
      case "name":
        comparison = nameA.localeCompare(nameB);
        break;
      case "email":
        comparison = a.email.localeCompare(b.email);
        break;
      case "date":
        comparison = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(); // Default to newest first
        // If sorting asc, we flip it at the end, but usually date logic is "newest > oldest"
        // Let's standardise: a-b is asc.
        comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(); 
        break;
      case "applications":
         comparison = (a.totalApplications || 0) - (b.totalApplications || 0);
         break;
      default:
        return 0;
    }

    return sortDirection === "asc" ? comparison : -comparison;
  });
  
  // Pagination
  const totalPages = Math.ceil(sortedApplicants.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentItems = sortedApplicants.slice(startIndex, endIndex);

  // Format date
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <>
      <div className="flex flex-col gap-[1.5rem]">
        <div className="flex flex-row gap-[0.5rem] items-end">
          <Input
             type="text"
            label="Search name/email:"
            leftIcon={<SearchIcon className="w-4 h-4" />}
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="flex-1"
          />
           <Input
            id="itemsPerPage"
            label="Items per page:"
            type="text"
            value={itemsPerPageInput}
            onChange={(e) => {
              setItemsPerPageInput(e.target.value);
              const value = parseInt(e.target.value);
              if (!isNaN(value) && value >= 1 && value <= 100) {
                setItemsPerPage(value);
                setCurrentPage(1);
              }
            }}
            className="w-40"
          />
        </div>

        <TableContainer>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:px-[0.875rem] [&>th]:py-[0.875rem]">
                   <th
                    className={`cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                      sortBy === "name" ? "font-bold text-black bg-slate-50" : "font-medium text-slate-600"
                    }`}
                    onClick={() => handleColumnSort("name")}
                  >
                    Applicant{renderSortIcon("name")}
                  </th>
                  <th
                    className={`cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                        sortBy === "email" ? "font-bold text-black" : "font-medium text-slate-600"
                    }`}
                    onClick={() => handleColumnSort("email")}
                  >
                    Email{renderSortIcon("email")}
                  </th>
                   <th className="font-medium text-slate-600">
                    Phone
                  </th>
                   <th
                    className={`cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                        sortBy === "applications" ? "font-bold text-black" : "font-medium text-slate-600"
                    }`}
                    onClick={() => handleColumnSort("applications")}
                  >
                    Applications{renderSortIcon("applications")}
                  </th>
                  <th
                    className={`cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                        sortBy === "date" ? "font-bold text-black" : "font-medium text-slate-600"
                    }`}
                    onClick={() => handleColumnSort("date")}
                  >
                    Latest activity{renderSortIcon("date")}
                  </th>
                  <th className="font-medium text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {currentItems.map((app) => (
                  <tr
                    key={app.email} // Use email as key since it's unique
                    onClick={() => router.push(`/applicants/${encodeURIComponent(app.email)}`)}
                    className="border-b border-slate-100 hover:bg-slate-50 transition-colors text-[1rem] text-left font-medium [&>td]:py-[0.875rem] [&>td]:px-[0.875rem] cursor-pointer group"
                  >
                     <td className="w-[30%]">
                      <div className="flex items-center gap-3">
                        {app.applicantImage ? (
                          <img
                            src={app.applicantImage}
                            alt="Avatar"
                            className="w-8 h-8 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                            <UserIcon className="w-4 h-4" />
                          </div>
                        )}
                        <span className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                           {`${app.firstName} ${app.middleInitial ? app.middleInitial + '.' : ''} ${app.lastName}`}
                        </span>
                      </div>
                    </td>
                    <td className="text-slate-600 w-[20%]">{app.email}</td>
                     <td className="text-slate-600 w-[15%]">
                        <div className="flex items-center gap-2">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {app.phone}
                        </div>
                     </td>
                     <td className="text-slate-600 w-[10%] pl-8">
                        {app.totalApplications}
                     </td>
                    <td className="text-slate-500 font-normal w-[15%]">
                      {formatDate(app.createdAt)}
                    </td>
                    <td className="w-[10%]">
                       <Button
                          variant="ghost"
                          size="sm"
                          // The row click handles navigation, but explicit button is good for a11y
                          onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/applicants/${encodeURIComponent(app.email)}`);
                          }}
                          rightIcon={<ArrowRight className="w-4 h-4" />}
                        >
                          View
                        </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
           {/* Empty State */}
          {currentItems.length === 0 && (
            <div className="py-12 text-center text-slate-500">
              <p className="text-lg">No applicants found</p>
              <p className="text-sm mt-1">Try adjusting your search term</p>
            </div>
          )}
        </TableContainer>

        {/* Pagination logic reusing AdminTable style */}
        <div className="flex items-center justify-between pt-4">
          <p className="text-sm text-slate-600">
             {startIndex + 1}-{Math.min(endIndex, sortedApplicants.length)} of{" "}
            {sortedApplicants.length} items
          </p>
          <div className="flex items-center gap-1">
             <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="w-8 h-8 rounded-full flex items-center justify-center border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
             {/* Simplified pagination for brevity, can copy full logic if needed but 1-page often enough for now or simple prev/next */}
             <span className="px-2 text-sm text-slate-600">Page {currentPage} of {totalPages || 1}</span>
             
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
               className="w-8 h-8 rounded-full flex items-center justify-center border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
