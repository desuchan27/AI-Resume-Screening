import { existsSync, readFileSync } from "node:fs";
import { parse } from "dotenv";
import { defineConfig } from "drizzle-kit";

// drizzle-kit loads .env into process.env before this file runs, so process.env.DATABASE_URL can be a production value.
// The local database is read from .env.local directly; any other database has to be named on purpose with MIGRATE_DATABASE_URL.
function resolveDatabaseUrl(): string {
  if (process.env.MIGRATE_DATABASE_URL) {
    return process.env.MIGRATE_DATABASE_URL;
  }
  const localUrl = existsSync(".env.local")
    ? parse(readFileSync(".env.local")).DATABASE_URL
    : undefined;
  if (!localUrl) {
    throw new Error(
      "Set DATABASE_URL in .env.local, or MIGRATE_DATABASE_URL to target another database.",
    );
  }
  return localUrl;
}

export default defineConfig({
  out: "./drizzle",
  schema: "./src/db/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: resolveDatabaseUrl(),
  },
});
