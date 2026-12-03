// Judges a node:test run per file from scripts/lib/test-event-reporter.mjs lines. Pure functions:
// tests/props/test-run-classifier.test.mjs holds the properties.
//
// A file is ok when it ran at least one real test and none was skipped, todo or cancelled.
// "Real" excludes suites and the synthetic test node:test reports for a file that registers no
// test at all: a single top-level test named after the file path.
import path from 'node:path';

/**
 * The synthetic test node:test emits for a file with no tests (or one that failed outside a test):
 * top level, named after the file as it was given on the command line (relative or absolute).
 */
export const isFileLevelEvent = (e) => e.nesting === 0 && (e.name === e.file || e.file.endsWith(`${path.sep}${path.normalize(e.name)}`));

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
  const tests = events.filter((e) => e.kind !== 'suite');
  const fileLevel = tests.filter(isFileLevelEvent);
  const real = tests.filter((e) => !isFileLevelEvent(e));
  const count = (pred) => real.filter(pred).length;
  const result = {
    file,
    tests: real.length,
    skipped: count((e) => e.skip),
    todo: count((e) => e.todo),
    cancelled: count((e) => e.failureType === 'cancelledByParent'),
    failed: count((e) => e.type === 'test:fail' && e.failureType !== 'cancelledByParent'),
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

/** Real tests that passed (not skipped, not todo): in a run on an empty build, each one checks nothing of the build. */
export function passedTests(events) {
  return events.filter((e) => e.type === 'test:pass' && e.kind !== 'suite' && !e.skip && !e.todo && !isFileLevelEvent(e));
}
