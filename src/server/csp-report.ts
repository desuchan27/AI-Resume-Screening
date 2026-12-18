// The portal keeps an identical copy (see shared-files.md in architecture-docs).

const MAX_REPORT_BYTES = 10 * 1024;
const REPORTS_PER_MINUTE = 30;
const MAX_TRACKED_CLIENTS = 1000;

export interface CspViolation {
  directive: string;
  blocked: string;
  page: string;
  source: string;
  disposition: string;
}

const recentReports = new Map<string, { count: number; resetAt: number }>();

// Per server instance only: this protects the logs from a flood, not a resource worth a shared store.
export function isReportRateLimited(client: string, now = Date.now()): boolean {
  if (recentReports.size > MAX_TRACKED_CLIENTS) {
    for (const [key, entry] of recentReports) if (entry.resetAt <= now) recentReports.delete(key);
  }
  const entry = recentReports.get(client);
  if (!entry || entry.resetAt <= now) {
    recentReports.set(client, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > REPORTS_PER_MINUTE;
}

export async function readCspViolations(request: Request): Promise<CspViolation[]> {
  const text = await readCappedText(request, MAX_REPORT_BYTES);
  if (!text) return [];
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return [];
  }
  // Older browsers send { "csp-report": {...} }; the Reporting API sends [{ type, body }].
  const reports = Array.isArray(body)
    ? body
        .filter((entry) => field(entry, "type") === "csp-violation")
        .map((entry) => field(entry, "body"))
    : [isRecord(body) ? body["csp-report"] : undefined];
  return reports.filter(isRecord).map(toViolation);
}

async function readCappedText(request: Request, maxBytes: number): Promise<string | null> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes || !request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

// Keeps only what is needed to tune the policy: page URLs can carry setup and reset tokens.
function toViolation(report: Record<string, unknown>): CspViolation {
  return {
    directive: text(report, "effectiveDirective", "effective-directive", "violated-directive"),
    blocked: originOnly(text(report, "blockedURL", "blocked-uri")),
    page: firstPathSegment(text(report, "documentURL", "document-uri")),
    source: originOnly(text(report, "sourceFile", "source-file")),
    disposition: text(report, "disposition") || "unknown",
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function field(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined;
}

function text(report: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = report[key];
    if (typeof value === "string" && value) return value.slice(0, 200);
  }
  return "";
}

function originOnly(value: string): string {
  if (!value.includes("://")) return value;
  try {
    return new URL(value).origin;
  } catch {
    return "invalid-url";
  }
}

function firstPathSegment(value: string): string {
  try {
    return `/${new URL(value).pathname.split("/")[1] ?? ""}`;
  } catch {
    return "";
  }
}
