import { test } from "node:test";
import assert from "node:assert/strict";
import { assignableRoles, canManage, hasAtLeast, ROLES, type Role } from "@/lib/roles";

test("rank order is OWNER > SUPERADMIN > ADMIN", () => {
  assert.equal(hasAtLeast("OWNER", "SUPERADMIN"), true);
  assert.equal(hasAtLeast("OWNER", "ADMIN"), true);
  assert.equal(hasAtLeast("SUPERADMIN", "ADMIN"), true);
  assert.equal(hasAtLeast("SUPERADMIN", "OWNER"), false);
  assert.equal(hasAtLeast("ADMIN", "SUPERADMIN"), false);
  for (const role of ROLES) assert.equal(hasAtLeast(role, role), true);
});

test("unknown or missing roles are refused", () => {
  for (const bad of [undefined, null, "", "owner", "ROOT"]) {
    assert.equal(hasAtLeast(bad, "ADMIN"), false);
    assert.deepEqual(assignableRoles(bad), []);
    assert.equal(canManage(bad, "ADMIN"), false);
    assert.equal(canManage("OWNER", bad), false);
  }
});

const MANAGE: Record<Role, Record<Role, boolean>> = {
  OWNER: { OWNER: false, SUPERADMIN: true, ADMIN: true },
  SUPERADMIN: { OWNER: false, SUPERADMIN: false, ADMIN: true },
  ADMIN: { OWNER: false, SUPERADMIN: false, ADMIN: false },
};

for (const actor of ROLES) {
  for (const target of ROLES) {
    test(`${actor} ${MANAGE[actor][target] ? "can" : "cannot"} manage ${target}`, () => {
      assert.equal(canManage(actor, target), MANAGE[actor][target]);
    });
  }
}

test("roles each actor may create or assign", () => {
  assert.deepEqual(assignableRoles("OWNER"), ["SUPERADMIN", "ADMIN"]);
  assert.deepEqual(assignableRoles("SUPERADMIN"), ["SUPERADMIN", "ADMIN"]);
  assert.deepEqual(assignableRoles("ADMIN"), []);
  for (const actor of ROLES) assert.equal(assignableRoles(actor).includes("OWNER"), false);
});

test("a superadmin can give the superadmin role but can't manage superadmins", () => {
  assert.equal(assignableRoles("SUPERADMIN").includes("SUPERADMIN"), true);
  assert.equal(canManage("SUPERADMIN", "SUPERADMIN"), false);
});
