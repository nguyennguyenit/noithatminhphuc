// Where leads, delivery status, rate-limit hits and circuit-breaker counters live.
// The handler only talks to the `LeadStore` interface, so a durable store can replace the
// in-memory one without touching the handler. Platform-neutral: no node:*, fs or DB driver.
//
// `LEAD_STORE` empty or `memory` → `MemoryLeadStore`, one per isolate/instance:
//   - NOT durable: an isolate eviction, cold start or redeploy forgets every lead, counter and
//     breaker state;
//   - NOT shared: on Cloudflare Workers each isolate (and each location) has its own copy, so the
//     rate limit (5 / 10 min / IP) and the breaker (30 leads/hour, 100 POS writes/day) hold per
//     isolate only, and an attacker spread over many isolates can exceed them;
//   - the lead itself is never only here: success requires Telegram or POS to have received it.
// Any other `LEAD_STORE` value is "not supported yet": `resolveLeadStore` returns an error code
// and the handler answers 503 instead of silently falling back to memory.
//
// TODO: Cloudflare adapter (`LEAD_STORE=d1` and/or `kv`): implement `LeadStore` on a D1 binding
// (leads, deliveries, rate-limit and breaker tables; atomic counters via single statements) or KV
// (rate limit/breaker only; eventually consistent, so not exact). Needs a binding in the Worker
// config, which this branch does not add. The binding object would come from the runtime env
// through the route adapter, not from a global.

export type ChannelState = 'pending' | 'sent' | 'failed' | 'skipped';

/**
 * Delivery state of one lead. No customer data (name, phone, note, product, page): nothing reads
 * it back, the lead itself lives in Telegram/POS.
 */
export interface LeadRecord {
  receipt: string;
  submissionId: string;
  createdAt: number;
  telegram: ChannelState;
  pos: ChannelState;
  /** Short code only (`pos-http-500`, `tg-timeout`…), never a response body or URL. */
  posError: string | null;
  telegramError: string | null;
  posCustomerId: string | null;
}

export type LeadRecordPatch = Partial<Pick<LeadRecord, 'telegram' | 'pos' | 'posError' | 'telegramError' | 'posCustomerId'>>;

/** Sticky POS breaker. `resetMarker` = value of LEAD_POS_BREAKER_RESET when it opened. */
export interface BreakerState {
  open: boolean;
  openedAt: number | null;
  reason: 'leads-per-hour' | 'pos-writes-per-day' | null;
  resetMarker: string;
  /** Counters only consider events at or after this instant (moved forward on a manual reset). */
  countSince: number;
}

export interface LeadStore {
  /**
   * Saves `record` unless a lead with the same submissionId is delivered (a channel `sent`) or still
   * in progress (a channel `pending`): then returns that lead and saves nothing. Check and save are
   * one atomic step, so two concurrent submits of one form cannot both be delivered.
   */
  claimSubmission(record: LeadRecord): Promise<LeadRecord | null>;
  updateLead(receipt: string, patch: LeadRecordPatch): Promise<void>;
  /**
   * Records one hit for `key` at `now` and reports whether it is within `limit` hits in the
   * trailing `windowMs`. A rejected hit is not recorded.
   */
  hitRateLimit(key: string, now: number, limit: number, windowMs: number): Promise<boolean>;
  /** Appends an event (`lead` or `pos-write`) for breaker counting. */
  recordEvent(kind: BreakerEventKind, now: number): Promise<void>;
  /**
   * Atomically records `count` events at `now` when the events at or after `since` plus `count`
   * stay within `limit`; otherwise records nothing and returns false. Events stamped later than
   * `now` (a concurrent request that read the clock later) count too.
   */
  recordEventsWithin(kind: BreakerEventKind, count: number, since: number, now: number, limit: number): Promise<boolean>;
  /** Number of `kind` events at or after `since` (later timestamps included). */
  countEvents(kind: BreakerEventKind, since: number): Promise<number>;
  getBreaker(): Promise<BreakerState | null>;
  setBreaker(state: BreakerState): Promise<void>;
}

export type BreakerEventKind = 'lead' | 'pos-write';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LEADS_KEPT = 500;
/** Rate-limit keys kept per instance; past it expired keys are swept, then the oldest dropped. */
const MAX_RATE_KEYS = 10_000;

// Every method body below is synchronous up to its return: in one isolate no other request can
// run between a check and the write that follows it.
export class MemoryLeadStore implements LeadStore {
  #leads = new Map<string, LeadRecord>();
  #bySubmission = new Map<string, string>();
  #hits = new Map<string, number[]>();
  #events: Record<BreakerEventKind, number[]> = { lead: [], 'pos-write': [] };
  #breaker: BreakerState | null = null;

  async claimSubmission(record: LeadRecord): Promise<LeadRecord | null> {
    const existingReceipt = this.#bySubmission.get(record.submissionId);
    const existing = existingReceipt ? this.#leads.get(existingReceipt) : undefined;
    if (existing && [existing.telegram, existing.pos].some((s) => s === 'sent' || s === 'pending')) return { ...existing };
    this.#leads.set(record.receipt, { ...record });
    this.#bySubmission.set(record.submissionId, record.receipt);
    while (this.#leads.size > MAX_LEADS_KEPT) {
      // Oldest lead not delivered on any channel goes first; a delivered lead (the idempotency
      // answer for a retry) only when every kept lead is delivered.
      let victim: [string, LeadRecord] | undefined;
      for (const entry of this.#leads) {
        if (entry[1].telegram !== 'sent' && entry[1].pos !== 'sent') {
          victim = entry;
          break;
        }
      }
      const [oldest, dropped] = victim ?? (this.#leads.entries().next().value as [string, LeadRecord]);
      this.#leads.delete(oldest);
      // Only when the mapping still points at the dropped lead (a retry may have replaced it).
      if (this.#bySubmission.get(dropped.submissionId) === oldest) this.#bySubmission.delete(dropped.submissionId);
    }
    return null;
  }

  async updateLead(receipt: string, patch: LeadRecordPatch): Promise<void> {
    const current = this.#leads.get(receipt);
    if (current) this.#leads.set(receipt, { ...current, ...patch });
  }

  async hitRateLimit(key: string, now: number, limit: number, windowMs: number): Promise<boolean> {
    if (!this.#hits.has(key) && this.#hits.size >= MAX_RATE_KEYS) {
      for (const [k, times] of this.#hits) if (!times.some((t) => t > now - windowMs)) this.#hits.delete(k);
      for (const k of this.#hits.keys()) {
        if (this.#hits.size < MAX_RATE_KEYS) break;
        this.#hits.delete(k);
      }
    }
    const recent = (this.#hits.get(key) ?? []).filter((t) => t > now - windowMs);
    if (recent.length >= limit) {
      this.#hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.#hits.set(key, recent);
    return true;
  }

  async recordEvent(kind: BreakerEventKind, now: number): Promise<void> {
    const list = this.#events[kind].filter((t) => t > now - DAY_MS);
    list.push(now);
    this.#events[kind] = list;
  }

  async recordEventsWithin(kind: BreakerEventKind, count: number, since: number, now: number, limit: number): Promise<boolean> {
    const list = this.#events[kind].filter((t) => t > now - DAY_MS);
    this.#events[kind] = list;
    if (list.filter((t) => t >= since).length + count > limit) return false;
    for (let i = 0; i < count; i++) list.push(now);
    return true;
  }

  async countEvents(kind: BreakerEventKind, since: number): Promise<number> {
    return this.#events[kind].filter((t) => t >= since).length;
  }

  async getBreaker(): Promise<BreakerState | null> {
    return this.#breaker ? { ...this.#breaker } : null;
  }

  async setBreaker(state: BreakerState): Promise<void> {
    this.#breaker = { ...state };
  }
}

export type StoreResolution = { ok: true; store: LeadStore } | { ok: false; code: 'lead-store-unsupported' };

let sharedMemoryStore: MemoryLeadStore | null = null;

/** Store selected by `LEAD_STORE`; the memory store is shared by every request of this instance. */
export function resolveLeadStore(raw: string | undefined): StoreResolution {
  const value = (raw ?? '').trim();
  if (value !== '' && value !== 'memory') return { ok: false, code: 'lead-store-unsupported' };
  sharedMemoryStore ??= new MemoryLeadStore();
  return { ok: true, store: sharedMemoryStore };
}
