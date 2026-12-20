import { findServerActions, readPublicAllowList, type ServerAction } from "./lib/server-actions";

// Every export of a "use server" file is a public HTTP endpoint, so each one must be guarded: built
// with defineAction({ access: ... }) or starting with a guard call. Actions with access "public" (or no
// guard) must be listed in scripts/public-actions.json with the reason they may run without a session.
// tests/integration/action-guards.test.ts calls every action to prove the guards hold at runtime.

const GUARD_CALL =
  /^(const\s+(\w+|\{[^}]*\})\s*=\s*)?await\s+(requireSession|requireRole|requireCanManage)\s*\(/;

function isGuarded(action: ServerAction): boolean {
  if (action.access !== undefined) return action.access !== "" && action.access !== '"public"';
  return action.firstStatement !== undefined && GUARD_CALL.test(action.firstStatement);
}

function checkActionGuards(): number {
  const allowList = readPublicAllowList();
  const actions = findServerActions();
  const problems: string[] = [];
  const allowedSeen = new Set<string>();

  for (const action of actions) {
    const reason = allowList[action.file]?.[action.name];
    if (reason) {
      allowedSeen.add(`${action.file}#${action.name}`);
      if (isGuarded(action)) {
        problems.push(
          `${action.file}: ${action.name} is guarded but still on the public allow-list; remove it from the list`,
        );
      }
      continue;
    }
    if (!isGuarded(action)) {
      problems.push(
        `${action.file}: ${action.name} must use defineAction with a non-public access, or start with await requireSession(), requireRole(...) or requireCanManage(...)`,
      );
    }
  }

  for (const [file, names] of Object.entries(allowList)) {
    for (const name of Object.keys(names)) {
      if (!allowedSeen.has(`${file}#${name}`)) {
        problems.push(
          `scripts/public-actions.json: ${file}#${name} is not an exported action; remove it from the list`,
        );
      }
    }
  }

  if (problems.length > 0) {
    console.error(`Server action guard check failed (${problems.length}):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    return 1;
  }
  console.log(
    `Server action guard check passed: ${actions.length} exported actions, ${allowedSeen.size} public by allow-list.`,
  );
  return 0;
}

process.exitCode = checkActionGuards();
