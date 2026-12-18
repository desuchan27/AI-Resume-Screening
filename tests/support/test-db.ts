import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/db/schema";

// One in-process Postgres per test file (Vitest gives each file its own module graph), built from the
// same migrations production runs. Nothing here can reach a real database.
const client = new PGlite();
export const testDb = drizzle(client, { schema });

let migrated: Promise<void> | undefined;

export function migrateTestDb(): Promise<void> {
  migrated ??= migrate(testDb, { migrationsFolder: "drizzle" });
  return migrated;
}
