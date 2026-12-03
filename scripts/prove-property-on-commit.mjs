#!/usr/bin/env node
// Proves a regression property catches the bug it was written for: run today's test against the
// code of an old commit (it must FAIL on an assertion or a fast-check property), then against the
// working tree (it must PASS). Prints the two lines a PR body quotes.
//
//   node scripts/prove-property-on-commit.mjs <test-file> <rev>      e.g. tests/props/x.test.mjs 531ef5d^
//
// The old tree is `git archive <rev>` in a temporary directory, with today's <test-file> and
// tests/helpers/ copied over it and today's node_modules linked in. A failure that is not an
// assertion (the file does not load, an import is missing, a TypeError) proves nothing about the
// old behaviour and is refused. Exit 0: FAIL at <rev> and PASS at HEAD; 1: not proven; 2: usage.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runNodeTests } from './lib/run-node-tests.mjs';
import { isFileLevelEvent } from './lib/test-run-classifier.mjs';

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const say = (line) => process.stderr.write(`prove-property-on-commit: ${line}\n`);

/** A failure the property itself reported: node:assert, or fast-check's "Property failed". */
const isAssertionFailure = (e) => e.code === 'ERR_ASSERTION' || /^Property failed\b/.test(e.message ?? '');

function summarize(events) {
  const tests = events.filter((e) => e.kind !== 'suite' && !isFileLevelEvent(e));
  return {
    tests,
    loadFailure: events.find((e) => isFileLevelEvent(e) && e.type === 'test:fail'),
    failed: tests.filter((e) => e.type === 'test:fail'),
    skipped: tests.filter((e) => e.skip || e.todo),
  };
}

/** An archive of `sha` with today's test file and helpers over it, ready to run. */
function oldTree(root, sha, testFile) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'prove-property-')));
  const archive = execFileSync('git', ['archive', '--format=tar', sha], { cwd: root, maxBuffer: 1 << 30 });
  const tar = spawnSync('tar', ['-x', '-C', dir], { input: archive });
  if (tar.status !== 0) throw new Error(`tar -x failed: ${tar.stderr}`);
  for (const rel of [testFile, 'tests/helpers']) {
    if (existsSync(path.join(root, rel))) cpSync(path.join(root, rel), path.join(dir, rel), { recursive: true, force: true });
  }
  if (existsSync(path.join(root, 'node_modules'))) symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
  return dir;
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
    old = summarize(runNodeTests(tree, [testFile]).events);
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
  const now = summarize(runNodeTests(root, [testFile]).events);

  let proven = true;
  const assertionFailures = old.failed.filter(isAssertionFailure);
  if (old.loadFailure) {
    say(`at ${argv[1]} the file failed outside any test (it does not load on that tree): not an assertion, proves nothing`);
    proven = false;
  } else if (!assertionFailures.length) {
    const other = old.failed[0];
    say(other
      ? `at ${argv[1]} "${other.name}" failed with ${other.code ?? 'an error'} (${other.message}), not an assertion: the property did not reach the old code`
      : `at ${argv[1]} no test failed: the property does not catch the bug`);
    proven = false;
  }
  if (now.loadFailure || now.failed.length || now.skipped.length || !now.tests.length) {
    say(`at HEAD the property does not pass cleanly (${now.tests.length} tests, ${now.failed.length} failed, ${now.skipped.length} skipped/todo${now.loadFailure ? ', failed while loading' : ''})`);
    proven = false;
  }
  if (!proven) return 1;

  const first = assertionFailures[0];
  console.log(`FAIL ${testFile} @ ${argv[1]} (${short(sha)}): ${assertionFailures.length}/${old.tests.length} failed, "${first.name}": ${first.counterexample ?? first.message}`);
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
