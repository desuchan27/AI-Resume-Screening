# AI Resume Screening (admin)

Recruiter dashboard for posting jobs, screening applicants and ranking them. Applicants apply through the separate [job-screening-portal](https://github.com/desuchan27/Job-Screening-Portal); this app owns the database, the screening (Gemini qualification scoring ranked with SAW, Simple Additive Weighting), email and file storage.

Next.js (App Router) · React 19 · TypeScript · PostgreSQL with Drizzle ORM · better-auth · Tailwind CSS v4

## Local setup

Needs Node.js 20.9+ and Docker Desktop.

```bash
npm ci
cp .env.example .env.local     # then set BETTER_AUTH_SECRET and PORTAL_API_SECRET
npm run db:up                  # Postgres 17 in Docker on localhost:5433
npm run db:migrate             # builds the schema from drizzle/
npm run db:seed                # sample admins, jobs and applicants
npm run dev                    # http://localhost:3000
```

Sign in with `superadmin@example.com` or `admin@example.com`, password `dev-password-123`. The seed refuses to run against anything but a local database.

### Optional services

The app runs without any third-party key. Leave a key empty in `.env.local` to turn that feature off:

| Key                 | Without it                                                                       |
| ------------------- | -------------------------------------------------------------------------------- |
| `GEMINI_API_KEY`    | Applications are saved with no AI analysis; document text extraction is skipped. |
| `RESEND_API_KEY`    | No email is sent (invitations, password resets, applicant notices).              |
| `UPLOADTHING_TOKEN` | File uploads are unavailable.                                                    |

### Running the portal against this app

The portal reads the same local database (`DATABASE_URL` from `.env.example` here) and calls this app's API. Start this app on port 3000, then the portal on 3001; its README has the steps.

The portal's server calls `/api/public/v1/*` with requests signed by `PORTAL_API_SECRET` (HMAC-SHA256 over the timestamp, method, path, body hash and applicant headers; five-minute window). Set the same value in both apps. The request and response shapes are in `src/server/public-api/contract.ts`. To call the API by hand:

```bash
npm run api:request -- GET jobs
npm run api:request -- GET jobs/frontend-developer
```

## Database

`src/db/schema.ts` is the only schema source. To change it:

1. Edit `src/db/schema.ts`.
2. `npx drizzle-kit generate --name <what-changed>` and review the new SQL in `drizzle/`.
3. `npm run db:migrate`.

Never edit a migration that has been applied, and don't use `drizzle-kit push`. drizzle-kit always uses `DATABASE_URL` from `.env.local`. To migrate another database (production, after a backup), name it explicitly: `MIGRATE_DATABASE_URL=<url> npx drizzle-kit migrate`.

Start over with an empty local database:

```bash
docker compose down -v && npm run db:up && npm run db:migrate && npm run db:seed
```

One-off data scripts live in [`scripts/`](scripts/README.md).

## Environments

|                             | Development                               | Production              |
| --------------------------- | ----------------------------------------- | ----------------------- |
| Env values                  | `.env.local` (git-ignored)                | Vercel project settings |
| Database                    | Docker Postgres from `docker-compose.yml` | Supabase                |
| Gemini, Resend, UploadThing | off (empty keys) unless you add your own  | production keys         |
