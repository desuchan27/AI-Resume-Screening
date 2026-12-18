import { vi } from "vitest";
import { db } from "@/db/drizzle";
import { applicationFormGroup, applicationFormItem, jobRequirement } from "@/db/schema";
import { env } from "@/env";
import { signRequest } from "@/lib/portal-signature";

type RouteHandler = (
  req: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

export type Applicant = { applicantIp: string; applicantSession: string };

export function newApplicant(): Applicant {
  return { applicantIp: "203.0.113.10", applicantSession: crypto.randomUUID() };
}

// Signed the way the portal signs, so these tests exercise the real authentication path.
export async function callRoute(
  handler: RouteHandler,
  options: {
    method?: "GET" | "POST" | "DELETE";
    path: string;
    body?: unknown;
    params?: Record<string, string>;
    applicant?: Applicant;
    signed?: boolean;
  },
) {
  const method = options.method ?? (options.body === undefined ? "GET" : "POST");
  const body = options.body === undefined ? "" : JSON.stringify(options.body);
  const headers =
    options.signed === false
      ? {}
      : signRequest(
          { method, path: options.path, body, ...(options.applicant ?? {}) },
          env.PORTAL_API_SECRET,
        );
  const response = await handler(
    new Request(`http://localhost:3001${options.path}`, {
      method,
      headers: { "content-type": "application/json", ...headers },
      body: body || undefined,
    }),
    { params: Promise.resolve(options.params ?? {}) },
  );
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

export async function insertBasicForm(jobId: string) {
  const groupId = crypto.randomUUID();
  await db
    .insert(applicationFormGroup)
    .values({ id: groupId, jobPostingId: jobId, title: "Basic" });
  const items = [
    { fieldKey: "first_name", label: "First name" },
    { fieldKey: "last_name", label: "Last name" },
    { fieldKey: "email", label: "Email" },
    { fieldKey: "phone", label: "Phone" },
  ];
  await db
    .insert(applicationFormItem)
    .values(items.map((item, order) => ({ id: crypto.randomUUID(), groupId, order, ...item })));
}

export async function insertRequirement(jobId: string, name = "Resume") {
  const [row] = await db
    .insert(jobRequirement)
    .values({ id: crypto.randomUUID(), jobPostingId: jobId, name, fileTypes: ["pdf"] })
    .returning();
  return row;
}

// With email off outside production, the code is printed for the developer; tests read it there.
export function captureVerificationCodes(): () => string | undefined {
  const lines: string[] = [];
  vi.spyOn(console, "info").mockImplementation((line: string) => lines.push(String(line)));
  return () => {
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const match = /code for .+: (\d{6})/.exec(lines[i]);
      if (match) return match[1];
    }
    return undefined;
  };
}
