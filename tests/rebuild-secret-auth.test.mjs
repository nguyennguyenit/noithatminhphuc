// Shared-secret check for the rebuild endpoints (POS webhook header, cron Bearer).
// Acceptance: reports/fable-acceptance-dot3.md D3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_SECRET_LENGTH, checkBearer, checkSecret } from '../src/lib/http/secret-auth.ts';

const GOOD = 'S'.repeat(20) + '0123456789AB'; // 32 characters
const flip = (s, i) => s.slice(0, i) + (s[i] === 'x' ? 'y' : 'x') + s.slice(i + 1);

test('the minimum secret length is 32', () => {
  assert.equal(MIN_SECRET_LENGTH, 32);
  assert.equal(GOOD.length, 32);
});

test('an unusable configured secret is "not configured" (503) even when the caller presents the same value', () => {
  const short = GOOD.slice(1); // 31
  for (const configured of [undefined, '', short, ` ${GOOD}`, `${GOOD}\n`, `${GOOD} `]) {
    for (const presented of [undefined, null, '', configured, GOOD]) {
      assert.deepEqual(checkSecret(configured, presented), { ok: false, status: 503 }, JSON.stringify([configured, presented]));
    }
  }
});

test('a usable secret admits only the exact value', () => {
  assert.deepEqual(checkSecret(GOOD, GOOD), { ok: true });
  for (const presented of [undefined, null, '', flip(GOOD, 0), flip(GOOD, 31), GOOD.slice(1), `${GOOD}x`, GOOD.toLowerCase(), `${GOOD} `]) {
    assert.deepEqual(checkSecret(GOOD, presented), { ok: false, status: 401 }, JSON.stringify(presented));
  }
  const long = 'k'.repeat(80);
  assert.deepEqual(checkSecret(long, long), { ok: true });
  assert.deepEqual(checkSecret(long, flip(long, 40)), { ok: false, status: 401 });
});

test('Bearer: the header must be exactly "Bearer <secret>"', () => {
  assert.deepEqual(checkBearer(GOOD, `Bearer ${GOOD}`), { ok: true });
  for (const header of [undefined, null, '', GOOD, `bearer ${GOOD}`, `Bearer  ${GOOD}`, `Bearer ${GOOD} `, `Basic ${GOOD}`, `Bearer ${flip(GOOD, 5)}`]) {
    assert.deepEqual(checkBearer(GOOD, header), { ok: false, status: 401 }, JSON.stringify(header));
  }
  assert.deepEqual(checkBearer(undefined, `Bearer ${GOOD}`), { ok: false, status: 503 });
  assert.deepEqual(checkBearer('short', 'Bearer short'), { ok: false, status: 503 });
});
