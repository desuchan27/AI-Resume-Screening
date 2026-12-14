// The Philippines has no daylight saving time, so a fixed offset is exact.
const MANILA_UTC_OFFSET = "+08:00";

// Deadlines are picked as a calendar date and stored as midnight UTC of that date. Applications
// stay open through the end of that date in Manila.
export function isPastDeadline(deadline: Date | null | undefined, now = new Date()): boolean {
  if (!deadline) return false;
  const deadlineDate = deadline.toISOString().slice(0, 10);
  const closesAt = new Date(`${deadlineDate}T23:59:59.999${MANILA_UTC_OFFSET}`);
  return now.getTime() > closesAt.getTime();
}
