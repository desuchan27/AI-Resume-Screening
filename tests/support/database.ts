import { beforeAll, vi } from "vitest";

vi.mock("@/db/drizzle", async () => ({ db: (await import("./test-db")).testDb }));

beforeAll(async () => {
  await (await import("./test-db")).migrateTestDb();
});
