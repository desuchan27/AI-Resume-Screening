import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

// Finds every export of every "use server" file under src/. Shared by scripts/check-action-guards.ts
// (static check) and tests/integration/action-guards.test.ts (calls each action without a session).

export type ServerAction = {
  /** Repo-relative path with forward slashes, as used in scripts/public-actions.json. */
  file: string;
  name: string;
  /** For `defineAction({ access })`, the access value as written; "" if missing; undefined otherwise. */
  access?: string;
  /** For a plain exported function, its first statement as written. */
  firstStatement?: string;
};

export type PublicAllowList = Record<string, Record<string, string>>;

export function readPublicAllowList(root = process.cwd()): PublicAllowList {
  return JSON.parse(
    readFileSync(path.join(root, "scripts", "public-actions.json"), "utf8"),
  ) as PublicAllowList;
}

export function findServerActions(root = process.cwd()): ServerAction[] {
  return listSourceFiles(path.join(root, "src")).flatMap((file) => {
    const sourceFile = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    if (!isUseServerFile(sourceFile)) return [];
    const relative = path.relative(root, file).split(path.sep).join("/");
    return exportedActions(sourceFile).map((action) => ({ file: relative, ...action }));
  });
}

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
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  );
}

function defineActionAccess(
  init: ts.Expression | undefined,
  sourceFile: ts.SourceFile,
): string | undefined {
  if (!init || !ts.isCallExpression(init) || init.expression.getText(sourceFile) !== "defineAction")
    return undefined;
  const config = init.arguments[0];
  if (!config || !ts.isObjectLiteralExpression(config)) return "";
  const access = config.properties.find(
    (property) =>
      ts.isPropertyAssignment(property) && property.name.getText(sourceFile) === "access",
  );
  return access && ts.isPropertyAssignment(access) ? access.initializer.getText(sourceFile) : "";
}

function exportedActions(sourceFile: ts.SourceFile): Omit<ServerAction, "file">[] {
  const actions: Omit<ServerAction, "file">[] = [];
  const firstStatement = (body: ts.Block | undefined) => body?.statements[0]?.getText(sourceFile);
  for (const node of sourceFile.statements) {
    if (ts.isFunctionDeclaration(node) && hasExportModifier(node) && node.name) {
      actions.push({ name: node.name.text, firstStatement: firstStatement(node.body) });
    } else if (ts.isVariableStatement(node) && hasExportModifier(node)) {
      for (const declaration of node.declarationList.declarations) {
        const init = declaration.initializer;
        const body =
          init &&
          (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) &&
          ts.isBlock(init.body)
            ? init.body
            : undefined;
        actions.push({
          name: declaration.name.getText(sourceFile),
          firstStatement: firstStatement(body),
          access: defineActionAccess(init, sourceFile),
        });
      }
    } else if (ts.isExportDeclaration(node) || ts.isExportAssignment(node)) {
      actions.push({ name: node.getText(sourceFile).slice(0, 60) });
    }
  }
  return actions;
}
