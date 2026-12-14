// Run: pnpm test. Sticky POS circuit breaker, rate limit and store selection.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryLeadStore, resolveLeadStore } from '../src/lib/lead/store.ts';
import { registerLead, registerPosWrite, LEADS_PER_HOUR_LIMIT, POS_WRITES_PER_DAY_LIMIT } from '../src/lib/lead/breaker.ts';

const T0 = Date.UTC(2026, 11, 3, 3, 0, 0);
const MIN = 60_000;

test('the 31st lead in an hour opens the breaker; it stays open after the hour (sticky)', async () => {
  const store = new MemoryLeadStore();
  for (let i = 0; i < LEADS_PER_HOUR_LIMIT; i++) assert.equal((await registerLead(store, '', T0 + i * MIN)).open, false);
  const opened = await registerLead(store, '', T0 + 31 * MIN);
  assert.deepEqual(opened, { open: true, justOpened: true, reason: 'leads-per-hour' });
  const later = await registerLead(store, '', T0 + 5 * 60 * MIN);
  assert.deepEqual(later, { open: true, justOpened: false, reason: 'leads-per-hour' });
  assert.equal((await registerPosWrite(store, '', T0 + 5 * 60 * MIN)).open, true);
});

test('30 leads spread over more than an hour do not open it', async () => {
  const store = new MemoryLeadStore();
  for (let i = 0; i < 60; i++) assert.equal((await registerLead(store, '', T0 + i * 3 * MIN)).open, false, `lead ${i}`);
});

test('changing LEAD_POS_BREAKER_RESET closes it and restarts the counters', async () => {
  const store = new MemoryLeadStore();
  for (let i = 0; i <= LEADS_PER_HOUR_LIMIT; i++) await registerLead(store, 'v1', T0 + i * 1000);
  assert.equal((await registerLead(store, 'v1', T0 + MIN)).open, true);
  const reset = await registerLead(store, 'v2', T0 + 2 * MIN);
  assert.equal(reset.open, false);
  assert.equal((await registerPosWrite(store, 'v2', T0 + 2 * MIN)).open, false);
});

test('the 101st POS write in a day opens it instead of writing', async () => {
  const store = new MemoryLeadStore();
  for (let i = 0; i < POS_WRITES_PER_DAY_LIMIT; i++) assert.equal((await registerPosWrite(store, '', T0 + i * 10 * MIN)).open, false);
  assert.deepEqual(await registerPosWrite(store, '', T0 + 1000 * MIN), { open: true, justOpened: true, reason: 'pos-writes-per-day' });
});

test('rate limit: 5 hits per 10 minutes per key, rejected hits not counted', async () => {
  const store = new MemoryLeadStore();
  for (let i = 0; i < 5; i++) assert.equal(await store.hitRateLimit('ip-a', T0 + i, 5, 10 * MIN), true);
  assert.equal(await store.hitRateLimit('ip-a', T0 + 10, 5, 10 * MIN), false);
  assert.equal(await store.hitRateLimit('ip-b', T0 + 10, 5, 10 * MIN), true);
  assert.equal(await store.hitRateLimit('ip-a', T0 + 10 * MIN + 1, 5, 10 * MIN), true);
});

test('LEAD_STORE: empty or memory → shared memory store; anything else unsupported', () => {
  const a = resolveLeadStore(undefined);
  const b = resolveLeadStore(' memory ');
  assert.equal(a.ok, true);
  assert.equal(a.store, b.store);
  assert.deepEqual(resolveLeadStore('postgres://x'), { ok: false, code: 'lead-store-unsupported' });
});

test('POS writes are counted per real write and reserved atomically: concurrent reservations never pass the daily limit', async () => {
  const store = new MemoryLeadStore();
  for (let i = 0; i < POS_WRITES_PER_DAY_LIMIT - 2; i++) assert.equal((await registerPosWrite(store, '', T0)).open, false);
  // 98 used: a new customer (create + note = 2) still fits, the next one does not.
  assert.equal((await registerPosWrite(store, '', T0, 2)).open, false);
  assert.equal((await registerPosWrite(store, '', T0, 1)).open, true);

  const racing = new MemoryLeadStore();
  for (let i = 0; i < POS_WRITES_PER_DAY_LIMIT - 1; i++) await registerPosWrite(racing, '', T0);
  const results = await Promise.all([registerPosWrite(racing, '', T0), registerPosWrite(racing, '', T0), registerPosWrite(racing, '', T0)]);
  assert.equal(results.filter((r) => !r.open).length, 1, 'only one of the racing writes gets the last slot');
  assert.equal(await racing.countEvents('pos-write', 0), POS_WRITES_PER_DAY_LIMIT);
});

test('a reservation made with an older timestamp still sees later reservations: never more than 100 POS writes', async () => {
  const store = new MemoryLeadStore();
  for (let i = 0; i < POS_WRITES_PER_DAY_LIMIT - 2; i++) await registerPosWrite(store, '', T0);
  assert.equal((await registerPosWrite(store, '', T0 + 5000, 1)).open, false, 'newer request takes the 99th');
  assert.equal((await registerPosWrite(store, '', T0, 2)).open, true, 'older request may not take 100th + 101st');
  assert.equal(await store.countEvents('pos-write', 0), POS_WRITES_PER_DAY_LIMIT - 1);
});

test('while the breaker is open, leads are not recorded (the event list does not grow)', async () => {
  const store = new MemoryLeadStore();
  for (let i = 0; i <= LEADS_PER_HOUR_LIMIT; i++) await registerLead(store, '', T0 + i);
  const before = await store.countEvents('lead', 0);
  for (let i = 0; i < 50; i++) assert.equal((await registerLead(store, '', T0 + 100 + i)).open, true);
  assert.equal(await store.countEvents('lead', 0), before);
});
