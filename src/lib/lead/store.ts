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

/** `unknown`: the request went out but its outcome is not known (timeout, network, 5xx). */
export type ChannelState = 'pending' | 'sent' | 'failed' | 'skipped' | 'unknown';

/**
 * Delivery state of one lead, keyed by its submission id (the receipt is only shown to people).
 * No customer data (name, phone, note, product, page): nothing reads it back, the lead itself
 * lives in Telegram/POS.
 */
export interface LeadRecord {
  receipt: string;
  submissionId: string;
  /** When it was claimed; the duplicate guard holds for DEDUPE_TTL_MS from here. */
  createdAt: number;
  telegram: ChannelState;
  pos: ChannelState;
  /** Short code only (`pos-http-500`, `tg-timeout`…), never a response body or URL. */
  posError: string | null;
  telegramError: string | null;
  /** Set once POS holds a customer for this lead (found or created), even if the note failed. */
  posCustomerId: string | null;
}

export type LeadRecordPatch = Partial<Pick<LeadRecord, 'telegram' | 'pos' | 'posError' | 'telegramError' | 'posCustomerId'>>;

export type ClaimResult =
  /** Saved: this request owns the submission id and may deliver it. */
  | { kind: 'claimed' }
  /** Already delivered, in progress, or partly written: do not deliver again. */
  | { kind: 'existing'; record: LeadRecord }
  /** No room without dropping a lead still guarded (see claimSubmission): nothing saved, nothing removed. */
  | { kind: 'store-full' };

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
   * Claims `record.submissionId` at `now`, in one atomic step. An existing entry answers instead
   * (`existing`) unless nothing was written for it anywhere (no channel sent, pending or unknown,
   * no POS customer): then it is replaced, the retry may deliver. When full, room is made by
   * removing, oldest first, one such nothing-written entry, else one settled entry past its
   * DEDUPE_TTL_MS window; when nothing can go, the claim is `store-full`.
   */
  claimSubmission(record: LeadRecord, now: number): Promise<ClaimResult>;
  updateLead(submissionId: string, patch: LeadRecordPatch): Promise<void>;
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
/** Leads kept per instance. */
export const MAX_LEADS_KEPT = 500;
/** How long a submission id stays guarded against a second delivery (from its claim). */
export const DEDUPE_TTL_MS = DAY_MS;
/** Rate-limit keys kept per instance; past it expired keys are swept, then the oldest dropped. */
const MAX_RATE_KEYS = 10_000;
/** Certainly not delivered anywhere: every channel failed or skipped, and POS holds no customer. */
function nothingWritten(r: LeadRecord): boolean {
  return (r.telegram === 'failed' || r.telegram === 'skipped') && (r.pos === 'failed' || r.pos === 'skipped') && r.posCustomerId === null;
}

// Every method body below is synchronous up to its return: in one isolate no other request can
// run between a check and the write that follows it.
export class MemoryLeadStore implements LeadStore {
  /** By submission id, in claim order (a replaced entry moves to the end). */
  #leads = new Map<string, LeadRecord>();
  #hits = new Map<string, number[]>();
  #events: Record<BreakerEventKind, number[]> = { lead: [], 'pos-write': [] };
  #breaker: BreakerState | null = null;

  async claimSubmission(record: LeadRecord, now: number): Promise<ClaimResult> {
    const existing = this.#leads.get(record.submissionId);
    if (existing) {
      if (!nothingWritten(existing)) return { kind: 'existing', record: { ...existing } };
      this.#leads.delete(record.submissionId);
    } else if (this.#leads.size >= MAX_LEADS_KEPT) {
      // Oldest first. A nothing-written lead guards nothing (a retry may claim it anyway), so it
      // goes before any other; then a settled lead (not pending) whose window is over. Never a
      // lead that was or may have been delivered, or is in progress, while inside its window.
      let victim: string | null = null;
      for (const [id, r] of this.#leads) {
        if (nothingWritten(r)) {
          victim = id;
          break;
        }
      }
      if (victim === null) {
        for (const [id, r] of this.#leads) {
          if (r.createdAt + DEDUPE_TTL_MS <= now && r.telegram !== 'pending' && r.pos !== 'pending') {
            victim = id;
            break;
          }
        }
      }
      if (victim === null) return { kind: 'store-full' };
      this.#leads.delete(victim);
    }
    this.#leads.set(record.submissionId, { ...record });
    return { kind: 'claimed' };
  }

  async updateLead(submissionId: string, patch: LeadRecordPatch): Promise<void> {
    const current = this.#leads.get(submissionId);
    if (current) this.#leads.set(submissionId, { ...current, ...patch });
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
