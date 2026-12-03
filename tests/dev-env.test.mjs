// The Node version is pinned exactly only in CI (NODE_VERSION in .github/workflows/ci.yml, reason
// written next to it). package.json engines.node names the same major as `<major>.x`; there is no
// .nvmrc, so nothing here changes the Node version the production build picks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

/** CI's exact version and engines.node, read from the given file contents (the real files by default). */
function nodePins({ pkg = read('package.json'), ci = read('.github/workflows/ci.yml') } = {}) {
  return {
    ci: ci.match(/^\s*NODE_VERSION:\s*['"]?([^'"\s#]+)/m)?.[1],
    engines: JSON.parse(pkg).engines?.node,
  };
}

/** Problems with the pins: CI not an exact x.y.z, engines not `<major>.x`, or the majors differ. */
function pinProblems({ ci, engines }) {
  const problems = [];
  const ciMajor = ci?.match(/^(\d+)\.\d+\.\d+$/)?.[1];
  const enginesMajor = engines?.match(/^(\d+)\.x$/)?.[1];
  if (!ciMajor) problems.push(`ci.yml NODE_VERSION=${ci} is not an exact x.y.z`);
  if (!enginesMajor) problems.push(`package.json engines.node=${engines} is not "<major>.x"`);
  if (ciMajor && enginesMajor && ciMajor !== enginesMajor) problems.push(`major differs: ci.yml NODE_VERSION=${ci}, engines.node=${engines}`);
  return problems;
}

test('CI pins an exact Node version whose major is the engines.node major', () => {
  assert.deepEqual(pinProblems(nodePins()), []);
});

test('a major mismatch or a malformed pin is caught (the check above is not vacuous)', () => {
  const base = { pkg: read('package.json'), ci: read('.github/workflows/ci.yml') };
  assert.deepEqual(pinProblems(nodePins(base)), []);
  const withEngines = (node) => nodePins({ ...base, pkg: JSON.stringify({ engines: { node } }) });
  assert.match(pinProblems(withEngines('24.x')).join(), /major differs/);
  assert.match(pinProblems(withEngines('>=22')).join(), /not "<major>.x"/);
  assert.match(pinProblems(nodePins({ ...base, ci: base.ci.replace(/NODE_VERSION: \S+/, 'NODE_VERSION: 24.22.1') })).join(), /major differs/);
  assert.match(pinProblems(nodePins({ ...base, ci: base.ci.replace(/NODE_VERSION: \S+/, 'NODE_VERSION: 22') })).join(), /not an exact/);
});
