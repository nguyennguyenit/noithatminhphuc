// Properties of scripts/lib/test-run-classifier.mjs, the judge behind scripts/test-nonempty.mjs.
// Each generated run is a list of test files; each file either produced no events, registered no
// test (node:test then reports one passing test named after the file), failed outside a test, or
// ran tests with outcomes pass/fail/skip/todo/cancelled, some inside a suite, and possibly beside a
// skipped or todo suite (node:test reports such a suite as one suite event with skip or todo set, and
// none of its tests). Events of different files interleave in any order, as they do when files run
// in parallel.
//
// Counterexamples from history run first (`examples`):
// - a file with zero tests, counted by the TAP summary as one passing test;
// - a4a809e^: tests/dist/dist-policy.test.mjs, 9 of 10 tests skipped (pages not built);
// - c7251c5: 7 tests cancelledByParent when an unref'd timer was the only pending work;
// - f54a75a: counts read from a previous run, i.e. a configured file with no events in this one;
// - a regular test beside describe.skip(): suite events were dropped before counting skips.
import { test } from 'node:test';
import fc from 'fast-check';
import { classifyRun, isFileLevelEvent } from '../../scripts/lib/test-run-classifier.mjs';
import { propertyOptions } from '../helpers/fast-check-options.mjs';

const OUTCOMES = ['pass', 'fail', 'skip', 'todo', 'cancelled'];
const fileAt = (i) => `/repo/tests/f${i}.test.mjs`;

const arbFile = fc.oneof(
  fc.record({ kind: fc.constant('no-events') }),
  fc.record({ kind: fc.constant('no-tests'), absoluteName: fc.boolean() }),
  fc.record({ kind: fc.constant('crash'), absoluteName: fc.boolean() }),
  fc.record({
    kind: fc.constant('tests'),
    tests: fc.array(fc.record({ outcome: fc.constantFrom(...OUTCOMES), inSuite: fc.boolean() }), { minLength: 1, maxLength: 12 }),
    markedSuite: fc.constantFrom(null, 'skip', 'todo'),
  }),
);
const arbRun = fc.array(arbFile, { minLength: 1, maxLength: 6 });
const arbOrder = fc.array(fc.nat(), { maxLength: 80 });

/** The events node:test plus scripts/lib/test-event-reporter.mjs produce for a modelled file. */
function eventsOf(model, i) {
  const file = fileAt(i);
  const fileLevel = (type) => ({ type, file, name: model.absoluteName ? file : `tests/f${i}.test.mjs`, nesting: 0, kind: 'test', skip: false, todo: false });
  if (model.kind === 'no-events') return [];
  if (model.kind === 'no-tests') return [fileLevel('test:pass')];
  if (model.kind === 'crash') return [{ ...fileLevel('test:fail'), failureType: 'testCodeFailure' }];
  const events = model.tests.map((t, j) => ({
    type: t.outcome === 'fail' || t.outcome === 'cancelled' ? 'test:fail' : 'test:pass',
    file,
    name: `case ${j}`,
    nesting: t.inSuite ? 1 : 0,
    kind: 'test',
    skip: t.outcome === 'skip',
    todo: t.outcome === 'todo',
    failureType: { fail: 'testCodeFailure', cancelled: 'cancelledByParent' }[t.outcome],
  }));
  if (model.tests.some((t) => t.inSuite)) events.push({ type: 'test:pass', file, name: 'suite', nesting: 0, kind: 'suite', skip: false, todo: false });
  if (model.markedSuite) events.push({ type: 'test:pass', file, name: 'marked suite', nesting: 0, kind: 'suite', skip: model.markedSuite === 'skip', todo: model.markedSuite === 'todo' });
  return events;
}

/** Interleaves the files' events: a stable sort on keys drawn from `order`. */
function interleave(perFile, order) {
  const all = perFile.flat();
  return all.map((e, k) => [order[k % Math.max(order.length, 1)] ?? 0, k, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , e]) => e);
}

/** What the file should be judged, from the model alone. */
const expectedOk = (m) => m.kind === 'tests' && !m.markedSuite && m.tests.every((t) => !['skip', 'todo', 'cancelled'].includes(t.outcome));

const HISTORY = [
  [[{ kind: 'no-tests', absoluteName: false }], []],
  [[{ kind: 'tests', tests: [...Array(9).fill({ outcome: 'skip', inSuite: false }), { outcome: 'pass', inSuite: false }], markedSuite: null }], []],
  [[{ kind: 'tests', tests: [{ outcome: 'pass', inSuite: false }, ...Array(7).fill({ outcome: 'cancelled', inSuite: false })], markedSuite: null }], []],
  [[{ kind: 'tests', tests: [{ outcome: 'pass', inSuite: false }], markedSuite: null }, { kind: 'no-events' }], []],
  // test('regular') + describe.skip(...): the skipped suite reports only itself.
  [[{ kind: 'tests', tests: [{ outcome: 'pass', inSuite: false }], markedSuite: 'skip' }], []],
];

test('P1: a file is ok iff it ran >= 1 real test and none was skipped, todo or cancelled', (t) => {
  fc.assert(fc.property(arbRun, arbOrder, (models, order) => {
    const { files } = classifyRun(models.map((_, i) => fileAt(i)), interleave(models.map(eventsOf), order));
    return models.every((m, i) => (files.find((f) => f.file === fileAt(i)).problems.length === 0) === expectedOk(m));
  }), propertyOptions(t, { examples: HISTORY }));
});

test('P2: the run is ok iff every configured file is ok; a configured file without events fails it', (t) => {
  fc.assert(fc.property(arbRun, arbOrder, (models, order) => {
    const run = classifyRun(models.map((_, i) => fileAt(i)), interleave(models.map(eventsOf), order));
    return run.ok === models.every(expectedOk) && run.files.length === models.length;
  }), propertyOptions(t, { examples: HISTORY }));
});

test('P3: the verdict does not depend on how the files\' events interleave', (t) => {
  fc.assert(fc.property(arbRun, arbOrder, arbOrder, (models, a, b) => {
    const judge = (order) => JSON.stringify(classifyRun(models.map((_, i) => fileAt(i)), interleave(models.map(eventsOf), order)));
    return judge(a) === judge(b);
  }), propertyOptions(t, { examples: HISTORY.map(([m]) => [m, [], [3, 1, 2]]) }));
});

test('P4: only the file-level event is taken for one; real tests, at any depth, never are', (t) => {
  fc.assert(fc.property(arbRun, (models) => models.every((m, i) => eventsOf(m, i).every((e) => isFileLevelEvent(e) === ['no-tests', 'crash'].includes(m.kind)))),
    propertyOptions(t));
});
