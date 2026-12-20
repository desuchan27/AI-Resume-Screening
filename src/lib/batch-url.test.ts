import assert from "node:assert/strict";
import { test } from "vitest";
import { formatBatchUrl, parseBatchUrl, parseClosedAtFromUrl } from "@/lib/batch-url";

test("a batch link opens its batch whatever time of day it was closed", () => {
  for (const closedAt of ["2026-12-18T00:00:00Z", "2026-12-18T06:00:00Z", "2026-12-18T20:00:00Z"]) {
    const batch = { closedAt: new Date(closedAt), id: "batch-xyz" };
    const { dateStr, suffix } = parseBatchUrl(formatBatchUrl(batch));
    const { start, end } = parseClosedAtFromUrl(dateStr);
    assert.equal(suffix, "xyz");
    assert.ok(batch.closedAt >= start && batch.closedAt <= end, `${closedAt} fell outside its day`);
  }
});

test("a key without a suffix is read as a bare date", () => {
  assert.deepEqual(parseBatchUrl("2026-12-18"), { dateStr: "2026-12-18", suffix: "" });
});
