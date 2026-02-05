/**
 * Format closedAt date for URL (YYYY-MM-DD)
 */
export function formatClosedAtForUrl(date: Date): string {
  return date.toISOString().split('T')[0]; // e.g., "2026-02-05"
}

/**
 * Parse closedAt from URL format back to Date range for querying
 */
export function parseClosedAtFromUrl(dateStr: string): { start: Date; end: Date } {
  const date = new Date(dateStr);
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

/**
 * Generate history link for a job.
 * Links to /history/[slug] which redirects to the latest batch.
 * Optionally, provide a specific closedAt date for a direct link.
 */
export function getHistoryLink(slug: string, closedAt?: Date): string {
  if (closedAt) {
    return `/history/${slug}/${formatClosedAtForUrl(closedAt)}`;
  }
  return `/history/${slug}`;
}
