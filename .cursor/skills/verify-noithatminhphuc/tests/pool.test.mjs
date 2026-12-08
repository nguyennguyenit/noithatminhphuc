import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapPool } from '../lib/pool.mjs';

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

test('mapPool keeps input order when calls finish out of order', async () => {
  const out = await mapPool([30, 5, 20, 1], 4, async (ms, i) => { await delay(ms); return i; });
  assert.deepEqual(out, [0, 1, 2, 3]);
});

test('mapPool never runs more than limit calls at once', async () => {
  let inFlight = 0;
  let peak = 0;
  await mapPool(Array.from({ length: 12 }, (_, i) => i), 3, async () => {
    inFlight++;
    peak = Math.max(peak, inFlight);
    await delay(5);
    inFlight--;
  });
  assert.equal(peak, 3);
});

test('mapPool rejects with the first error and starts no new call after it', async () => {
  const started = [];
  await assert.rejects(
    mapPool([0, 1, 2, 3, 4, 5], 1, async (x) => { started.push(x); if (x === 1) throw new Error('boom'); }),
    /boom/,
  );
  assert.deepEqual(started, [0, 1]);
});

test('mapPool handles an empty list and refuses a bad limit', async () => {
  assert.deepEqual(await mapPool([], 4, async () => 1), []);
  await assert.rejects(mapPool([1], 0, async () => 1), RangeError);
});
