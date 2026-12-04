// A claim id typed wrong in a component is caught by `astro check` (the first step of `pnpm build`),
// not discovered on the live site. The tree is copied to a temporary directory (node_modules linked),
// Header.astro gets a probe, and `astro check` runs on the copy:
// - claimText('warrantyy') in the frontmatter -> ts(2345) in Header.astro
// - <Claim id="warrantyy" />                   -> ts(2322) or ts(2820) ("Did you mean") in
//                                                 Header.astro; it passed while Claim had a prop named `as`
// - both with 'warranty'                       -> exit 0 (control: the probe itself compiles)
// (both typos go in one copy, which must exit != 0 and report each)
// This is a guard, not a red-first test: on the real tree the control branch passes before and after.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const ASTRO = path.join(path.dirname(createRequire(import.meta.url).resolve('astro/package.json')), 'astro.js');
const COPIED = ['src', 'public', 'astro.config.mjs', 'tsconfig.json', 'package.json', 'wrangler.jsonc'];
const HEADER = 'src/components/layout/Header.astro';
const TEMPLATE_ANCHOR = '<header class="bg-cream">';

/** Header.astro with a claimText() call and/or a <Claim> element using `id`. */
function probedHeader(source, { claimTextId, claimId }) {
  assert.ok(source.startsWith('---\n'), 'Header.astro starts with its frontmatter');
  assert.equal(source.split(TEMPLATE_ANCHOR).length, 2, `one ${TEMPLATE_ANCHOR} in Header.astro`);
  const imports = [];
  let template = source.slice(4);
  if (claimTextId) imports.push(`import { claimText as probeClaimText } from '@lib/shop-policy/shop-policy';\nconst probe: string = probeClaimText(${JSON.stringify(claimTextId)});\nvoid probe;`);
  if (claimId) {
    imports.push("import ProbeClaim from '@components/common/Claim.astro';");
    template = template.replace(TEMPLATE_ANCHOR, `${TEMPLATE_ANCHOR}<ProbeClaim id=${JSON.stringify(claimId)} />`);
  }
  return `---\n${imports.join('\n')}\n${template}`;
}

function astroCheck(probe) {
  const dir = mkdtempSync(path.join(tmpdir(), 'claims-mc-'));
  for (const entry of COPIED) cpSync(path.join(REPO, entry), path.join(dir, entry), { recursive: true });
  // Each entry of node_modules is linked, not the directory itself: the copies run in parallel and
  // each needs its own Vite cache (node_modules/.vite), apart from the repo's.
  mkdirSync(path.join(dir, 'node_modules'));
  for (const entry of readdirSync(path.join(REPO, 'node_modules')).filter((e) => e !== '.vite')) {
    symlinkSync(path.join(REPO, 'node_modules', entry), path.join(dir, 'node_modules', entry));
  }
  writeFileSync(path.join(dir, HEADER), probedHeader(readFileSync(path.join(REPO, HEADER), 'utf8'), probe));
  return new Promise((resolve) => {
    execFile(process.execPath, [ASTRO, 'check'], { cwd: dir, encoding: 'utf8', timeout: 300_000, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      rmSync(dir, { recursive: true, force: true });
      // Without the colour codes astro check prints around file names and error codes.
      resolve({ status: err ? (err.code ?? 1) : 0, out: `${stdout}${stderr}`.replace(/\x1b\[[0-9;]*m/g, '') });
    });
  });
}

test('Mc: a mistyped claim id in a component fails astro check; the right id passes', { timeout: 600_000 }, async () => {
  // One check at a time: astro check is CPU-heavy and the other test files run alongside this one.
  const control = await astroCheck({ claimTextId: 'warranty', claimId: 'warranty' });
  assert.equal(control.status, 0, `control: the probe with 'warranty' must compile\n${control.out.slice(-3000)}`);

  // Both typos in one copy: each must be reported on its own line.
  const typo = await astroCheck({ claimTextId: 'warrantyy', claimId: 'warrantyy' });
  assert.notEqual(typo.status, 0, 'claimText(\'warrantyy\') and <Claim id="warrantyy" /> compiled');
  assert.match(typo.out, /Header\.astro:\d+:\d+ - error ts\(2345\): Argument of type '"warrantyy"' is not assignable/);
  assert.match(typo.out, /Header\.astro:\d+:\d+ - error ts\((2322|2820)\): Type '"warrantyy"' is not assignable to type/);
});
