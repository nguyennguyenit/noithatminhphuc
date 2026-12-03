// One Node version everywhere: package.json engines.node, .nvmrc (nvm locally; the Cloudflare
// Workers Builds image also reads it) and NODE_VERSION in .github/workflows/ci.yml. The reason
// for 22.23.5 is written next to NODE_VERSION in ci.yml.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

/** The three pinned values, read from the given file contents (the real files by default). */
function pinnedNodeVersions({ pkg = read('package.json'), nvmrc = read('.nvmrc'), ci = read('.github/workflows/ci.yml') } = {}) {
  const fromCi = ci.match(/^\s*NODE_VERSION:\s*['"]?([^'"\s#]+)/m)?.[1];
  return { engines: JSON.parse(pkg).engines?.node, nvmrc: nvmrc.trim(), ci: fromCi };
}

test('engines.node, .nvmrc and the CI NODE_VERSION are the same exact version', () => {
  const v = pinnedNodeVersions();
  assert.match(v.ci ?? '', /^\d+\.\d+\.\d+$/, 'ci.yml: NODE_VERSION is an exact x.y.z');
  assert.deepEqual(v, { engines: v.ci, nvmrc: v.ci, ci: v.ci }, `engines.node=${v.engines} .nvmrc=${v.nvmrc} ci NODE_VERSION=${v.ci}`);
});

test('a mismatch in any one place is caught (the check above is not vacuous)', () => {
  const base = { pkg: read('package.json'), nvmrc: read('.nvmrc'), ci: read('.github/workflows/ci.yml') };
  const same = (v) => v.engines === v.ci && v.nvmrc === v.ci;
  assert.ok(same(pinnedNodeVersions(base)));
  assert.ok(!same(pinnedNodeVersions({ ...base, nvmrc: '22.23.4\n' })), '.nvmrc');
  assert.ok(!same(pinnedNodeVersions({ ...base, pkg: JSON.stringify({ engines: { node: '>=22' } }) })), 'engines');
  assert.ok(!same(pinnedNodeVersions({ ...base, ci: base.ci.replace(/NODE_VERSION: \S+/, 'NODE_VERSION: 24.22.1') })), 'ci');
});
