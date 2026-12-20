import { sql } from "drizzle-orm";
import { db } from "@/db/drizzle";

// Read-only. Run before migration 0004 on a database with real applications: its unique index on
// (job, lower(email)) for the current round fails if any of these groups exist.
async function reportDuplicateApplications(): Promise<void> {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://unset").host;
  console.log(`database host: ${host}\n`);

  const { rows } = await db.execute<{ job: string; email: string; count: number; ids: string }>(sql`
    select coalesce(p.slug, a.job_posting_id) as job, lower(a.email) as email, count(*)::int as count,
           string_agg(a.id || ' (' || to_char(a.created_at, 'YYYY-MM-DD HH24:MI') || ')', ', ' order by a.created_at) as ids
    from job_application a
    left join job_posting p on p.id = a.job_posting_id
    where a.batch_id is null
    group by 1, 2
    having count(*) > 1
    order by 1, 2
  `);

  if (rows.length === 0) {
    console.log("No duplicate current-round applications. Migration 0004 can be applied.");
    return;
  }
  console.table(rows);
  console.log(
    `${rows.length} group(s). Keep the newest application in each and delete the others before migrating.`,
  );
}

reportDuplicateApplications()
  .catch((error) => {
    console.error("Failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$client.end());
