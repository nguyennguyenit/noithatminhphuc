// scripts/prove-property-on-commit.mjs on a throwaway git repo whose history has, in order: no
// source file, a source with a typo'd export, a clamp() that ignores its upper bound, the fix, and
// the property test. Only the buggy commit proves the property (FAIL there, PASS at HEAD); the fixed
// commit, a missing file and a missing export are refused, and so is a HEAD that does not pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../scripts/prove-property-on-commit.mjs', import.meta.url));
const MODULES = fileURLToPath(new URL('../node_modules', import.meta.url));
const PROPERTY = `import { test } from 'node:test';
import fc from 'fast-check';
import { clamp } from '../../src/clamp.mjs';
test('clamp stays within [lo, hi]', () => {
  fc.assert(fc.property(fc.integer(), fc.integer(), fc.integer(), (x, a, b) => {
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    const y = clamp(x, lo, hi);
    return lo <= y && y <= hi;
  }), { seed: 1, examples: [[10, 0, 5]] });
});
`;
const BUGGY = 'export const clamp = (x, lo) => Math.max(lo, x);\n';
const FIXED = 'export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));\n';

function fixtureRepo() {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'prove-property-fixture-')));
  const g = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const commit = (rel, body, msg) => {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), body);
    g('add', rel);
    g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', msg);
    return g('rev-parse', 'HEAD');
  };
  g('init', '-q');
  writeFileSync(path.join(dir, '.gitignore'), 'node_modules\n');
  symlinkSync(MODULES, path.join(dir, 'node_modules'), 'dir');
  const revs = {
    none: commit('README', 'fixture\n', 'start'),
    typo: commit('src/clamp.mjs', 'export const clmp = (x) => x;\n', 'typo'),
    buggy: commit('src/clamp.mjs', BUGGY, 'clamp without upper bound'),
    fixed: commit('src/clamp.mjs', FIXED, 'fix: clamp honours the upper bound'),
  };
  commit('tests/props/clamp.test.mjs', PROPERTY, 'property');
  return { dir, revs };
}

const repo = fixtureRepo();
test.after(() => rmSync(repo.dir, { recursive: true, force: true }));
const prove = (rev) => {
  const r = spawnSync(process.execPath, [CLI, 'tests/props/clamp.test.mjs', rev], { cwd: repo.dir, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};

test('the buggy commit: FAIL there with the counterexample, PASS at HEAD, exit 0', () => {
  const r = prove(repo.revs.buggy);
  assert.equal(r.code, 0, r.stderr);
  const [fail, pass, ...rest] = r.stdout.trim().split('\n');
  assert.deepEqual(rest, []);
  assert.match(fail, new RegExp(`^FAIL tests/props/clamp\\.test\\.mjs @ ${repo.revs.buggy} \\(${repo.revs.buggy.slice(0, 7)}\\): 1/1 failed, "clamp stays within \\[lo, hi\\]": Counterexample: \\[-?\\d+,-?\\d+,-?\\d+\\] \\(seed 1\\)$`));
  assert.match(pass, /^PASS tests\/props\/clamp\.test\.mjs @ HEAD \([0-9a-f]{7}\): 1\/1 passed$/);
});

test('the fixed commit: no test fails there, exit 1', () => {
  const r = prove(repo.revs.fixed);
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /no test failed: the property does not catch the bug/);
});

test('a commit without the source file: the test file does not load, refused', () => {
  const r = prove(repo.revs.none);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /failed outside any test .*not an assertion/);
});

test('a commit without the imported export: the test file does not load, refused', () => {
  const r = prove(repo.revs.typo);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /failed outside any test .*not an assertion/);
});

test('HEAD that does not pass: refused even though the old commit fails', () => {
  writeFileSync(path.join(repo.dir, 'src/clamp.mjs'), BUGGY);
  try {
    const r = prove(repo.revs.buggy);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /at HEAD the property does not pass cleanly \(1 tests, 1 failed/);
  } finally {
    writeFileSync(path.join(repo.dir, 'src/clamp.mjs'), FIXED);
  }
});

test('usage errors exit 2', () => {
  assert.equal(prove('no-such-rev').code, 2);
  const r = spawnSync(process.execPath, [CLI], { cwd: repo.dir, encoding: 'utf8' });
  assert.equal(r.status, 2);
});

// A predicate that throws (a TypeError, not false and not an assertion) at the old commit and
// returns true at HEAD. fast-check reports both as "Property failed", so the message alone does not
// tell them apart: the exception never reached the behaviour the property states, and proves nothing.
// mixed.test.mjs adds a genuine assertion failure beside it: one infrastructure error is enough to
// refuse the run.
const THROWS = `import { test } from 'node:test';
import fc from 'fast-check';
import { ok } from '../../src/ok.mjs';
test('ok holds for every integer', () => {
  fc.assert(fc.property(fc.integer(), (x) => ok(x)), { seed: 42 });
});
`;
const MIXED = `${PROPERTY.replace("import { test } from 'node:test';\n", "import { test } from 'node:test';\nimport { ok } from '../../src/ok.mjs';\n")}
test('ok holds for every integer', () => {
  fc.assert(fc.property(fc.integer(), (x) => ok(x)), { seed: 42 });
});
`;

function throwingRepo() {
  const { dir } = fixtureRepo();
  const g = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const commit = (files, msg) => {
    for (const [rel, body] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      writeFileSync(path.join(dir, rel), body);
      g('add', rel);
    }
    g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', msg);
    return g('rev-parse', 'HEAD');
  };
  const throwing = commit({ 'src/clamp.mjs': BUGGY, 'src/ok.mjs': 'export const ok = (x) => x.missing.field === x;\n' }, 'ok throws a TypeError');
  commit({ 'src/clamp.mjs': FIXED, 'src/ok.mjs': 'export const ok = () => true;\n' }, 'fix ok and clamp');
  commit({ 'tests/props/throws.test.mjs': THROWS, 'tests/props/mixed.test.mjs': MIXED }, 'properties');
  return { dir, throwing };
}

const throwing = throwingRepo();
test.after(() => rmSync(throwing.dir, { recursive: true, force: true }));
const proveIn = (dir, file, rev) => {
  const r = spawnSync(process.execPath, [CLI, file, rev], { cwd: dir, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};

test('a predicate that throws a TypeError at the old commit: not an assertion, refused', () => {
  const r = proveIn(throwing.dir, 'tests/props/throws.test.mjs', throwing.throwing);
  assert.notEqual(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /"ok holds for every integer" .*TypeError/);
});

test('an assertion failure beside a TypeError at the old commit: refused', () => {
  const r = proveIn(throwing.dir, 'tests/props/mixed.test.mjs', throwing.throwing);
  assert.notEqual(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /"ok holds for every integer" .*TypeError/);
});
