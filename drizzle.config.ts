import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// A DATABASE_URL already set in the shell wins over .env.local (dotenv never overrides), which is how production migrations are run.
config({ path: ".env.local", quiet: true });

export default defineConfig({
  out: "./drizzle",
  schema: "./src/db/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
