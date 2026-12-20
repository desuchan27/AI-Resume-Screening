# AGENTS.md — ai-resume-screening (Admin / Screening API)

Rules for anyone (human or AI agent) changing this codebase. If code disagrees with this file, this file wins and the code gets fixed.

This file defines the **target** standard, not a description of the current code. Existing code is migrated through the roadmap in `architecture-docs/AI-system-resume/`. Never copy a pattern from existing code that breaks these rules; new and touched code follows this file.

## Role of this app

- Authenticated admin dashboard for recruiters. Roles rank `OWNER` > `SUPERADMIN` > `ADMIN`; the matrix lives in `src/lib/roles.ts`.
- Owner of the database schema, AI screening (Gemini), SAW scoring, email (Resend) and file storage (UploadThing).
- Exposes a **narrow public API** consumed only by `job-screening-portal`. Nothing else is public.

## Stack

| Concern    | Choice                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------- |
| Framework  | Next.js (App Router) + React 19, TypeScript `strict`                                         |
| Styling    | Tailwind CSS v4                                                                              |
| Database   | PostgreSQL via Drizzle ORM (`src/db/schema.ts` is the only schema source)                    |
| Auth       | better-auth (email + password, sign-up disabled; accounts created by an owner or superadmin) |
| Validation | zod, on every server boundary                                                                |
| AI         | `@google/genai` (server only)                                                                |
| Email      | Resend (server only)                                                                         |
| Files      | UploadThing (server-side auth middleware required)                                           |

Keep `next`, `react`, `react-dom`, `better-auth` and `drizzle-orm` on current patched releases. Run `npm audit --omit=dev` before every release; no unresolved high or critical advisories.

## Folder structure

```
src/
  app/                      routes only: page.tsx, layout.tsx, loading.tsx, error.tsx, route.ts
    (auth)/                 login, reset-password, setup-password, getting-started
    (dashboard)/            everything behind a session
    api/
      auth/[...all]/        better-auth handler
      public/v1/            the ONLY unauthenticated-by-session routes (portal API)
      uploadthing/
  components/
    ui/                     generic primitives (button, input, modal, badge)
    <feature>/              feature components (applicant, job, interview, email)
  lib/                      pure helpers, no I/O, safe on client and server
  server/
    auth/                   session + role guards (requireSession, requireRole, requireCanManage)
    data/                   read functions returning DTOs, `import "server-only"`
    actions/                "use server" mutations, one file per feature
    services/               gemini, email, uploadthing, saw: `import "server-only"`
  db/                       drizzle client + schema
  emails/                   email templates
  env.ts                    zod-validated environment
  types/
drizzle/                    generated migrations only (no hand-written schema copies)
scripts/                    one-off scripts run with tsx, never exposed as routes
```

## Naming

| Thing                | Convention                            | Example                                     |
| -------------------- | ------------------------------------- | ------------------------------------------- |
| Files and folders    | kebab-case                            | `applicant-status-controls.tsx`             |
| React components     | PascalCase, named export              | `export function ApplicantStatusControls()` |
| Hooks                | `use-` file, `useX` export            | `use-auth.ts` → `useAuth`                   |
| Functions, variables | camelCase                             | `getApplicationById`                        |
| Constants            | SCREAMING_SNAKE_CASE                  | `MAX_UPLOAD_BYTES`                          |
| Types, interfaces    | PascalCase, no `I` prefix             | `ApplicationDto`                            |
| DB tables (Drizzle)  | camelCase export, snake_case SQL name | `jobApplication` → `job_application`        |
| Server actions       | verb first                            | `updateApplicationStatus`, `inviteAdmin`    |
| Route params         | camelCase                             | `[applicantId]`                             |

Default exports only where Next.js requires them (`page`, `layout`, `route`, `error`, `loading`, `not-found`).

## Components

- Server Components by default. Add `"use client"` only to the smallest leaf that needs state, effects or browser APIs.
- Pages fetch data on the server through `src/server/data/*` and pass DTOs down as props. No `useEffect` + server action to load page data.
- One component per file. A file over ~300 lines is a sign to split (`job-form.tsx` must be broken up).
- No duplicated helpers. Shared logic (e.g. `normalizeFieldKey`) lives once in `src/lib`.
- Use `next/image` for images, `next/link` for navigation.

## Security rules (non-negotiable)

1. **Every server action authenticates.** The first line of every exported function in a `"use server"` file is `await requireSession()`, `await requireRole("SUPERADMIN")` or, for actions on another account, `await requireCanManage(id)`. `npm run check:actions` enforces it. A `"use server"` file is a public HTTP endpoint; treat it as one.
2. **Never export internal helpers from a `"use server"` file.** Email senders, password-reset senders, SAW recompute, Gemini calls live in `src/server/services/*` with `import "server-only"`, never in `"use server"` files.
3. **Validate every input with zod** in actions and route handlers. Never trust IDs, enums, URLs, or object shapes from the client.
4. **Return DTOs, not rows.** Data functions select only the columns the UI needs. Never return `session`, `account`, password hashes, tokens, or full `user` rows.
5. **Authorization is checked in the data layer**, not only in `proxy.ts`. `proxy.ts` is an optimistic redirect, not a security boundary.
6. **Sign-up is disabled** (`emailAndPassword.disableSignUp: true`). Accounts are created only by `src/server/services/admin-accounts.ts`: an owner or superadmin adds the profile and the new admin sets a password from a one-time link, or the first-run flow creates the single `OWNER` while the `user` table is empty. Never create users through a better-auth endpoint.
7. **Public API (`/api/public/v1/*`)**
   - Authenticated server-to-server with a shared secret (`PORTAL_API_SECRET`) or HMAC signature. Never called from a browser.
   - No `Access-Control-Allow-Origin: *`. No CORS at all unless a browser genuinely needs it.
   - Only `ACTIVE` jobs inside their deadline are readable or submittable.
   - Rate limited per IP and per email.
8. **No SSRF.** Server code fetches only URLs whose host is on an allow-list (UploadThing hosts) and that belong to a file this system issued. Enforce size and timeout limits on every fetch.
9. **Escape all user data in HTML.** Email templates escape every interpolated value. Admin-authored template bodies are sanitized before storage and before rendering. `dangerouslySetInnerHTML` only with sanitized input, preferably inside a sandboxed `<iframe srcdoc>`.
10. **Uploads** go through UploadThing middleware that checks session (admin) or a signed upload ticket (portal). Deletion is only allowed for files the caller owns.
11. **Errors**: log details server-side, return a generic message and a stable error code to the client. Never return `String(error)` or `error.message` from the database or SDKs.
12. **Secrets** only in `.env*` (git-ignored) and read through `src/env.ts`. `NEXT_PUBLIC_*` is for non-secret values only. Never point local development at the production database.
13. **No state-changing GET routes.** Migrations and backfills are scripts in `scripts/`, not API routes.
14. **AI prompts**: applicant-provided text and documents are untrusted. Wrap them in clear delimiters, never let them override instructions, and validate Gemini output with a zod schema before saving.
15. Security headers are set in `next.config.ts` (CSP, `X-Frame-Options: DENY`, `Referrer-Policy`, `X-Content-Type-Options`, `Permissions-Policy`).

## Server action shape

```ts
"use server";

import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { updateStatus } from "@/server/data/application";

const input = z.object({
  applicationId: z.string().uuid(),
  status: z.enum(["PENDING", "QUALIFIED", "UNQUALIFIED", "WAITLISTED", "INTERVIEW"]),
});

export async function updateApplicationStatus(raw: unknown) {
  await requireRole("ADMIN");
  const data = input.parse(raw);
  await updateStatus(data);
  revalidatePath(`/recruitment`);
  return { ok: true } as const;
}
```

Actions return `{ ok: true, data? }` or `{ ok: false, code, message }`. Never throw raw errors to the client.

## Code style

- No comments by default. Write code whose names explain it. Allowed: a short _why_ comment for non-obvious business rules, security decisions, or workarounds. Never narrate _what_ the code does, never leave commented-out code, never leave AI chat leftovers ("Let me fix…", "New field for…").
- No `any`, no `eslint-disable` without a one-line reason on the same line.
- No `console.log`. Use `src/lib/logger.ts`; `console.error` only inside it.
- Prefer early returns over nested `if`.
- Double quotes, semicolons, 2-space indent, trailing commas (Prettier defaults). Run `npm run lint` and `npm run typecheck` before committing.
- Dates and times are stored in UTC; convert to Asia/Manila only for display.

## Database

- `src/db/schema.ts` is the single source of truth. Changes go through `drizzle-kit generate` and a reviewed migration in `drizzle/`.
- Never edit an applied migration. Never run `drizzle-kit push` against production.
- Until SEC-10 (baseline migration) lands, production is still managed with `drizzle-kit push`, and the old files in `drizzle/` can't rebuild the schema. Don't run `drizzle-kit migrate` against production before SEC-10.
- Multi-step writes use `db.transaction`.
- Use parameterized queries only (Drizzle builders or `sql` template). No string-built SQL.

## Repository hygiene

- Do not commit build logs, lint dumps, `tsconfig.tsbuildinfo`, or scratch notes (`build-output.txt`, `.eslintrc-fixes.md`, empty `auth-schema.ts`).
- One feature per branch, PR into `main`, no direct pushes to `main`.
- Roadmap work is tracked as issues in this repo. Branch names are `<ID>-<slug>`, e.g. `SEC-03-auth-guards-on-every-server-action`; the PR says `Closes #NN`.
- Commit messages: `type(scope): summary` (`feat`, `fix`, `refactor`, `chore`, `docs`, `security`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
