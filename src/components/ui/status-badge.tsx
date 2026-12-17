"use client";

type StatusBadgeProps = {
  status: "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED" | "DEADLINE";
  className?: string;
};

export function StatusBadge({ status, className = "" }: StatusBadgeProps) {
  const statusStyles = {
    DRAFT: "bg-gray-100 text-gray-700",
    ACTIVE: "bg-green-100 text-green-700",
    DEADLINE: "bg-red-100 text-red-700",
    CLOSED: "bg-slate-100 text-slate-500",
    ARCHIVED: "bg-slate-100 text-slate-500",
  };

  const statusLabels = {
    DRAFT: "Draft",
    ACTIVE: "Open",
    DEADLINE: "Deadline",
    CLOSED: "Closed",
    ARCHIVED: "Archived",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[status]} ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {statusLabels[status]}
    </span>
  );
}
