// Sticky circuit breaker that stops writing leads into Pancake POS during spam bursts
// (records written to POS cannot be deleted through the API).
//
// Opens when either holds (defaults-and-approvals Q9):
//   - more than 30 leads in the trailing hour (the 31st lead opens it);
//   - more than 100 POS writes in the trailing 24 hours (the 101st write attempt opens it).
// While open, leads still go to Telegram with the flag "POS: tạm khoá (cầu dao)" and a warning;
// nothing is written to POS. It does NOT close by itself when traffic drops.
//
// Manual reset: change the value of LEAD_POS_BREAKER_RESET (any new value, e.g. today's date)
// and redeploy/restart. The breaker remembers the value it saw when it opened; on the next lead
// a different value closes it and restarts both counters from that moment, so the burst that
// opened it is not counted again.
import type { BreakerState, LeadStore } from './store.ts';

export const LEADS_PER_HOUR_LIMIT = 30;
export const POS_WRITES_PER_DAY_LIMIT = 100;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export interface BreakerCheck {
  open: boolean;
  /** True only for the call that opened it (the Telegram message then carries the alert). */
  justOpened: boolean;
  reason: BreakerState['reason'];
}

async function current(store: LeadStore, resetMarker: string, now: number): Promise<BreakerState> {
  const state = await store.getBreaker();
  if (!state) {
    const fresh: BreakerState = { open: false, openedAt: null, reason: null, resetMarker, countSince: 0 };
    await store.setBreaker(fresh);
    return fresh;
  }
  if (state.open && state.resetMarker !== resetMarker) {
    const closed: BreakerState = { open: false, openedAt: null, reason: null, resetMarker, countSince: now };
    await store.setBreaker(closed);
    return closed;
  }
  if (!state.open && state.resetMarker !== resetMarker) {
    const remembered = { ...state, resetMarker };
    await store.setBreaker(remembered);
    return remembered;
  }
  return state;
}

async function open(store: LeadStore, state: BreakerState, reason: NonNullable<BreakerState['reason']>, now: number): Promise<BreakerCheck> {
  await store.setBreaker({ ...state, open: true, openedAt: now, reason });
  return { open: true, justOpened: true, reason };
}

/**
 * Counts this lead, then reports whether POS writes are blocked. Call once per accepted lead.
 * While open nothing is recorded: the reset restarts the counters anyway.
 * Read, count and open are separate store calls: fine for the in-memory store (one isolate, the
 * worst race is two "vừa mở" warnings); a shared D1/KV store must do them in one statement.
 */
export async function registerLead(store: LeadStore, resetMarker: string, now: number): Promise<BreakerCheck> {
  const state = await current(store, resetMarker, now);
  if (state.open) return { open: true, justOpened: false, reason: state.reason };
  await store.recordEvent('lead', now);
  const leads = await store.countEvents('lead', Math.max(state.countSince, now - HOUR_MS));
  if (leads > LEADS_PER_HOUR_LIMIT) return open(store, state, 'leads-per-hour', now);
  return { open: false, justOpened: false, reason: null };
}

/**
 * Call after the POS lookup, right before writing: reserves `writes` POS writes (2 = create the
 * customer + note, 1 = note only) in one atomic step, or opens the breaker instead and nothing
 * may be written.
 */
export async function registerPosWrite(store: LeadStore, resetMarker: string, now: number, writes = 1): Promise<BreakerCheck> {
  const state = await current(store, resetMarker, now);
  if (state.open) return { open: true, justOpened: false, reason: state.reason };
  if (await store.recordEventsWithin('pos-write', writes, Math.max(state.countSince, now - DAY_MS), now, POS_WRITES_PER_DAY_LIMIT)) {
    return { open: false, justOpened: false, reason: null };
  }
  return open(store, state, 'pos-writes-per-day', now);
}
