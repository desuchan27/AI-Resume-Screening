// No "server-only" import: the scripts in scripts/ load this with tsx, outside Next's bundler, where that guard
// throws. The server code that uses it is server-only itself.
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@/db/schema";
import { env } from "@/env";

export const db = drizzle(env.DATABASE_URL, { schema });
