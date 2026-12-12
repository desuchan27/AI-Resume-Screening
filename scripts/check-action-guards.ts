import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

// Every export of a "use server" file is a public HTTP endpoint, so each one must start with a guard
// or be listed in scripts/public-actions.json with the reason it may run without a session.

const SRC_DIR = path.join(process.cwd(), "src");
const ALLOW_LIST_PATH = path.join(process.cwd(), "scripts", "public-actions.json");
const GUARD_CALL = /^(const\s+(\w+|\{[^}]*\})\s*=\s*)?await\s+(requireSession|requireRole|requireCanManage)\s*\(/;

type AllowList = Record<string, Record<string, string>>;

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return listSourceFiles(full);
    return /\.tsx?$/.test(entry) ? [full] : [];
  });
}

function isUseServerFile(sourceFile: ts.SourceFile): boolean {
  const first = sourceFile.statements[0];
  return (
    first !== undefined &&
    ts.isExpressionStatement(first) &&
    ts.isStringLiteral(first.expression) &&
    first.expression.text === "use server"
  );
}

function hasExportModifier(node: ts.Node): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
}

type ExportedAction = { name: string; body: ts.Block | undefined };

function exportedActions(sourceFile: ts.SourceFile): ExportedAction[] {
  const actions: ExportedAction[] = [];
  for (const node of sourceFile.statements) {
    if (ts.isFunctionDeclaration(node) && hasExportModifier(node) && node.name) {
      actions.push({ name: node.name.text, body: node.body });
    } else if (ts.isVariableStatement(node) && hasExportModifier(node)) {
      for (const declaration of node.declarationList.declarations) {
        const init = declaration.initializer;
        const body =
          init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) && ts.isBlock(init.body)
            ? init.body
            : undefined;
        actions.push({ name: declaration.name.getText(sourceFile), body });
      }
    } else if (ts.isExportDeclaration(node) || ts.isExportAssignment(node)) {
      actions.push({ name: node.getText(sourceFile).slice(0, 60), body: undefined });
    }
  }
  return actions;
}

function startsWithGuard(body: ts.Block | undefined, sourceFile: ts.SourceFile): boolean {
  const first = body?.statements[0];
  return first !== undefined && GUARD_CALL.test(first.getText(sourceFile));
}

function checkActionGuards(): number {
  const allowList = JSON.parse(readFileSync(ALLOW_LIST_PATH, "utf8")) as AllowList;
  const problems: string[] = [];
  const allowedSeen = new Set<string>();
  let checked = 0;

  for (const file of listSourceFiles(SRC_DIR)) {
    const relative = path.relative(process.cwd(), file).split(path.sep).join("/");
    const sourceFile = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    if (!isUseServerFile(sourceFile)) continue;

    for (const action of exportedActions(sourceFile)) {
      checked++;
      const reason = allowList[relative]?.[action.name];
      if (reason) {
        allowedSeen.add(`${relative}#${action.name}`);
        if (startsWithGuard(action.body, sourceFile)) {
          problems.push(`${relative}: ${action.name} is guarded but still on the public allow-list; remove it from the list`);
        }
        continue;
      }
      if (!startsWithGuard(action.body, sourceFile)) {
        problems.push(`${relative}: ${action.name} must start with await requireSession(), requireRole(...) or requireCanManage(...)`);
      }
    }
  }

  for (const [file, names] of Object.entries(allowList)) {
    for (const name of Object.keys(names)) {
      if (!allowedSeen.has(`${file}#${name}`)) {
        problems.push(`scripts/public-actions.json: ${file}#${name} is not an exported action; remove it from the list`);
      }
    }
  }

  if (problems.length > 0) {
    console.error(`Server action guard check failed (${problems.length}):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    return 1;
  }
  console.log(`Server action guard check passed: ${checked} exported actions, ${allowedSeen.size} public by allow-list.`);
  return 0;
}

process.exitCode = checkActionGuards();
