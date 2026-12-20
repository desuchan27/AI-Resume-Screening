import { normalizeFieldKey } from "@/lib/applicant-fields";

export function formatResponseValue(value: unknown): string {
  if (value === null || value === undefined) return "N/A";

  if (Array.isArray(value)) {
    const cleaned = value
      .map((entry) => (typeof entry === "string" ? entry.trim() : String(entry).trim()))
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned.join(", ") : "N/A";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "N/A";
  }

  if (typeof value === "string") {
    const cleaned = value.trim();
    return cleaned || "N/A";
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "N/A";
    }
  }

  return "N/A";
}

export function findFirstStringByPattern(
  values: Record<string, unknown>,
  pattern: RegExp,
): string {
  for (const value of Object.values(values)) {
    if (typeof value !== "string") continue;
    const cleaned = value.trim();
    if (!cleaned) continue;
    if (pattern.test(cleaned)) return cleaned;
  }

  return "N/A";
}
