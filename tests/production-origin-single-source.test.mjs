// The production origin used to be copy-pasted: PRODUCTION_SITE in site-url.ts,
// LIVE_BUILD_INFO_URL as a full URL, PRODUCTION_ORIGIN and PROD_HOST in scripts.
// A domain change in one place left the others pointing at the old host.
// This file does not import those modules, so it still loads on a tree that only has the copies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTextTree } from './helpers/policy-claim-needles.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const SITE_URL = 'src/lib/seo/site-url.ts';
const BUILD_INFO = 'src/lib/catalog/build-info.ts';
const THIS_TEST = 'tests/production-origin-single-source.test.mjs';
/** A local PRODUCTION_ORIGIN / PROD_HOST / extra PRODUCTION_SITE (not an import). */
const LOCAL_CONST = /\b(?:const|let|var|export const)\s+(PRODUCTION_ORIGIN|PROD_HOST|PRODUCTION_SITE)\s*=/;
const LIVE_FROM_SITE = /LIVE_BUILD_INFO_URL\s*=\s*`\$\{PRODUCTION_SITE\}\/build-info\.json`/;
const LIVE_HARDCODED = /LIVE_BUILD_INFO_URL\s*=\s*['"]https:\/\/www\.noithatminhphuc\.com\/build-info\.json['"]/;

function scanned() {
  return [...readTextTree(REPO, 'src'), ...readTextTree(REPO, 'scripts')];
}

function extraConsts(files) {
  return files
    .filter((f) => f.path !== SITE_URL && f.path !== THIS_TEST && LOCAL_CONST.test(f.text))
    .map((f) => f.path)
    .sort();
}

test('PRODUCTION_SITE is the only production-origin constant; LIVE_BUILD_INFO_URL is built from it', () => {
  const files = scanned();
  const extras = extraConsts(files);
  assert.deepEqual(
    extras,
    [],
    `copy-pasted production origin in ${extras.join(', ')}: delete it and import PRODUCTION_SITE from src/lib/seo/site-url.ts`,
  );
  assert.ok(existsSync(path.join(REPO, SITE_URL)), 'src/lib/seo/site-url.ts is missing: it is the one place PRODUCTION_SITE is defined');
  const buildInfo = readFileSync(path.join(REPO, BUILD_INFO), 'utf8');
  assert.equal(
    LIVE_HARDCODED.test(buildInfo),
    false,
    `${BUILD_INFO}: LIVE_BUILD_INFO_URL is hardcoded; set it to \`\${PRODUCTION_SITE}/build-info.json\``,
  );
  assert.match(
    buildInfo,
    LIVE_FROM_SITE,
    `${BUILD_INFO}: LIVE_BUILD_INFO_URL must be \`\${PRODUCTION_SITE}/build-info.json\``,
  );
});

test('a PRODUCTION_ORIGIN pasted into a scanned file is reported (the check above is not vacuous)', () => {
  const files = scanned();
  const target = 'scripts/catalog-snapshot-from-live.mjs';
  const file = files.find((f) => f.path === target);
  assert.ok(file, `${target} is scanned`);
  const injected = files.map((f) => (f.path === target ? { ...f, text: `${f.text}\nconst PRODUCTION_ORIGIN = 'https://evil.test';\n` } : f));
  assert.ok(extraConsts(injected).includes(target), `the scanner must report a copy pasted into ${target}`);
});
