#!/usr/bin/env node
// Runs node:test and fails unless every configured test file actually tested something.
//
//   node scripts/test-nonempty.mjs [--test-concurrency=N] [--empty-build] <glob>...
//
// 1. Each glob must match at least one file.
// 2. The files run once under the spec reporter (its output, including the `ℹ tests N` summary,
//    goes to stdout unchanged: the verify skill's static-build reads it) and the event reporter.
// 3. Each file must have run >= 1 real test with 0 skipped, 0 todo and 0 cancelled, skipped and
//    todo suites included. The TAP/spec summary cannot show this: it has no per-file split, and it
//    counts a file with zero tests as one passing test named after the file.
// 4. --empty-build (for tests/dist): after a green run, the same files run again in a copy of the
//    tree whose build output holds only an empty index.html and a fresh build stamp. Every test that
//    passed in the green run must fail there, inside the test (emptyBuildVerdict in
//    scripts/lib/test-run-classifier.mjs). One that passes checks nothing of the build (it iterates an
//    empty set, reads only sources, or passes when its subject is absent); one with no failure of its
//    own (its file crashed while loading, it was skipped or cancelled, it never ran) was not shown to
//    check anything. Either fails the run. This copy never touches the real output directory, and
//    the extra run prints nothing to stdout.
//
// Exit 0 only when node:test exited 0 on the real build and non-zero on the empty one, and no file
// and no test was flagged; 1 when something was flagged; 2 on a usage or setup error.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runNodeTests } from './lib/run-node-tests.mjs';
import { classifyRun, emptyBuildVerdict } from './lib/test-run-classifier.mjs';
import { CONFIG_FILE, STATIC_DIR } from '../tests/helpers/build-output.mjs';

const say = (line) => process.stderr.write(`test-nonempty: ${line}\n`);

function parseArgs(argv) {
  const opts = { passthrough: [], emptyBuild: false, globs: [] };
  for (const a of argv) {
    if (a === '--empty-build') opts.emptyBuild = true;
    else if (/^--test-concurrency=\d+$/.test(a)) opts.passthrough.push(a);
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else opts.globs.push(a);
  }
  if (!opts.globs.length) throw new Error('usage: test-nonempty.mjs [--test-concurrency=N] [--empty-build] <glob>...');
  return opts;
}

/** A copy of the working tree (tracked and untracked, not ignored) with an empty build output. */
function emptyBuildTree(root) {
  // realpath: node:test reports resolved file paths (macOS tmpdir is a symlink).
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'test-nonempty-empty-build-')));
  try {
    fillEmptyBuildTree(root, dir);
  } catch (err) {
    rmSync(dir, { recursive: true, force: true });
    throw err;
  }
  return dir;
}

function fillEmptyBuildTree(root, dir) {
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' });
  for (const rel of new Set(listed.split('\0').filter(Boolean))) {
    if (rel === STATIC_DIR || rel.startsWith(`${STATIC_DIR}/`)) continue;
    const from = path.join(root, rel);
    if (!existsSync(from)) continue; // tracked but deleted in the working tree
    cpSync(from, path.join(dir, rel), { recursive: true });
  }
  if (existsSync(path.join(root, 'node_modules'))) symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
  mkdirSync(path.join(dir, STATIC_DIR), { recursive: true });
  writeFileSync(path.join(dir, STATIC_DIR, 'index.html'), '<!DOCTYPE html><html><head></head><body></body></html>\n');
  const stamp = path.join(dir, CONFIG_FILE);
  mkdirSync(path.dirname(stamp), { recursive: true });
  writeFileSync(stamp, '// empty build stamp written by scripts/test-nonempty.mjs\n');
  const later = new Date(Date.now() + 60_000); // newer than every copied source, so freshness checks pass
  utimesSync(stamp, later, later);
}

/** Events with `file` relative to `root`, so two runs in different trees can be compared. */
const relativeTo = (root, events) => events.map((e) => ({ ...e, file: path.relative(root, e.file) }));

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const files = [];
  for (const glob of opts.globs) {
    const matched = globSync(glob, { cwd }).sort();
    if (!matched.length) {
      say(`no test file matches ${glob}`);
      return 1;
    }
    files.push(...matched);
  }
  const unique = [...new Set(files)];

  const run = runNodeTests(cwd, unique, { args: opts.passthrough, showSpec: true });
  const verdict = classifyRun(unique.map((f) => realpathSync(path.resolve(cwd, f))), run.events);
  for (const f of verdict.files) {
    for (const problem of f.problems) say(`${path.relative(cwd, f.file)}: ${problem}`);
  }
  const tests = verdict.files.reduce((n, f) => n + f.tests, 0);
  say(`${verdict.files.length} files, ${tests} tests: ${verdict.ok ? 'every file ran tests, none skipped, todo or cancelled' : 'FAILED'}`);
  if (run.status !== 0 || !verdict.ok) return 1;

  if (!opts.emptyBuild) return 0;
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' }).trim();
  const tree = emptyBuildTree(root);
  try {
    const empty = runNodeTests(path.join(tree, path.relative(root, cwd)), unique, { args: opts.passthrough });
    const v = emptyBuildVerdict(relativeTo(root, run.events), relativeTo(tree, empty.events));
    for (const e of v.passedOnEmpty) say(`${e.file}: "${e.name}" passes on an empty build (checks nothing of the build)`);
    for (const e of v.unproven) say(`${e.file}: "${e.name}" has no failing result on the empty build (its file crashed while loading, or it was skipped, cancelled or not run)`);
    if (empty.status === 0) say('empty build: node:test exited 0, so no test failed there');
    const ok = v.ok && empty.status !== 0;
    say(`empty build: ${v.passedOnEmpty.length} passed, ${v.unproven.length} without a failing result${ok ? '' : ': FAILED'}`);
    return ok ? 0 : 1;
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
}

try {
  process.exitCode = main();
} catch (err) {
  say(err.message);
  process.exitCode = 2;
}
