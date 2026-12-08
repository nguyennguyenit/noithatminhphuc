#!/usr/bin/env node
// `pnpm copy:accept`: writes tests/copy-ledger.txt from the current build (the static pages and
// the on-demand /lien-he, rendered by the built Worker), the ledger that
// tests/dist/copy-ledger.test.mjs compares every build with. Run it after `pnpm build` when a copy
// change is intended; commit the file, and the reviewer reads its diff.
//
// Refuses (exit 1, file untouched) when there is no build, the build is older than the sources
// (assertFreshBuild, the check every tests/dist file runs), the Worker cannot render the
// on-demand pages, or the build shows no copy at all.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LEDGER_FILE, diffLedger, formatLedger, mergeCopyLines, parseLedger } from '../tests/helpers/copy-ledger.mjs';
import { REPO, builtCopyByRoute } from '../tests/dist/dist-helpers.mjs';

const file = path.join(REPO, LEDGER_FILE);
let byRoute;
try {
  byRoute = await builtCopyByRoute();
} catch (err) {
  console.error(`copy:accept: ${err.message}`);
  process.exit(1);
}
const lines = mergeCopyLines(byRoute.values());
if (lines.length === 0) {
  console.error(`copy:accept: the build (${byRoute.size} page(s)) shows no copy; refusing to write an empty ${LEDGER_FILE}`);
  process.exit(1);
}
let before = [];
try {
  before = parseLedger(readFileSync(file, 'utf8'));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}
const { added, removed } = diffLedger(before, lines);
writeFileSync(file, formatLedger(lines));
console.log(`copy:accept: wrote ${LEDGER_FILE}: ${lines.length} lines from ${byRoute.size} pages (+${added.length} -${removed.length}); review \`git diff ${LEDGER_FILE}\` before committing`);
