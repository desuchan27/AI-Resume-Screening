// Compares the files that must be identical in ai-resume-screening and job-screening-portal.
// Run from either repo with the other checked out next to it:
//   node scripts/check-shared-files.mjs ../job-screening-portal   (from the admin repo)
//   node scripts/check-shared-files.mjs ../ai-resume-screening    (from the portal repo)
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const SHARED = [
  { admin: "src/lib/form-fields.ts", portal: "src/lib/form-fields.ts" },
  { admin: "src/lib/portal-signature.ts", portal: "src/lib/portal-signature.ts" },
  { admin: "src/server/public-api/contract.ts", portal: "src/server/api-contract.ts" },
  { admin: "src/lib/csp.ts", portal: "src/lib/csp.ts" },
  { admin: "src/server/csp-report.ts", portal: "src/server/csp-report.ts" },
  { admin: "src/lib/logger.ts", portal: "src/lib/logger.ts" },
];

const here = process.cwd();
const other = path.resolve(here, process.argv[2] ?? "");
const hereIsAdmin = existsSync(path.join(here, "src/server/public-api/contract.ts"));
const read = (root, file) => readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");

if (!process.argv[2] || !existsSync(other)) {
  console.error("Pass the path to the other repo, e.g. ../job-screening-portal");
  process.exit(2);
}

let failed = 0;
for (const pair of SHARED) {
  const [mine, theirs] = hereIsAdmin ? [pair.admin, pair.portal] : [pair.portal, pair.admin];
  const missing = [path.join(here, mine), path.join(other, theirs)].find(
    (file) => !existsSync(file),
  );
  if (missing) {
    console.log(`MISSING   ${path.relative(here, missing)}`);
    failed += 1;
  } else if (read(here, mine) === read(other, theirs)) {
    console.log(`same      ${mine}`);
  } else {
    console.log(`DIFFERENT ${mine}  <>  ${path.relative(here, path.join(other, theirs))}`);
    failed += 1;
  }
}
process.exit(failed ? 1 : 0);
