#!/usr/bin/env node
// Proves a regression property catches the bug it was written for: run today's test against the
// code of an old commit (it must FAIL on an assertion or a fast-check property), then against the
// working tree (it must PASS). Prints the two lines a PR body quotes.
//
//   node scripts/prove-property-on-commit.mjs <test-file> <rev>      e.g. tests/props/x.test.mjs 531ef5d^
//
// The old tree is `git archive <rev>` in a temporary directory, with today's <test-file> and
// tests/helpers/ copied over it and today's node_modules linked in. Each test's outcome comes from
// outcomeOf in scripts/lib/test-run-classifier.mjs. At <rev> every test must pass or fail on an
// assertion (node:assert, or a fast-check predicate that returned false or failed a node:assert),
// at least one must fail, and node:test must exit non-zero. Any other failure (the file does not
// load, an import is missing, a predicate throws a TypeError, a test is cancelled or skipped) never
// reached the behaviour the property states, proves nothing, and refuses the whole run, even beside
// a genuine assertion failure. At HEAD every test must pass and node:test must exit 0, and the same
// tests must have run at both. Exit 0: FAIL at <rev> and PASS at HEAD; 1: not proven; 2: usage or setup.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runNodeTests } from './lib/run-node-tests.mjs';
import { describeFailure, isFileLevelEvent, isRealTest, outcomeOf } from './lib/test-run-classifier.mjs';

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const say = (line) => process.stderr.write(`prove-property-on-commit: ${line}\n`);

function summarize({ status, events }) {
  const tests = events.filter(isRealTest);
  return {
    status,
    tests,
    names: tests.map((e) => `${e.nesting}\0${e.name}`).sort().join('\n'),
    loadFailure: events.find((e) => isFileLevelEvent(e) && e.type === 'test:fail'),
    // Suites count here: a skipped suite reports itself and none of its tests.
    notRun: events.filter((e) => !isFileLevelEvent(e) && ['skip', 'todo', 'cancelled'].includes(outcomeOf(e))),
    assertions: tests.filter((e) => outcomeOf(e) === 'assertion'),
    errors: events.filter((e) => !isFileLevelEvent(e) && outcomeOf(e) === 'error'),
    passed: tests.filter((e) => outcomeOf(e) === 'pass'),
  };
}

/** An archive of `sha` with today's test file and helpers over it, ready to run. */
function oldTree(root, sha, testFile) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'prove-property-')));
  try {
    fillOldTree(root, sha, testFile, dir);
  } catch (err) {
    rmSync(dir, { recursive: true, force: true });
    throw err;
  }
  return dir;
}

function fillOldTree(root, sha, testFile, dir) {
  const archive = execFileSync('git', ['archive', '--format=tar', sha], { cwd: root, maxBuffer: 1 << 30 });
  const tar = spawnSync('tar', ['-x', '-C', dir], { input: archive });
  if (tar.status !== 0) throw new Error(`tar -x failed: ${tar.stderr}`);
  for (const rel of [testFile, 'tests/helpers']) {
    if (existsSync(path.join(root, rel))) cpSync(path.join(root, rel), path.join(dir, rel), { recursive: true, force: true });
  }
  if (existsSync(path.join(root, 'node_modules'))) symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
}

function main(argv) {
  if (argv.length !== 2) {
    say('usage: prove-property-on-commit.mjs <test-file> <rev>');
    return 2;
  }
  const root = git(['rev-parse', '--show-toplevel'], process.cwd());
  const testFile = path.relative(root, path.resolve(argv[0]));
  if (!existsSync(path.join(root, testFile))) {
    say(`${testFile} does not exist in the working tree`);
    return 2;
  }
  let sha;
  try {
    sha = git(['rev-parse', '--verify', '--quiet', `${argv[1]}^{commit}`], root);
  } catch {
    say(`${argv[1]} is not a commit`);
    return 2;
  }
  const head = git(['rev-parse', 'HEAD'], root);
  const short = (s) => s.slice(0, 7);

  const tree = oldTree(root, sha, testFile);
  let old;
  try {
    old = summarize(runNodeTests(tree, [testFile]));
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
  const now = summarize(runNodeTests(root, [testFile]));

  let proven = true;
  const refuse = (line) => {
    say(line);
    proven = false;
  };
  if (old.loadFailure) refuse(`at ${argv[1]} the file failed outside any test (it does not load on that tree): not an assertion, proves nothing`);
  for (const e of old.errors) refuse(`at ${argv[1]} "${e.name}" failed with ${describeFailure(e)}, not an assertion: the property did not reach the old code, proves nothing`);
  for (const e of old.notRun) refuse(`at ${argv[1]} "${e.name}" did not run (${outcomeOf(e)}): proves nothing`);
  if (proven && !old.assertions.length) refuse(`at ${argv[1]} no test failed: the property does not catch the bug`);
  if (proven && old.status === 0) refuse(`at ${argv[1]} node:test exited 0 although a test failed`);
  const cleanAtHead = !now.loadFailure && now.tests.length > 0 && now.passed.length === now.tests.length && !now.notRun.length && !now.errors.length && now.status === 0;
  if (!cleanAtHead) {
    refuse(`at HEAD the property does not pass cleanly (${now.tests.length} tests, ${now.tests.length - now.passed.length} failed, ${now.notRun.length} skipped/todo/cancelled${now.loadFailure ? ', failed while loading' : ''}, node:test exit ${now.status})`);
  }
  if (!old.loadFailure && cleanAtHead && old.names !== now.names) refuse(`the tests that ran at ${argv[1]} and at HEAD differ: the two runs do not test the same thing`);
  if (!proven) return 1;

  const first = old.assertions[0];
  const seed = first.seed === undefined ? '' : ` (seed ${first.seed})`;
  console.log(`FAIL ${testFile} @ ${argv[1]} (${short(sha)}): ${old.assertions.length}/${old.tests.length} failed, "${first.name}": ${first.counterexample ?? first.errors?.at(-1)?.message ?? 'assertion failed'}${seed}`);
  const dirty = git(['status', '--porcelain', '--untracked-files=no'], root) !== '';
  console.log(`PASS ${testFile} @ HEAD (${short(head)}${dirty ? ' + uncommitted changes' : ''}): ${now.tests.length}/${now.tests.length} passed`);
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (err) {
  say(err.message);
  process.exitCode = 2;
}
