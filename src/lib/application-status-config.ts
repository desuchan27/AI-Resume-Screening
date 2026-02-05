type ApplicationStatus =
  | "PENDING"
  | "QUALIFIED"
  | "UNQUALIFIED"
  | "WAITLISTED"
  | "INTERVIEW";

export const APPLICATION_STATUS_CONFIG = {
  PENDING: {
    label: "Pending",
    color: "#F97316",
    bgColor: "bg-orange-500",
    textColor: "text-orange-700",
    bgLight: "bg-orange-50",
  },
  QUALIFIED: {
    label: "Qualified",
    color: "#10B981",
    bgColor: "bg-green-500",
    textColor: "text-green-700",
    bgLight: "bg-green-50",
  },
  UNQUALIFIED: {
    label: "Unqualified",
    color: "#EF4444",
    bgColor: "bg-red-500",
    textColor: "text-red-700",
    bgLight: "bg-red-50",
  },
  WAITLISTED: {
    label: "Waitlisted",
    color: "#22C55E",
    bgColor: "bg-green-500",
    textColor: "text-green-700",
    bgLight: "bg-green-50",
    borderColor: "border-green-500",
  },
  INTERVIEW: {
    label: "Interview",
    color: "#3B82F6",
    bgColor: "bg-blue-500",
    textColor: "text-blue-700",
    bgLight: "bg-blue-50",
  },
} as const;

export function getStatusConfig(status: ApplicationStatus) {
  return APPLICATION_STATUS_CONFIG[status] || APPLICATION_STATUS_CONFIG.PENDING;
}

export type { ApplicationStatus };

