// Read-only Pancake POS Open API client used at build time.
// Acceptance: plans/261130-2307-ban-gon-pancake-pos/reports/fable-acceptance-dot1.md (A1–A3, A5).
// Invariants:
//   - the API key only ever appears inside the request URL built here; errors and log lines
//     carry page/status/reason, never the URL, and never wrap the original fetch error;
//   - redirects are never followed (`redirect: 'manual'`): a 3xx stops at once, so the key is
//     never sent to the `Location` host;
//   - a listing is accepted only when every page is an array, `total_entries` is the same on every
//     page, the row count equals it, no page is empty before the end and validateCatalog (the rule
//     the snapshot reader applies too: ids non-blank and unique) passes; otherwise the whole
//     listing is read again (3 reads in total) before failing.
import { CatalogConfigError, PosFetchError } from './errors.ts';
import { catalogText, validateCatalog } from './validate.ts';

export interface PosClientOptions {
  baseUrl: string;
  shopId: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
  pageSize?: number;
}

export interface VariationListing {
  totalEntries: number;
  variations: Record<string, unknown>[];
}

const DEFAULT_TIMEOUT_MS = 15_000;
/** Waits before retry 1, 2 and 3: one call plus at most three retries per request. */
const BACKOFF_MS = [1_000, 2_000, 4_000];
const MAX_RETRY_AFTER_SECONDS = 30;
const LISTING_READS = 3;
const MAX_PAGES = 50;
/** POS error code for an IP blocked after wrong keys: retrying only extends the block. */
const POS_ERROR_KEY_BLOCKED = 109;

const SUPPORTED_CURRENCY_DIVISOR: Record<string, number> = { VND: 1, VND100: 100 };

function defaultSleep(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
}

/** A failed attempt that may be retried, with the wait the server asked for (if any). */
class RetryableFailure {
  readonly error: PosFetchError;
  readonly waitMs: number | null;
  constructor(error: PosFetchError, waitMs: number | null = null) {
    this.error = error;
    this.waitMs = waitMs;
  }
}

async function requestJson(
  opts: PosClientOptions,
  path: string,
  query: Record<string, string>,
  page: number | null,
): Promise<unknown> {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const sleep = opts.sleep ?? defaultSleep;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const params = new URLSearchParams({ ...query, api_key: opts.apiKey });
  const url = `${opts.baseUrl}${path}?${params.toString()}`;

  let failure: RetryableFailure | null = null;
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt++) {
    if (failure) {
      opts.log?.(`[catalog] POS ${failure.error.reason}${failure.error.status === null ? '' : ` ${failure.error.status}`}${page === null ? '' : ` on page ${page}`}; retry ${attempt}/${BACKOFF_MS.length}`);
      await sleep(failure.waitMs ?? BACKOFF_MS[attempt - 1]);
    }
    const outcome = await attemptOnce(fetchImpl, url, timeoutMs, page);
    if (!(outcome instanceof RetryableFailure)) return outcome;
    failure = outcome;
  }
  throw failure?.error ?? new PosFetchError('network', { page });
}

/** One HTTP attempt: parsed JSON, a retryable failure, or a thrown terminal PosFetchError. */
async function attemptOnce(fetchImpl: typeof fetch, url: string, timeoutMs: number, page: number | null): Promise<unknown> {
  // A ref'd timer, not AbortSignal.timeout(): that timer is unref'd, so a fetch that only settles
  // on abort would leave nothing holding the event loop and the process could exit mid-request.
  // The signal covers the body read too; the timer is cleared once the attempt settles.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('request timed out', 'TimeoutError')), timeoutMs);
  try {
    return await attemptWithSignal(fetchImpl, url, controller.signal, page);
  } finally {
    clearTimeout(timer);
  }
}

async function attemptWithSignal(fetchImpl: typeof fetch, url: string, signal: AbortSignal, page: number | null): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      redirect: 'manual',
      headers: { accept: 'application/json' },
      signal,
    });
  } catch (error) {
    // The original error may quote the URL (and so the key): keep only its kind.
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return new RetryableFailure(new PosFetchError(timedOut ? 'timeout' : 'network', { page }));
  }

  const { status } = response;
  if (response.type === 'opaqueredirect' || (status >= 300 && status < 400)) {
    throw new PosFetchError('redirect', { page, status: status || null });
  }

  let body: unknown;
  let bodyIsJson = true;
  try {
    body = await response.json();
  } catch {
    bodyIsJson = false;
  }
  const bodyRecord = bodyIsJson && body !== null && typeof body === 'object' ? body : null;

  if (status === 429) {
    if (bodyRecord && 'error_code' in bodyRecord && Number(bodyRecord.error_code) === POS_ERROR_KEY_BLOCKED) {
      throw new PosFetchError('key-rejected', { page, status });
    }
    const retryAfter = parseRetryAfterSeconds(response.headers.get('retry-after'));
    if (retryAfter !== null && retryAfter > MAX_RETRY_AFTER_SECONDS) throw new PosFetchError('retry-after-too-long', { page, status });
    return new RetryableFailure(new PosFetchError('http-status', { page, status }), retryAfter === null ? null : retryAfter * 1000);
  }
  if (status >= 500) return new RetryableFailure(new PosFetchError('http-status', { page, status }));
  if (status < 200 || status >= 300) throw new PosFetchError('http-status', { page, status });
  if (!bodyIsJson) return new RetryableFailure(new PosFetchError('bad-response', { page, status, note: 'body is not JSON' }));
  if (bodyRecord && 'success' in bodyRecord && bodyRecord.success === false) throw new PosFetchError('api-error', { page, status });
  return body;
}

function parseRetryAfterSeconds(header: string | null): number | null {
  if (header === null || !/^\d+$/.test(header.trim())) return null;
  return Number(header.trim());
}

interface ListingPage {
  rows: Record<string, unknown>[];
  totalEntries: number;
  totalPages: number;
}

function readListingPage(body: unknown): ListingPage | null {
  if (!body || typeof body !== 'object' || !('data' in body) || !Array.isArray(body.data)) return null;
  const totalEntries = 'total_entries' in body ? body.total_entries : undefined;
  const totalPages = 'total_pages' in body ? body.total_pages : undefined;
  if (!Number.isInteger(totalEntries) || (totalEntries as number) < 0 || !Number.isInteger(totalPages)) return null;
  return { rows: body.data as Record<string, unknown>[], totalEntries: totalEntries as number, totalPages: totalPages as number };
}

/** One full read of the listing; null when it is not internally consistent. */
async function readListingOnce(opts: PosClientOptions): Promise<VariationListing | null> {
  const pageSize = String(opts.pageSize ?? 100);
  const path = `/shops/${encodeURIComponent(opts.shopId)}/products/variations`;
  const fetchPage = async (n: number) => readListingPage(await requestJson(opts, path, { page_size: pageSize, page_number: String(n) }, n));

  const first = await fetchPage(1);
  if (!first) return null;
  if (first.totalEntries === 0) return first.rows.length === 0 ? { totalEntries: 0, variations: [] } : null;
  if (first.totalPages < 1 || first.totalPages > MAX_PAGES) return null;

  const rows = [...first.rows];
  for (let n = 2; n <= first.totalPages; n++) {
    const next = await fetchPage(n);
    if (!next || next.totalEntries !== first.totalEntries || next.rows.length === 0) return null;
    rows.push(...next.rows);
  }
  if (first.rows.length === 0 || rows.length !== first.totalEntries) return null;
  const problem = validateCatalog(rows.map((row) => ({ id: catalogText(row.id) })));
  if (problem) {
    opts.log?.(`[catalog] POS listing: ${problem}`);
    return null;
  }
  return { totalEntries: first.totalEntries, variations: rows };
}

/** Every variation of the shop: up to 3 full reads until the listing is consistent. */
export async function fetchAllVariations(opts: PosClientOptions): Promise<VariationListing> {
  for (let read = 1; read <= LISTING_READS; read++) {
    const listing = await readListingOnce(opts);
    if (listing) return listing;
    opts.log?.(`[catalog] POS listing inconsistent on read ${read}/${LISTING_READS}`);
  }
  throw new PosFetchError('unstable-pagination', { note: `listing still inconsistent after ${LISTING_READS} reads` });
}

export interface ShopCurrency {
  currency: string;
  divisor: number;
}

export function currencyDivisor(currency: string): ShopCurrency {
  const divisor = SUPPORTED_CURRENCY_DIVISOR[currency];
  if (divisor === undefined) {
    throw new CatalogConfigError('currency-unsupported', 'shop currency is not VND or VND100');
  }
  return { currency, divisor };
}

function currencyOf(shop: unknown, shopId: string): string | null {
  if (!shop || typeof shop !== 'object' || !('id' in shop) || String(shop.id) !== shopId) return null;
  return 'currency' in shop && typeof shop.currency === 'string' && shop.currency ? shop.currency : null;
}

/**
 * Shop currency decides the price unit (`VND100` stores prices x100). Read from
 * `GET /shops/{id}` (needs the shop configuration permission), then from `GET /shops`.
 * Never assumed: unknown currency is a configuration error unless `override` is set
 * (`PANCAKE_POS_CURRENCY`, confirmed by a human).
 */
export async function fetchShopCurrency(opts: PosClientOptions & { override?: string }): Promise<ShopCurrency> {
  const override = opts.override?.trim();
  if (override) return currencyDivisor(override);

  try {
    const body = await requestJson(opts, `/shops/${encodeURIComponent(opts.shopId)}`, {}, null);
    const currency = body && typeof body === 'object' && 'shop' in body ? currencyOf(body.shop, opts.shopId) : null;
    if (currency) return currencyDivisor(currency);
  } catch (error) {
    // 401/403 usually means the key lacks the shop configuration permission: fall back to the
    // shop list. Anything else (exhausted retries, blocked key, redirect) is terminal.
    if (!(error instanceof PosFetchError && error.reason === 'http-status' && error.status !== null && error.status < 500)) throw error;
  }

  const list = await requestJson(opts, '/shops', {}, null);
  const shops = list && typeof list === 'object' && 'shops' in list && Array.isArray(list.shops) ? list.shops : [];
  const currency = shops.map((shop: unknown) => currencyOf(shop, opts.shopId)).find(Boolean);
  if (currency) return currencyDivisor(currency);
  throw new CatalogConfigError(
    'currency-unknown',
    'POS did not report the shop currency; set PANCAKE_POS_CURRENCY=VND or VND100 after checking the shop settings',
  );
}
