import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { db } from "@/db/drizzle";

const APPLY = process.argv.includes("--apply");
const MIGRATIONS_DIR = path.join(process.cwd(), "drizzle");
const BASELINE_TAG = "0000_baseline";

type JournalEntry = { tag: string; when: number };

function readBaseline() {
  const journal = JSON.parse(
    readFileSync(path.join(MIGRATIONS_DIR, "meta", "_journal.json"), "utf8"),
  ) as {
    entries: JournalEntry[];
  };
  const entry = journal.entries.find((e) => e.tag === BASELINE_TAG);
  if (!entry) {
    throw new Error(`${BASELINE_TAG} is not in drizzle/meta/_journal.json`);
  }
  const fileContents = readFileSync(path.join(MIGRATIONS_DIR, `${BASELINE_TAG}.sql`)).toString();
  // Same hash and timestamp drizzle-orm's migrator records, so `drizzle-kit migrate` treats the baseline as applied.
  return { hash: createHash("sha256").update(fileContents).digest("hex"), when: entry.when };
}

async function tableExists(qualifiedName: string): Promise<boolean> {
  const result = await db.execute(
    sql`select to_regclass(${qualifiedName}) is not null as "exists"`,
  );
  return Boolean(result.rows[0]?.exists);
}

async function markBaselineApplied(): Promise<void> {
  const baseline = readBaseline();
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://unset").host;
  console.log(`database host: ${host}`);
  console.log(
    `baseline: ${BASELINE_TAG} when=${baseline.when} hash=${baseline.hash.slice(0, 12)}…`,
  );

  // Marking an empty database would hide a missing schema; this is only for databases built before the baseline.
  if (!(await tableExists("public.job_application"))) {
    throw new Error(
      "public.job_application does not exist: build this database with `drizzle-kit migrate` instead",
    );
  }

  let rows: { created_at: string | number }[] = [];
  if (await tableExists("drizzle.__drizzle_migrations")) {
    const result = await db.execute(
      sql`select created_at from drizzle.__drizzle_migrations order by created_at desc`,
    );
    rows = result.rows as { created_at: string | number }[];
  }
  const latest = rows.length > 0 ? Number(rows[0].created_at) : null;
  console.log(
    `existing migration rows: ${rows.length}${latest === null ? "" : `, latest created_at=${latest}`}`,
  );

  if (latest !== null && latest >= baseline.when) {
    console.log("Already at or past the baseline. Nothing to do.");
    return;
  }

  if (!APPLY) {
    console.log(
      "\nDry run: would create drizzle.__drizzle_migrations if missing and insert the baseline row.",
    );
    console.log("Pass --apply to write.");
    return;
  }

  await db.transaction(async (tx) => {
    await tx.execute(sql`create schema if not exists drizzle`);
    await tx.execute(sql`
      create table if not exists drizzle.__drizzle_migrations (
        id serial primary key,
        hash text not null,
        created_at bigint
      )
    `);
    await tx.execute(
      sql`insert into drizzle.__drizzle_migrations (hash, created_at) values (${baseline.hash}, ${baseline.when})`,
    );
  });
  console.log("\nBaseline recorded. `drizzle-kit migrate` should now report nothing to apply.");
}

markBaselineApplied()
  .catch((error) => {
    console.error("Failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$client.end());
