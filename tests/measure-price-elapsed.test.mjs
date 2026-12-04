// The two elapsed numbers scripts/measure-price-to-live.mjs prints ("3 s (0.1 phút)") are one
// measurement: the minutes are derived from the reported, rounded seconds, so they always agree.
// They used to be rounded separately from the raw value: a detection at 2.97 s printed
// "3 s (0 phút)", and tests/rebuild-measure-price.test.mjs failed whenever the price was seen in
// [2.95 s, 3 s) after t0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { elapsedFields } from '../scripts/lib/elapsed-time.mjs';
import { propertyOptions } from './helpers/fast-check-options.mjs';

test('2.97 s is reported as 3 s and 0.1 min (the rounding boundary that made the price test flaky)', () => {
  assert.deepEqual(elapsedFields(2.97), { elapsedSeconds: 3, elapsedMinutes: 0.1 });
  assert.deepEqual(elapsedFields(2.94), { elapsedSeconds: 2.9, elapsedMinutes: 0 });
});

test('the minutes always equal the reported seconds / 60, to 0.1 min', (t) => {
  fc.assert(fc.property(fc.double({ min: 0, max: 7200, noNaN: true }), (seconds) => {
    const { elapsedSeconds, elapsedMinutes } = elapsedFields(seconds);
    assert.equal(elapsedSeconds, Math.round(seconds * 10) / 10);
    assert.equal(elapsedMinutes, Number((elapsedSeconds / 60).toFixed(1)));
  }), propertyOptions(t, { examples: [[2.97], [2.95], [8.97], [0]] }));
});
