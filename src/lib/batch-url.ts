// The URL date is the UTC day formatBatchUrl wrote, so the range is read in UTC too; local hours would
// miss batches closed while the server's local date differs from UTC.
export function parseClosedAtFromUrl(dateStr: string): { start: Date; end: Date } {
  const start = new Date(`${dateStr}T00:00:00.000Z`);
  const end = new Date(`${dateStr}T23:59:59.999Z`);
  return { start, end };
}

/**
 * Format batch URL: YYYY-MM-DD-xxx (last 3 chars of ID)
 */
export function formatBatchUrl(batch: { closedAt: Date; id: string }): string {
  const datePart = batch.closedAt.toISOString().split("T")[0];
  const suffix = batch.id.slice(-3);
  return `${datePart}-${suffix}`;
}

/**
 * Parse batch URL to extract date and ID suffix
 */
export function parseBatchUrl(urlSlug: string): { dateStr: string; suffix: string } {
  // Format: YYYY-MM-DD-xxx
  const parts = urlSlug.split("-");
  if (parts.length >= 4) {
    const suffix = parts.pop() || "";
    const dateStr = parts.join("-");
    return { dateStr, suffix };
  }
  return { dateStr: urlSlug, suffix: "" };
}

/**
 * Generate history link for a job.
 * Links to /history/[slug] which redirects to the latest batch.
 * Optionally, provide a specific batch for a direct link.
 * Note: Provide full batch object if possible to use new URL format.
 */
export function getHistoryLink(slug: string, batch?: { closedAt: Date; id: string }): string {
  if (batch) {
    return `/history/${slug}/${formatBatchUrl(batch)}`;
  }
  return `/history/${slug}`;
}
