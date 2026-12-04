// Guards against "green with zero tests": every test file the package scripts run must be tracked
// by git (a .gitignore rule once swallowed tests/dist/, so a clean checkout ran 0 dist tests).
// Acceptance: reports/fable-acceptance-dot3.md D2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8' });
const tracked = (glob) => git('ls-files', '--', glob).split('\n').filter(Boolean);

test('package scripts run the test globs this check covers, each through the non-empty gate', () => {
  const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(scripts.test, /"tests\/\*\.test\.mjs"/);
  assert.match(scripts.test, /"tests\/props\/\*\.test\.mjs"/);
  assert.match(scripts['test:build'], /"tests\/build\/\*\.test\.mjs"/);
  assert.match(scripts['test:dist'], /"tests\/dist\/\*\.test\.mjs"/);
  // scripts/test-nonempty.mjs fails a file with 0 tests or any skip/todo/cancelled; test:dist also
  // fails a test that passes on an empty build or has no failing result of its own there.
  for (const name of ['test', 'test:build', 'test:dist']) assert.match(scripts[name], /^node scripts\/test-nonempty\.mjs /, name);
  assert.match(scripts['test:dist'], / --empty-build /);
});

test('the dist and build suites are tracked by git', () => {
  const dist = tracked('tests/dist/*.test.mjs').map((f) => f.replace(/^tests\/dist\/|\.test\.mjs$/g, ''));
  for (const name of ['copy-ledger', 'dist-catalog', 'dist-csp', 'dist-seo', 'dist-rebuild', 'policy-pages']) assert.ok(dist.includes(name), `tests/dist/${name}.test.mjs is not tracked`);
  assert.doesNotThrow(() => git('ls-files', '--error-unmatch', '--', 'tests/copy-ledger.txt'), 'tests/copy-ledger.txt (the copy ledger) is not tracked');
  assert.ok(tracked('tests/build/*.test.mjs').length >= 1, 'no tracked tests/build file');
});

test('every test file on disk is tracked and not ignored', () => {
  for (const dir of ['tests', 'tests/props', 'tests/build', 'tests/dist']) {
    for (const name of readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((n) => n.endsWith('.test.mjs'))) {
      const rel = `${dir}/${name}`;
      assert.doesNotThrow(() => git('ls-files', '--error-unmatch', '--', rel), `${rel} is not tracked`);
      // --no-index: without it check-ignore skips tracked files and could never fail here.
      assert.throws(() => git('check-ignore', '-q', '--no-index', '--', rel), `${rel} is ignored by .gitignore`);
    }
  }
});
