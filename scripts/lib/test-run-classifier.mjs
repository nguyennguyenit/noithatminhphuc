// Judges node:test runs from scripts/lib/test-event-reporter.mjs lines. Pure functions, shared by
// scripts/test-nonempty.mjs and scripts/prove-property-on-commit.mjs; tests/props/test-run-classifier.test.mjs
// holds the properties.
//
// Every event gets exactly one outcome (outcomeOf). Anything the contract below does not name is an
// infrastructure error, never a pass and never an assertion: the gates fail closed.
//   pass        the test ran and passed
//   skip, todo  the test or suite was marked so (a skipped suite runs none of its tests)
//   cancelled   node:test cancelled it before or while it ran (cancelledByParent)
//   assertion   the test code failed on node:assert (ERR_ASSERTION), or fast-check reported a
//               property whose predicate returned false or failed a node:assert
//   error       any other failure: a TypeError, ENOENT, a timeout, a failing hook, a missing cause
//   subtests    a test or suite that failed only because tests inside it failed (they carry the outcome)
// A file-level event (below) is a load failure when it fails, and "no tests" when it passes.
import path from 'node:path';

/**
 * The synthetic test node:test emits for a file with no tests (or one that failed outside a test):
 * top level, named after the file as it was given on the command line (relative or absolute).
 */
export const isFileLevelEvent = (e) => e.nesting === 0 && (e.name === e.file || e.file.endsWith(`${path.sep}${path.normalize(e.name)}`));

/** A real test: not a suite and not the file-level event. */
export const isRealTest = (e) => e.kind !== 'suite' && !isFileLevelEvent(e);

/**
 * fast-check's report of a failed property is an Error "Property failed after N tests" whose cause
 * is what the predicate did: an Error "Property failed by returning false", or the error it threw.
 */
const FAST_CHECK_REPORT = /^Property failed after \d+ tests\b/;
const FAST_CHECK_FALSE = /^Property failed by returning false\b/;
const isAssertionError = (err) => err?.code === 'ERR_ASSERTION';

/** What failed, from an event's error chain (outermost first, node:test's wrapper included). */
function failureOf(errors = []) {
  const leaf = errors.at(-1);
  if (isAssertionError(leaf)) return 'assertion';
  const report = errors.at(-2);
  if (report && FAST_CHECK_REPORT.test(report.message ?? '') && FAST_CHECK_FALSE.test(leaf.message ?? '')) return 'assertion';
  return 'error';
}

/** The one outcome of an event; see the contract at the top of this file. */
export function outcomeOf(e) {
  if (e.skip) return 'skip';
  if (e.todo) return 'todo';
  if (e.type === 'test:pass') return 'pass';
  if (e.type !== 'test:fail') return 'error';
  if (e.failureType === 'cancelledByParent') return 'cancelled';
  if (e.failureType === 'subtestsFailed') return 'subtests';
  if (e.failureType !== 'testCodeFailure') return 'error';
  return failureOf(e.errors);
}

/** The error a failure ends in, for messages: `TypeError (Cannot read ...)`. */
export function describeFailure(e) {
  const leaf = e.errors?.at(-1);
  if (!leaf) return e.failureType ?? 'an unknown failure';
  return `${leaf.code ?? leaf.name ?? 'Error'} (${leaf.message})`;
}

/** Per-file counts and problems. `expectedFiles` and event `file`s are compared as given (use absolute paths). */
export function classifyRun(expectedFiles, events) {
  const byFile = new Map(expectedFiles.map((f) => [f, []]));
  for (const e of events) {
    if (!byFile.has(e.file)) byFile.set(e.file, []);
    byFile.get(e.file).push(e);
  }
  const files = [...byFile].map(([file, evs]) => classifyFile(file, evs));
  return { files, ok: files.every((f) => f.problems.length === 0) };
}

export function classifyFile(file, events) {
  const fileLevel = events.filter((e) => e.kind !== 'suite' && isFileLevelEvent(e));
  const real = events.filter(isRealTest);
  const suites = events.filter((e) => e.kind === 'suite');
  // Skip and todo are counted on real tests and on suites alike: a skipped suite reports no test of
  // its own, only itself. Suites are never counted as tests.
  const count = (list, outcome) => list.filter((e) => outcomeOf(e) === outcome).length;
  const result = {
    file,
    tests: real.length,
    skipped: count(real, 'skip') + count(suites, 'skip'),
    todo: count(real, 'todo') + count(suites, 'todo'),
    cancelled: count(real, 'cancelled'),
    failed: real.filter((e) => ['assertion', 'error'].includes(outcomeOf(e))).length,
    problems: [],
  };
  if (events.length === 0) result.problems.push('no test events: the file did not run');
  else if (fileLevel.some((e) => e.type === 'test:fail')) result.problems.push('failed outside any test (while loading or after its tests; its error is printed above)');
  else if (real.length === 0) result.problems.push('0 tests');
  if (result.skipped) result.problems.push(`${result.skipped} skipped`);
  if (result.todo) result.problems.push(`${result.todo} todo`);
  if (result.cancelled) result.problems.push(`${result.cancelled} cancelled`);
  return result;
}

/**
 * The empty-build check of scripts/test-nonempty.mjs. `green` and `empty` are the events of the
 * same files run on the real build and on an empty one, with `file` made relative to each run's root.
 * Every real test that passed on the real build must have run and failed on the empty one (an
 * assertion or an error inside the test, e.g. ENOENT on a build file): a test that passes there checks
 * nothing of the build, and one that has no result there (its file crashed while loading, it was
 * skipped, todo or cancelled, or it never ran) was not shown to check anything. Tests are matched by
 * file, depth and name; a name used twice needs as many failures as it had passes.
 */
export function emptyBuildVerdict(green, empty) {
  const key = (e) => `${e.file}\0${e.nesting}\0${e.name}`;
  const failedOnEmpty = new Map();
  for (const e of empty.filter(isRealTest)) {
    if (['assertion', 'error'].includes(outcomeOf(e))) failedOnEmpty.set(key(e), (failedOnEmpty.get(key(e)) ?? 0) + 1);
  }
  const passedOnEmpty = empty.filter((e) => isRealTest(e) && outcomeOf(e) === 'pass');
  const unproven = [];
  for (const e of green.filter((g) => isRealTest(g) && outcomeOf(g) === 'pass')) {
    const left = failedOnEmpty.get(key(e)) ?? 0;
    if (left > 0) failedOnEmpty.set(key(e), left - 1);
    else if (!passedOnEmpty.some((p) => key(p) === key(e))) unproven.push(e);
  }
  return { passedOnEmpty, unproven, ok: passedOnEmpty.length === 0 && unproven.length === 0 };
}
