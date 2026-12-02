// Run: pnpm test. MemoryLeadStore idempotency: a submission id stays claimed for DEDUPE_TTL_MS;
// a full store first drops nothing-written leads (oldest first), then expired settled ones, and
// refuses new claims instead of dropping a lead that is still guarded.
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

test('full of pending, unknown, sent, or failed-with-POS-customer leads inside the TTL → store-full, nothing removed', async () => {
  const guarded = [null, { telegram: 'unknown', pos: 'skipped' }, { telegram: 'failed', pos: 'unknown' }, { telegram: 'sent', pos: 'failed' }, { telegram: 'failed', pos: 'failed', posCustomerId: 'cus-1' }];
  for (const state of guarded) {
    const store = new MemoryLeadStore();
    await fill(store, MAX_LEADS_KEPT, state);
    assert.deepEqual(await store.claimSubmission(record('new'), T0 + 1), { kind: 'store-full' }, JSON.stringify(state));
    for (let i = 0; i < MAX_LEADS_KEPT; i++) assert.equal((await store.claimSubmission(record(`fill-${i}`), T0 + 1)).kind, 'existing', `${JSON.stringify(state)} fill-${i}`);
  }
});

test('full of failed/skipped leads without a POS customer → a new claim drops the oldest, one per claim; the new claim stays', async () => {
  for (const state of [{ telegram: 'failed', pos: 'skipped' }, { telegram: 'failed', pos: 'failed' }, { telegram: 'skipped', pos: 'skipped' }]) {
    const store = new MemoryLeadStore();
    await fill(store, MAX_LEADS_KEPT, state);
    assert.deepEqual(await store.claimSubmission(record('new', T0 + 1), T0 + 1), { kind: 'claimed' }, JSON.stringify(state));
    const kept = await store.claimSubmission(record('new', T0 + 2, 'MP-OTHER'), T0 + 2);
    assert.equal(kept.kind, 'existing', 'the new claim is never the one dropped');
    assert.equal(kept.record.receipt, 'MP-new');
  }

  // Which one went: fill-0 and fill-1 nothing-written, the rest delivered inside the TTL.
  const store = new MemoryLeadStore();
  await fill(store, MAX_LEADS_KEPT, { telegram: 'sent', pos: 'skipped' });
  for (const id of ['fill-0', 'fill-1']) await store.updateLead(id, { telegram: 'failed', pos: 'skipped' });
  assert.deepEqual(await store.claimSubmission(record('new', T0 + 1), T0 + 1), { kind: 'claimed' });
  // updateLead on a dropped id is a no-op: only the one still kept turns delivered.
  for (const id of ['new', 'fill-0', 'fill-1']) await store.updateLead(id, { telegram: 'sent' });
  const survivor = await store.claimSubmission(record('fill-1', T0 + 2, 'MP-OTHER'), T0 + 2);
  assert.equal(survivor.kind, 'existing', 'fill-1 kept');
  assert.equal(survivor.record.receipt, 'MP-fill-1');
  assert.deepEqual(await store.claimSubmission(record('fill-0', T0 + 2), T0 + 2), { kind: 'store-full' }, 'fill-0, the oldest, was dropped; nothing else can go');
  for (let i = 2; i < MAX_LEADS_KEPT; i++) assert.equal((await store.claimSubmission(record(`fill-${i}`), T0 + 2)).kind, 'existing', `fill-${i}`);
});

test('full: a nothing-written lead goes before an older expired delivered one', async () => {
  const store = new MemoryLeadStore();
  await store.claimSubmission(record('old-sent', T0), T0);
  await store.updateLead('old-sent', { telegram: 'sent', pos: 'skipped' });
  const later = T0 + DEDUPE_TTL_MS + 10;
  for (let i = 1; i < MAX_LEADS_KEPT; i++) {
    await store.claimSubmission(record(`fill-${i}`, later), later);
    await store.updateLead(`fill-${i}`, i === 250 ? { telegram: 'failed', pos: 'skipped' } : { telegram: 'sent', pos: 'skipped' });
  }
  assert.deepEqual(await store.claimSubmission(record('new-1', later), later), { kind: 'claimed' });
  assert.equal((await store.claimSubmission(record('old-sent', later), later)).kind, 'existing', 'expired delivered lead kept while a nothing-written one could go');
  assert.deepEqual(await store.claimSubmission(record('new-2', later), later), { kind: 'claimed' }, 'then the expired one goes');
  assert.deepEqual(await store.claimSubmission(record('old-sent', later), later), { kind: 'store-full' }, 'old-sent was dropped (no longer answers), nothing else can go');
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
