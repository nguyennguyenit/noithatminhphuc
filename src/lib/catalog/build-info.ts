// /build-info.json: what the deployed catalog was built from. Published by every build next to
// /catalog-public.json and read back from the live site by
//   - a production build, as the soft-layer baseline (live-baseline.ts),
//   - the freshness cron, to alert when the live catalog stops being rebuilt,
//   - the weekly snapshot workflow and the price-to-live measurement script.
// Shape (exactly these keys, in this order): schemaVersion, builtAt, catalogSource,
// catalogFetchedAt, catalogHash (sha256 hex of the /catalog-public.json bytes), variationCount
// (on-sale variations), models [{slug, priceFrom}] sorted by slug. No env, no git sha, no ids.
// A file that is not exactly this shape is unusable: an empty baseline would silently switch the
// price-jump check off. Acceptance: reports/fable-acceptance-dot3.md D10, D11, D7.
import { createHash } from 'node:crypto';
import { CatalogConfigError } from './errors.ts';
import { MIN_PRICE_VND } from './guard.ts';

export const BUILD_INFO_SCHEMA_VERSION = 1;
export const LIVE_BUILD_INFO_URL = 'https://www.noithatminhphuc.com/build-info.json';
export const BUILD_INFO_MAX_BYTES = 256 * 1024;

export type CatalogSourceName = 'live' | 'snapshot';

export interface BuildInfo {
  schemaVersion: typeof BUILD_INFO_SCHEMA_VERSION;
  builtAt: string;
  catalogSource: CatalogSourceName;
  catalogFetchedAt: string;
  catalogHash: string;
  variationCount: number;
  models: { slug: string; priceFrom: number }[];
}

export interface BuildInfoInput {
  builtAt: Date;
  catalogSource: CatalogSourceName;
  catalogFetchedAt: string;
  /** The exact bytes served at /catalog-public.json. */
  publicCatalogText: string;
  variationCount: number;
  models: { slug: string; priceFrom: number }[];
}

export function createBuildInfo(input: BuildInfoInput): BuildInfo {
  return {
    schemaVersion: BUILD_INFO_SCHEMA_VERSION,
    builtAt: input.builtAt.toISOString(),
    catalogSource: input.catalogSource,
    catalogFetchedAt: input.catalogFetchedAt,
    catalogHash: createHash('sha256').update(input.publicCatalogText, 'utf8').digest('hex'),
    variationCount: input.variationCount,
    models: input.models
      .map(({ slug, priceFrom }) => ({ slug, priceFrom }))
      .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)),
  };
}

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const isIsoUtc = (v: unknown): v is string => typeof v === 'string' && ISO_UTC.test(v) && !Number.isNaN(Date.parse(v));

/** The build-info if `value` has exactly the published shape with usable values, else null. */
export function parseBuildInfo(value: unknown): BuildInfo | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (v.schemaVersion !== BUILD_INFO_SCHEMA_VERSION) return null;
  if (!isIsoUtc(v.builtAt) || !isIsoUtc(v.catalogFetchedAt)) return null;
  if (v.catalogSource !== 'live' && v.catalogSource !== 'snapshot') return null;
  if (typeof v.catalogHash !== 'string' || !/^[0-9a-f]{64}$/.test(v.catalogHash)) return null;
  if (!Array.isArray(v.models) || v.models.length === 0) return null;
  const seen = new Set<string>();
  const models: BuildInfo['models'] = [];
  for (const m of v.models) {
    if (!m || typeof m !== 'object') return null;
    const { slug, priceFrom } = m as Record<string, unknown>;
    if (typeof slug !== 'string' || !slug || seen.has(slug)) return null;
    if (typeof priceFrom !== 'number' || !Number.isInteger(priceFrom) || priceFrom < MIN_PRICE_VND) return null;
    seen.add(slug);
    models.push({ slug, priceFrom });
  }
  if (typeof v.variationCount !== 'number' || !Number.isInteger(v.variationCount) || v.variationCount < 1 || v.variationCount < models.length) return null;
  return {
    schemaVersion: BUILD_INFO_SCHEMA_VERSION,
    builtAt: v.builtAt,
    catalogSource: v.catalogSource,
    catalogFetchedAt: v.catalogFetchedAt,
    catalogHash: v.catalogHash,
    variationCount: v.variationCount,
    models,
  };
}

/** `fetchedAt` of src/data/catalog-snapshot.meta.json; required when the build reads the snapshot. */
export function parseSnapshotMeta(text: string): string {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new CatalogConfigError('snapshot-invalid', 'catalog-snapshot.meta.json is not JSON');
  }
  const fetchedAt = (data as { fetchedAt?: unknown } | null)?.fetchedAt;
  if (!isIsoUtc(fetchedAt)) throw new CatalogConfigError('snapshot-invalid', 'catalog-snapshot.meta.json has no ISO fetchedAt');
  return fetchedAt;
}

const LOOPBACK_HOSTS: Record<string, true> = { '127.0.0.1': true, localhost: true, '[::1]': true };

/** BUILD_INFO_URL (test seam): unset means the live www file; otherwise only that URL or http loopback. */
export function resolveBuildInfoUrl(raw: string | undefined): string {
  const value = (raw ?? '').trim();
  if (!value || value === LIVE_BUILD_INFO_URL) return LIVE_BUILD_INFO_URL;
  const reject = () => new CatalogConfigError('build-info-url', `BUILD_INFO_URL must be ${LIVE_BUILD_INFO_URL} or an http loopback URL`);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw reject();
  }
  if (url.protocol !== 'http:' || !Object.hasOwn(LOOPBACK_HOSTS, url.hostname) || url.username || url.password) throw reject();
  return url.href;
}

export type BuildInfoRead = { ok: true; info: BuildInfo } | { ok: false; reason: string };

export interface FetchBuildInfoOptions {
  url: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxBytes?: number;
}

/** One plain GET (no query, no credentials, no redirects). Never throws: failures are reason codes. */
export async function fetchBuildInfo({ url, fetchImpl = fetch, timeoutMs = 5000, maxBytes = BUILD_INFO_MAX_BYTES }: FetchBuildInfoOptions): Promise<BuildInfoRead> {
  const signal = AbortSignal.timeout(timeoutMs);
  const failed = (error: unknown): BuildInfoRead => ({
    ok: false,
    reason: error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError') ? 'timeout' : 'network',
  });
  let res: Response;
  try {
    res = await fetchImpl(url, { method: 'GET', redirect: 'manual', credentials: 'omit', headers: { accept: 'application/json' }, signal });
  } catch (error) {
    return failed(error);
  }
  if (res.status !== 200) {
    await res.body?.cancel().catch(() => {});
    return { ok: false, reason: `http-${res.status}` };
  }
  if (Number(res.headers.get('content-length')) > maxBytes) {
    await res.body?.cancel().catch(() => {});
    return { ok: false, reason: 'too-large' };
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = res.body?.getReader();
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, reason: 'too-large' };
      }
      chunks.push(value);
    }
  } catch (error) {
    return failed(error);
  }
  let json: unknown;
  try {
    json = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  const info = parseBuildInfo(json);
  return info ? { ok: true, info } : { ok: false, reason: 'invalid-shape' };
}
