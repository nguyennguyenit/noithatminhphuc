// Small WRITE client for leads into Pancake POS Open API (https://pos.pancake.vn/developers/api/en/customer.md):
//   1. GET  /shops/{SHOP_ID}/customers?search=<phone>  → reuse a customer whose phone_numbers[]
//      contains exactly the same normalised number (search is a fuzzy keyword, so we re-check);
//   2. POST /shops/{SHOP_ID}/customers {name, phoneNumber} when none matches (no createType=force);
//   3. POST /shops/{SHOP_ID}/customers/{CUSTOMER_ID}/create_note {message}.
// Auth: `api_key` query parameter (authentication.md), so the key is part of every URL. Hence:
//   - requests go only to https://pos.pages.fm/api/v1 or an http loopback mock;
//   - errors are short codes (`pos-timeout`, `pos-http-<status>`, `pos-bad-response`,
//     `pos-not-configured`, `pos-config`, `pos-network`), never a URL, body or `cause`.
// Each request has its own timeout covering the response body too (withTimeout, default 4 s). No retry: the handler reports the
// failure to Telegram, and a blind retry of a POST could create a duplicate customer.
//
// UNVERIFIED on the real shop (no sandbox): whether `search` matches phone numbers, and whether
// {CUSTOMER_ID} in create_note is the customer's `id` or `customer_id` (the docs show both).
// This client uses `id`.
// TODO: once PRs #3/#5 are merged, use src/lib/catalog/pos-base-url.ts and catalog/errors.ts
// instead of the local base-URL check below.
import { normalizeVnPhone } from './validate.ts';
import { isAbortError, withTimeout } from './timeout.ts';

export const POS_DEFAULT_BASE_URL = 'https://pos.pages.fm/api/v1';
export const POS_DEFAULT_SHOP_ID = '407195186';
export const POS_REQUEST_TIMEOUT_MS = 4000;
// What a POS customer id may look like before it goes into a URL path and the Telegram POS line;
// anything else is treated as "no id".
const CUSTOMER_ID = /^[A-Za-z0-9_-]{1,64}$/;

export type PosErrorCode =
  | 'pos-not-configured'
  | 'pos-config'
  | 'pos-timeout'
  | 'pos-network'
  | 'pos-bad-response'
  | `pos-http-${number}`;

export class PosLeadError extends Error {
  readonly code: PosErrorCode;
  /** Set when the customer already exists (found or just created) and only the note failed. */
  readonly customer: WriteLeadResult | null;

  constructor(code: PosErrorCode, customer: WriteLeadResult | null = null) {
    super(`pancake pos: ${code}`);
    this.name = 'PosLeadError';
    this.code = code;
    this.customer = customer;
  }
}

export interface PosLeadConfig {
  apiKey: string;
  shopId: string;
  baseUrl: string;
}

const LOOPBACK_HOSTS: Record<string, true> = { '127.0.0.1': true, localhost: true, '[::1]': true };

function resolveBaseUrl(raw: string | undefined): string | null {
  const value = (raw ?? '').trim();
  if (!value) return POS_DEFAULT_BASE_URL;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.username || url.password || url.search || url.hash) return null;
  if (url.protocol === 'https:' && url.hostname === 'pos.pages.fm' && url.port === '' && /^\/api\/v1\/?$/.test(url.pathname)) {
    return POS_DEFAULT_BASE_URL;
  }
  if (url.protocol === 'http:' && Object.hasOwn(LOOPBACK_HOSTS, url.hostname)) return url.href.replace(/\/+$/, '');
  return null;
}

/** Reads PANCAKE_POS_SHOP_API_KEY / PANCAKE_POS_SHOP_ID / PANCAKE_POS_BASE_URL; never echoes them. */
export function resolvePosLeadConfig(env: Record<string, string | undefined>): { ok: true; config: PosLeadConfig } | { ok: false; code: PosErrorCode } {
  const apiKey = (env.PANCAKE_POS_SHOP_API_KEY ?? '').trim();
  if (!apiKey) return { ok: false, code: 'pos-not-configured' };
  const shopId = (env.PANCAKE_POS_SHOP_ID ?? '').trim() || POS_DEFAULT_SHOP_ID;
  if (!/^\d+$/.test(shopId)) return { ok: false, code: 'pos-config' };
  const baseUrl = resolveBaseUrl(env.PANCAKE_POS_BASE_URL);
  if (!baseUrl) return { ok: false, code: 'pos-config' };
  return { ok: true, config: { apiKey, shopId, baseUrl } };
}

export interface WriteLeadOptions {
  config: PosLeadConfig;
  name: string;
  /** Already normalised `0xxxxxxxxx`. */
  phone: string;
  message: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /**
   * Called once after the lookup, before the first write, with the number of writes about to be
   * made (2 = create customer + note, 1 = note). false → nothing is written, the result is null.
   */
  reserveWrites?: (writes: 1 | 2) => Promise<boolean>;
}

export interface WriteLeadResult {
  customerId: string;
  created: boolean;
}

async function call(
  { config, fetchImpl, timeoutMs }: Pick<WriteLeadOptions, 'config'> & { fetchImpl: typeof fetch; timeoutMs: number },
  method: 'GET' | 'POST',
  path: string,
  query: Record<string, string>,
  body?: unknown,
): Promise<unknown> {
  const params = new URLSearchParams({ ...query, api_key: config.apiKey });
  return withTimeout(timeoutMs, async (signal) => {
    let res: Response;
    try {
      res = await fetchImpl(`${config.baseUrl}/shops/${config.shopId}${path}?${params}`, {
        method,
        headers: body === undefined ? { accept: 'application/json' } : { accept: 'application/json', 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'manual',
        signal,
      });
    } catch (error) {
      throw new PosLeadError(isAbortError(error) ? 'pos-timeout' : 'pos-network');
    }
    if (res.status < 200 || res.status > 299) {
      void res.body?.cancel().catch(() => {});
      throw new PosLeadError(`pos-http-${res.status}`);
    }
    try {
      return await res.json();
    } catch (error) {
      throw new PosLeadError(isAbortError(error) ? 'pos-timeout' : 'pos-bad-response');
    }
  });
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * Finds-or-creates the customer by phone, then adds `message` as a note. Throws PosLeadError.
 * null when `reserveWrites` refused (nothing was written).
 */
export async function writeLeadToPos({ config, name, phone, message, fetchImpl = fetch, timeoutMs = POS_REQUEST_TIMEOUT_MS, reserveWrites }: WriteLeadOptions): Promise<WriteLeadResult | null> {
  const ctx = { config, fetchImpl, timeoutMs };

  const found = record(await call(ctx, 'GET', '/customers', { search: phone, page_size: '20' }));
  if (!found || !Array.isArray(found.data)) throw new PosLeadError('pos-bad-response');
  let customerId: string | null = null;
  for (const item of found.data) {
    const customer = record(item);
    const numbers = customer?.phone_numbers;
    if (!customer || typeof customer.id !== 'string' || !CUSTOMER_ID.test(customer.id) || !Array.isArray(numbers)) continue;
    if (numbers.some((n) => normalizeVnPhone(n) === phone)) {
      customerId = customer.id;
      break;
    }
  }

  if (reserveWrites && !(await reserveWrites(customerId ? 1 : 2))) return null;

  let created = false;
  if (!customerId) {
    const made = record(record(await call(ctx, 'POST', '/customers', {}, { name, phoneNumber: phone }))?.data);
    if (!made || typeof made.id !== 'string' || !CUSTOMER_ID.test(made.id)) throw new PosLeadError('pos-bad-response');
    customerId = made.id;
    created = true;
  }

  // Unverified: `id` vs `customer_id` in this path (see header).
  try {
    const noted = record(await call(ctx, 'POST', `/customers/${encodeURIComponent(customerId)}/create_note`, {}, { message }));
    if (noted?.success !== true) throw new PosLeadError('pos-bad-response');
  } catch (error) {
    throw new PosLeadError(error instanceof PosLeadError ? error.code : 'pos-network', { customerId, created });
  }
  return { customerId, created };
}
