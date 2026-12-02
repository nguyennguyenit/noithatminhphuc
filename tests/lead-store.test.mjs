// Run: pnpm test. MemoryLeadStore idempotency: a submission id stays claimed for DEDUPE_TTL_MS,
// a full store refuses new claims instead of dropping one still in its window.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryLeadStore, MAX_LEADS_KEPT, DEDUPE_TTL_MS } from '../src/lib/lead/store.ts';

const T0 = Date.UTC(2026, 11, 3, 3, 0, 0);
const record = (submissionId, createdAt = T0, receipt = `MP-${submissionId}`) => ({ receipt, submissionId, createdAt, telegram: 'pending', pos: 'pending', posError: null, telegramError: null, posCustomerId: null });

async function fill(store, n, state, at = T0) {
  for (let i = 0; i < n; i++) {
    assert.deepEqual(await store.claimSubmission(record(`fill-${i}`, at), at), { kind: 'claimed' });
    if (state) await store.updateLead(`fill-${i}`, state);
  }
}

test('pending or delivered blocks a second claim; nothing-written failed/skipped can be claimed again', async () => {
  const store = new MemoryLeadStore();
  assert.deepEqual(await store.claimSubmission(record('sub-1'), T0), { kind: 'claimed' });
  const pending = await store.claimSubmission(record('sub-1', T0, 'MP-OTHER'), T0);
  assert.equal(pending.kind, 'existing');
  assert.equal(pending.record.receipt, 'MP-sub-1');
  await store.updateLead('sub-1', { telegram: 'sent', pos: 'skipped' });
  assert.equal((await store.claimSubmission(record('sub-1', T0, 'MP-OTHER'), T0)).record.telegram, 'sent');

  await store.claimSubmission(record('sub-2'), T0);
  await store.updateLead('sub-2', { telegram: 'failed', pos: 'skipped' });
  assert.deepEqual(await store.claimSubmission(record('sub-2', T0, 'MP-RETRY'), T0), { kind: 'claimed' }, 'nothing written → retry allowed');

  // POS created the customer, then the note and Telegram failed: something was written, no retry.
  await store.claimSubmission(record('sub-3'), T0);
  await store.updateLead('sub-3', { telegram: 'failed', pos: 'failed', posCustomerId: 'cus-1' });
  assert.equal((await store.claimSubmission(record('sub-3', T0, 'MP-RETRY'), T0)).kind, 'existing');
});

test('full of delivered leads inside the TTL → store-full, nothing removed, every old id still answers', async () => {
  const store = new MemoryLeadStore();
  await fill(store, MAX_LEADS_KEPT, { telegram: 'sent', pos: 'skipped' });
  assert.deepEqual(await store.claimSubmission(record('new'), T0 + 1000), { kind: 'store-full' });
  assert.deepEqual(await store.claimSubmission(record('new'), T0 + 1000), { kind: 'store-full' }, 'the refused claim left no entry');
  for (let i = 0; i < MAX_LEADS_KEPT; i++) assert.equal((await store.claimSubmission(record(`fill-${i}`), T0 + 1000)).kind, 'existing', `fill-${i}`);
});

test('full of pending or undelivered leads inside the TTL → store-full; a new claim never removes itself', async () => {
  for (const state of [null, { telegram: 'failed', pos: 'skipped' }]) {
    const store = new MemoryLeadStore();
    await fill(store, MAX_LEADS_KEPT, state);
    assert.deepEqual(await store.claimSubmission(record('new'), T0 + 1), { kind: 'store-full' });
  }
});

test('full, oldest past the TTL → the oldest expired lead makes room, one at a time; the new claim stays', async () => {
  const store = new MemoryLeadStore();
  await store.claimSubmission(record('old-a', T0), T0);
  await store.updateLead('old-a', { telegram: 'sent', pos: 'skipped' });
  await store.claimSubmission(record('old-b', T0 + 1), T0 + 1);
  await store.updateLead('old-b', { telegram: 'sent', pos: 'skipped' });
  for (let i = 2; i < MAX_LEADS_KEPT; i++) await store.claimSubmission(record(`fill-${i}`, T0 + DEDUPE_TTL_MS), T0 + DEDUPE_TTL_MS);
  const later = T0 + DEDUPE_TTL_MS + 10;
  assert.deepEqual(await store.claimSubmission(record('new-1', later), later), { kind: 'claimed' });
  assert.equal((await store.claimSubmission(record('new-1', later), later)).kind, 'existing', 'new claim kept');
  assert.equal((await store.claimSubmission(record('old-b', later), later)).kind, 'existing', 'old-b kept: old-a, the oldest, went first');
  // old-a's window is over: it may be claimed again, old-b (expired) makes room.
  assert.deepEqual(await store.claimSubmission(record('old-a', later), later), { kind: 'claimed' });
  assert.deepEqual(await store.claimSubmission(record('z', later), later), { kind: 'store-full' }, 'everything left is inside its TTL');
});

test('a pending lead is never removed, even past the TTL', async () => {
  const store = new MemoryLeadStore();
  await fill(store, MAX_LEADS_KEPT, null);
  const muchLater = T0 + 3 * DEDUPE_TTL_MS;
  assert.deepEqual(await store.claimSubmission(record('new', muchLater), muchLater), { kind: 'store-full' });
});
