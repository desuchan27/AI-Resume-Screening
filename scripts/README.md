# scripts

One-off data jobs (backfills, migrations of existing rows, clean-ups). They are never exposed as routes: anything that changes data runs from a terminal, by a person, on purpose.

## Running a script

```bash
npx tsx --env-file=<env file> scripts/<name>.ts            # dry run: reports what it would change
npx tsx --env-file=<env file> scripts/<name>.ts --apply    # writes
```

- Scripts connect to the `DATABASE_URL` they are given. `--env-file` wins over `.env`, so point it at the database you mean to change (for example a `.env.local` with the local Docker database). Without `--env-file`, the script uses whatever `.env` holds, so check which database that is first.
- Always run the dry run first and read its output.
- Before `--apply` against production, take a fresh backup (`pg_dump -Fc`, see the backup steps in `architecture-docs`).

## Writing a script

- File name in kebab-case, describing the job: `backfill-<what>.ts`, `cleanup-<what>.ts`.
- Import app code through `@/` (`@/db/drizzle`, `@/db/schema`).
- Default to a dry run. Write only when `process.argv.includes("--apply")`.
- Make it safe to run twice: skip rows that are already done.
- Use `db.transaction` for multi-step writes.
- Print a summary at the end (rows scanned, changed, skipped).

## Scripts

| Script                                 | What it does                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `backfill-application-form-builder.ts` | Copies each job's legacy `job_posting.application_form_schema` JSON into the `application_form_group` and `application_form_item` tables. Skips jobs that already have groups or have no legacy schema.                                                                                                                                                                |
| `report-duplicate-applications.ts`     | Read-only. Lists current-round applications that share a job and email (case-insensitive). Run before migration `0004_submission_integrity`, whose unique index fails while any exist; keep the newest in each group.                                                                                                                                                  |
| `seed-dev.ts`                          | Fills an empty local database with three accounts, one per role (`owner@`, `superadmin@`, `admin@example.com`, password `dev-password-123`), an `ACTIVE` and a `DRAFT` job, and four applicants, three with a sample analysis ranked by the real SAW code. Refuses any host other than `localhost`. Skips if already seeded. `npm run db:seed` runs it with `--apply`. |
| `list-admin-accounts.ts`               | Read-only. Lists every account with its role, creation date and whether an invitation email was logged for it, and marks accounts to check: no invitation or setup email and not the first-run account, so possibly created through the old open sign-up. Review them and delete unknown ones in Settings → Admins.                                                    |
| `mark-baseline-applied.ts`             | Records `drizzle/0000_baseline.sql` in `drizzle.__drizzle_migrations` without running it, for a database built before the baseline (production). Refuses empty databases and databases already at the baseline. Afterwards `drizzle-kit migrate` has nothing to apply.                                                                                                 |
| `promote-owner.ts`                     | Run once after the SEC-09 deploy. `--email <address>` names the account to make `OWNER`; it must be a SUPERADMIN unless `--allow-admin` is given. Refuses if an owner already exists. Prints the role change, and the number of open invitations from the old flow (their links stop working; re-add those people). Dry run unless `--apply`.                          |
