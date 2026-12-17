"use client";

import { useState } from "react";
import {
  SearchIcon,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Edit2,
  Trash2,
  Send,
  KeyRound,
} from "lucide-react";
import { TableContainer } from "@/components/container/table-container";
import { Input } from "@/components/forms/input";
import { Button } from "@/components/buttons/button";
import { deleteAdmin, getAdminJobCount, resendAdminSetupLink, sendAdminResetLink } from "@/server/actions/admins";
import { useRouter } from "next/navigation";
import { canManage, ROLE_LABELS } from "@/lib/roles";
import type { AdminListItem } from "@/server/data/admin-accounts";

type Admin = AdminListItem;

type AdminTableProps = {
  admins: Admin[];
  me: { id: string; role: string };
  onEdit: (admin: Admin) => void;
};

type SortOption = "name" | "email" | "role" | "createdAt";

const ROLE_BADGE: Record<Admin["role"], string> = {
  OWNER: "bg-amber-100 text-amber-800",
  SUPERADMIN: "bg-slate-800 text-white",
  ADMIN: "bg-slate-100 text-slate-700",
};

export function AdminTable({ admins, me, onEdit }: AdminTableProps) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortOption>("name");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [itemsPerPageInput, setItemsPerPageInput] = useState("20");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [adminToDelete, setAdminToDelete] = useState<Admin | null>(null);
  const [jobCount, setJobCount] = useState<number | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);

  // Handle column header click for sorting
  const handleColumnSort = (column: SortOption) => {
    if (sortBy === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortDirection("asc");
    }
  };

  // Render sort icon for table headers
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

  // Filter admins
  const filteredAdmins = admins.filter((admin) => {
    if (
      searchTerm &&
      !admin.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
      !admin.email.toLowerCase().includes(searchTerm.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  // Sort admins
  const sortedAdmins = [...filteredAdmins].sort((a, b) => {
    let comparison = 0;

    switch (sortBy) {
      case "name":
        comparison = a.name.localeCompare(b.name);
        break;
      case "email":
        comparison = a.email.localeCompare(b.email);
        break;
      case "role":
        comparison = a.role.localeCompare(b.role);
        break;
      case "createdAt":
        comparison =
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        break;
      default:
        return 0;
    }

    return sortDirection === "asc" ? comparison : -comparison;
  });

  // Pagination
  const totalPages = Math.ceil(sortedAdmins.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentAdmins = sortedAdmins.slice(startIndex, endIndex);

  // Format date
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const handleDeleteClick = async (admin: Admin) => {
    setAdminToDelete(admin);
    setJobCount(null);
    setShowDeleteConfirm(true);
    const result = await getAdminJobCount({ id: admin.id });
    if (result.ok) setJobCount(result.data);
  };

  const handleResendLink = async (admin: Admin) => {
    setSendingId(admin.id);
    const result = await resendAdminSetupLink({ id: admin.id });
    setSendingId(null);
    if (!result.ok) {
      alert(result.message);
    } else {
      alert(result.data.emailSent ? `A new setup link was emailed to ${admin.email}. Earlier links no longer work.` : "The setup email didn't send. Try again later.");
      router.refresh();
    }
  };

  const handleResetLink = async (admin: Admin) => {
    if (!confirm(`Email a password reset link to ${admin.email}?`)) return;
    setSendingId(admin.id);
    const result = await sendAdminResetLink({ id: admin.id });
    setSendingId(null);
    alert(result.ok ? `A password reset link was emailed to ${admin.email}.` : result.message);
  };

  const handleConfirmDelete = async () => {
    if (!adminToDelete) return;

    setDeletingId(adminToDelete.id);
    const result = await deleteAdmin({ id: adminToDelete.id });

    if (result.ok) {
      setShowDeleteConfirm(false);
      setAdminToDelete(null);
      router.refresh();
    } else {
      alert(result.message);
    }
    setDeletingId(null);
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
            label="Admins per page:"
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
          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:px-[0.875rem] [&>th]:py-[0.875rem]">
                  <th
                    className={`cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                      sortBy === "name"
                        ? "font-bold text-black bg-slate-50"
                        : "font-medium text-slate-600"
                    }`}
                    onClick={() => handleColumnSort("name")}
                  >
                    Name{renderSortIcon("name")}
                  </th>
                  <th
                    className={`cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                      sortBy === "email"
                        ? "font-bold text-black"
                        : "font-medium text-slate-600"
                    }`}
                    onClick={() => handleColumnSort("email")}
                  >
                    Email{renderSortIcon("email")}
                  </th>
                  <th
                    className={`cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                      sortBy === "role"
                        ? "font-bold text-black"
                        : "font-medium text-slate-600"
                    }`}
                    onClick={() => handleColumnSort("role")}
                  >
                    Role{renderSortIcon("role")}
                  </th>
                  <th className="font-medium text-slate-600">Status</th>
                  <th
                    className={`cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                      sortBy === "createdAt"
                        ? "font-bold text-black"
                        : "font-medium text-slate-600"
                    }`}
                    onClick={() => handleColumnSort("createdAt")}
                  >
                    Created{renderSortIcon("createdAt")}
                  </th>
                  <th className="font-medium text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {currentAdmins.map((admin) => (
                  <tr
                    key={admin.id}
                    className="border-b border-slate-100 hover:bg-slate-50 transition-colors text-[1rem] text-left font-medium [&>td]:py-[0.875rem] [&>td]:px-[0.875rem]"
                  >
                    <td className="font-semibold text-slate-900 w-[25%]">
                      {`${admin.firstName} ${admin.middleInitial ? admin.middleInitial.charAt(0) + '.' : ''} ${admin.lastName}`.trim()}
                      {admin.id === me.id && (
                        <span className="ml-2 text-xs font-normal text-slate-500">(you)</span>
                      )}
                    </td>
                    <td className="text-slate-600 w-[25%]">{admin.email}</td>
                    <td className="w-[10%]">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${ROLE_BADGE[admin.role]}`}>
                        {ROLE_LABELS[admin.role]}
                      </span>
                    </td>
                    <td className="w-[15%] text-sm">
                      {admin.status === "ACTIVE" ? (
                        <span className="text-green-700">Active</span>
                      ) : (
                        <span className="text-amber-700" title={admin.setupLinkExpiresAt ? `Link expires ${new Date(admin.setupLinkExpiresAt).toLocaleString()}` : "No working link; resend one"}>
                          Waiting for setup{admin.setupLinkExpiresAt ? "" : " (link expired)"}
                        </span>
                      )}
                    </td>
                    <td className="text-slate-500 font-normal w-[10%]">
                      {formatDate(admin.createdAt)}
                    </td>
                    <td className="w-[15%]">
                      {admin.id !== me.id && canManage(me.role, admin.role) && (
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onEdit(admin)}
                            rightIcon={<Edit2 className="w-4 h-4" />}
                          >
                            Edit
                          </Button>
                          {admin.status === "ACTIVE" ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleResetLink(admin)}
                              disabled={sendingId === admin.id}
                              rightIcon={<KeyRound className="w-4 h-4" />}
                            >
                              Reset password
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleResendLink(admin)}
                              disabled={sendingId === admin.id}
                              rightIcon={<Send className="w-4 h-4" />}
                            >
                              Resend link
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteClick(admin)}
                            disabled={deletingId === admin.id}
                            rightIcon={
                              <Trash2 className="w-4 h-4 text-red-500" />
                            }
                          >
                            {deletingId === admin.id ? "Deleting..." : "Delete"}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Empty State */}
          {currentAdmins.length === 0 && (
            <div className="py-12 text-center text-slate-500">
              <p className="text-lg">No admins found</p>
              <p className="text-sm mt-1">Try adjusting your search term</p>
            </div>
          )}
        </TableContainer>

        {/* Pagination */}
        <div className="flex items-center justify-between pt-4">
          <p className="text-sm text-slate-600">
            {startIndex + 1}-{Math.min(endIndex, sortedAdmins.length)} of{" "}
            {sortedAdmins.length} items
          </p>
          <div className="flex items-center gap-1">
            {/* Previous Button */}
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="w-8 h-8 rounded-full flex items-center justify-center border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Page Numbers */}
            {(() => {
              const maxVisible = 5;
              const pages = [];

              if (totalPages <= maxVisible) {
                for (let i = 1; i <= totalPages; i++) {
                  pages.push(i);
                }
              } else {
                pages.push(1);

                if (currentPage > 3) {
                  pages.push("...");
                }

                const start = Math.max(2, currentPage - 1);
                const end = Math.min(totalPages - 1, currentPage + 1);

                for (let i = start; i <= end; i++) {
                  if (!pages.includes(i)) {
                    pages.push(i);
                  }
                }

                if (currentPage < totalPages - 2) {
                  pages.push("...");
                }

                if (!pages.includes(totalPages)) {
                  pages.push(totalPages);
                }
              }

              return pages.map((page, index) => {
                if (page === "...") {
                  return (
                    <span
                      key={`ellipsis-${index}`}
                      className="px-2 text-slate-400"
                    >
                      ...
                    </span>
                  );
                }

                const pageNum = page as number;
                const isActive = currentPage === pageNum;

                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-black text-white"
                        : "border border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              });
            })()}

            {/* Next Button */}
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

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && adminToDelete && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-2">Confirm Delete</h3>
            <p className="text-slate-600 mb-4">
              Are you sure you want to delete{" "}
              <strong>{adminToDelete.name}</strong>? This action cannot be
              undone.
            </p>
            <p className="text-slate-600 mb-4 text-sm">
              {jobCount === null
                ? "Checking their job postings..."
                : jobCount === 0
                ? "They haven't created any job postings."
                : `They created ${jobCount} job posting${jobCount === 1 ? "" : "s"}. ${jobCount === 1 ? "It stays" : "They stay"}, with all applications.`}
            </p>
            <div className="flex justify-end gap-3">
              <Button
                variant="outlined"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setAdminToDelete(null);
                }}
                disabled={deletingId !== null}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmDelete}
                disabled={deletingId !== null}
                className="bg-red-600 hover:bg-red-700"
              >
                {deletingId ? "Deleting..." : "Delete"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
