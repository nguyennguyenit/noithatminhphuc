// scripts/test-nonempty.mjs on throwaway fixture files: each way a test file can be green without
// testing anything (no tests, skip, todo, cancelled, crash, no matching file, a test that passes on
// an empty build) exits non-zero and names the file; an ordinary file exits 0 and the spec summary
// reaches stdout once, as the verify skill's static-build reads it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATIC_DIR } from './helpers/build-output.mjs';

const CLI = fileURLToPath(new URL('../scripts/test-nonempty.mjs', import.meta.url));
const HEAD = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { existsSync, readFileSync } from 'node:fs';\n";

/** Writes `files` ({ relPath: source }) into a fresh git repo and runs the CLI there. */
function run(files, args) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'test-nonempty-fixture-')));
  try {
    for (const [rel, body] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      writeFileSync(path.join(dir, rel), body);
    }
    execFileSync('git', ['init', '-q'], { cwd: dir });
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const one = (body) => run({ 't/a.test.mjs': HEAD + body }, ['t/*.test.mjs']);

test('a file with real passing tests: exit 0, one spec summary on stdout', () => {
  const r = one("test('adds', () => assert.equal(1 + 1, 2));\n");
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.stdout.match(/ℹ tests 1\b/g)?.length, 1, r.stdout);
  assert.match(r.stderr, /1 files, 1 tests: every file ran tests/);
});

const failures = {
  'no tests (node:test reports it as one passing test named after the file)': ['// nothing registered\n', /t\/a\.test\.mjs: 0 tests/],
  'a skipped test': ["test('later', { skip: 'not built' }, () => {});\ntest('real', () => {});\n", /t\/a\.test\.mjs: 1 skipped/],
  'a todo test': ["test('later', { todo: true }, () => {});\ntest('real', () => {});\n", /t\/a\.test\.mjs: 1 todo/],
  // A suite that times out cancels its tests (cancelledByParent) on Node 22 and 24 alike. The shape
  // of c7251c5 (an unref'd timer as the only pending work) is cancelled on Node 22 but simply waited
  // for on Node 24, so it cannot serve as a fixture.
  'cancelled tests': ["import { describe, it } from 'node:test';\ndescribe('suite', { timeout: 200 }, () => {\n  it('slow', () => new Promise((r) => setTimeout(r, 2000)));\n  it('next', () => {});\n});\n", /t\/a\.test\.mjs: 2 cancelled/],
  'a crash while loading': ["import './missing.mjs';\n", /t\/a\.test\.mjs: failed outside any test/],
  // A skipped suite is reported as one suite event with skip set; its tests never run. The run
  // still has a passing real test, so only the suite event shows that a part of the file was skipped.
  'a skipped suite': ["import { describe } from 'node:test';\ntest('regular', () => {});\ndescribe.skip('skipped suite', () => {\n  test('inner', () => {});\n});\n", /t\/a\.test\.mjs: 1 skipped/],
};
for (const [name, [body, expected]] of Object.entries(failures)) {
  test(`fails on ${name}`, () => {
    const r = one(body);
    assert.notEqual(r.code, 0, r.stderr);
    assert.match(r.stderr, expected);
  });
}

test('fails when a glob matches no file', () => {
  const r = run({ 't/a.test.mjs': `${HEAD}test('x', () => {});\n` }, ['t/*.test.mjs', 'props/*.test.mjs']);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /no test file matches props\/\*\.test\.mjs/);
});

// The shape of a4a809e: the test returns early when its page is not built, so a run with the page
// missing still passes. The real build has the page; the empty build does not.
const page = `${STATIC_DIR}/p/index.html`;
const built = { [page]: '<!DOCTYPE html><h1>Bảo hành 1 năm.</h1>\n', '.gitignore': `/${STATIC_DIR}/\n` };

test('--empty-build fails a test that passes when its subject is absent', () => {
  const body = `test('policy page', () => {\n  if (!existsSync('${page}')) return;\n  assert.match(readFileSync('${page}', 'utf8'), /Bảo hành/);\n});\n`;
  const r = run({ ...built, 't/a.test.mjs': HEAD + body }, ['--empty-build', 't/*.test.mjs']);
  assert.equal(r.code, 1, r.stderr);
  assert.match(r.stderr, /t\/a\.test\.mjs: "policy page" passes on an empty build/);
  assert.match(r.stderr, /empty build: 1 passed, 0 without a failing result: FAILED/);
});

test('--empty-build passes a test that needs its subject, and leaves the real output alone', () => {
  const body = `test('policy page', () => assert.match(readFileSync('${page}', 'utf8'), /Bảo hành/));\n`;
  const r = run({ ...built, 't/a.test.mjs': HEAD + body }, ['--empty-build', 't/*.test.mjs']);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stderr, /empty build: 0 passed, 0 without a failing result\n/);
  assert.equal(r.stdout.match(/ℹ tests /g)?.length, 1, 'the empty-build run prints no spec summary');
});

// The shape of tests/dist/dist-rebuild.test.mjs: the build is read at the top level, beside a test
// that reads only sources. On the empty build the file crashes while loading, so no test of it
// reports a result there: the source-only test, green in the real run, is never put to the test.
test('--empty-build fails a file that crashes while loading on the empty build, hiding a source-only test', () => {
  const json = `${STATIC_DIR}/info.json`;
  const body = `const info = JSON.parse(readFileSync('${json}', 'utf8'));\ntest('reads the build', () => assert.equal(info.ok, true));\ntest('source only', () => assert.equal(1 + 1, 2));\n`;
  const r = run({ [json]: '{"ok":true}\n', '.gitignore': `/${STATIC_DIR}/\n`, 't/a.test.mjs': HEAD + body }, ['--empty-build', 't/*.test.mjs']);
  assert.notEqual(r.code, 0, r.stderr);
  assert.match(r.stderr, /t\/a\.test\.mjs: "source only" has no failing result on the empty build/);
});
