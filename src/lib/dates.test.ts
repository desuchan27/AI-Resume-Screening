import { test } from "node:test";
import assert from "node:assert/strict";
import { isPastDeadline } from "@/lib/dates";

const deadline = new Date("2026-12-20");

test("no deadline never closes", () => {
  assert.equal(isPastDeadline(null), false);
  assert.equal(isPastDeadline(undefined), false);
});

test("open through the end of the deadline date in Manila", () => {
  assert.equal(isPastDeadline(deadline, new Date("2026-12-20T00:00:00+08:00")), false);
  assert.equal(isPastDeadline(deadline, new Date("2026-12-20T23:59:59+08:00")), false);
});

test("closed from midnight Manila time after the deadline date", () => {
  assert.equal(isPastDeadline(deadline, new Date("2026-12-21T00:00:00+08:00")), true);
  assert.equal(isPastDeadline(deadline, new Date("2026-12-20T16:00:00Z")), true);
});
