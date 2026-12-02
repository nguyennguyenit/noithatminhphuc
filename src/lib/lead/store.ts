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

export interface LeadRecord {
  receipt: string;
  submissionId: string;
  createdAt: number;
  name: string;
  phone: string;
  note: string;
  productSlug: string | null;
  productName: string | null;
  pageUrl: string | null;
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
  saveLead(record: LeadRecord): Promise<void>;
  updateLead(receipt: string, patch: LeadRecordPatch): Promise<void>;
  findBySubmissionId(submissionId: string): Promise<LeadRecord | null>;
  /**
   * Records one hit for `key` at `now` and reports whether it is within `limit` hits in the
   * trailing `windowMs`. A rejected hit is not recorded.
   */
  hitRateLimit(key: string, now: number, limit: number, windowMs: number): Promise<boolean>;
  /** Appends an event (`lead` or `pos-write`) for breaker counting. */
  recordEvent(kind: BreakerEventKind, now: number): Promise<void>;
  /** Number of `kind` events in [since, now]. */
  countEvents(kind: BreakerEventKind, since: number, now: number): Promise<number>;
  getBreaker(): Promise<BreakerState | null>;
  setBreaker(state: BreakerState): Promise<void>;
}

export type BreakerEventKind = 'lead' | 'pos-write';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LEADS_KEPT = 500;
const RATE_KEYS_SWEEP_AT = 5000;

export class MemoryLeadStore implements LeadStore {
  #leads = new Map<string, LeadRecord>();
  #bySubmission = new Map<string, string>();
  #hits = new Map<string, number[]>();
  #events: Record<BreakerEventKind, number[]> = { lead: [], 'pos-write': [] };
  #breaker: BreakerState | null = null;

  async saveLead(record: LeadRecord): Promise<void> {
    this.#leads.set(record.receipt, { ...record });
    this.#bySubmission.set(record.submissionId, record.receipt);
    // Bounded: PII stays in memory only for the most recent leads of this instance.
    while (this.#leads.size > MAX_LEADS_KEPT) {
      const oldest = this.#leads.keys().next().value as string;
      const dropped = this.#leads.get(oldest);
      this.#leads.delete(oldest);
      if (dropped) this.#bySubmission.delete(dropped.submissionId);
    }
  }

  async updateLead(receipt: string, patch: LeadRecordPatch): Promise<void> {
    const current = this.#leads.get(receipt);
    if (current) this.#leads.set(receipt, { ...current, ...patch });
  }

  async findBySubmissionId(submissionId: string): Promise<LeadRecord | null> {
    const receipt = this.#bySubmission.get(submissionId);
    const record = receipt ? this.#leads.get(receipt) : undefined;
    return record ? { ...record } : null;
  }

  async hitRateLimit(key: string, now: number, limit: number, windowMs: number): Promise<boolean> {
    if (this.#hits.size > RATE_KEYS_SWEEP_AT) {
      for (const [k, times] of this.#hits) if (!times.some((t) => t > now - windowMs)) this.#hits.delete(k);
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

  async countEvents(kind: BreakerEventKind, since: number, now: number): Promise<number> {
    return this.#events[kind].filter((t) => t >= since && t <= now).length;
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
