// Where the build reads the catalog from (plan phase 03, brief §4):
//   CATALOG_SOURCE=live | snapshot   explicit choice (snapshot in production = escape hatch, warned)
//   DEPLOY_ENV=production            live POS; any POS failure fails the build, never falls back
//   (or VERCEL_ENV=production)       see src/lib/deploy-env.ts
//   anything else (dev, CI, preview) committed snapshot; the key is never used outside production
import { isProductionBuild } from '../deploy-env.ts';
import { CatalogConfigError } from './errors.ts';
import { resolvePosBaseUrl } from './pos-base-url.ts';
import { fetchAllVariations, fetchShopCurrency } from './pos-client.ts';
import { projectVariation } from './projection.ts';
import { parseSnapshot } from './snapshot.ts';
import type { FetchedCatalog } from './types.ts';

export const DEFAULT_SHOP_ID = '407195186';

export type CatalogEnv = Record<string, string | undefined>;
export type CatalogSourceKind = 'live' | 'snapshot';

export function resolveCatalogSource(env: CatalogEnv): { kind: CatalogSourceKind; warning?: string } {
  const explicit = env.CATALOG_SOURCE?.trim();
  if (explicit && explicit !== 'live' && explicit !== 'snapshot') {
    throw new CatalogConfigError('snapshot-invalid', `CATALOG_SOURCE must be "live" or "snapshot", got ${JSON.stringify(explicit)}`);
  }
  const production = isProductionBuild(env);
  const kind: CatalogSourceKind = explicit === 'live' || explicit === 'snapshot' ? explicit : production ? 'live' : 'snapshot';
  if (kind === 'live' && !env.PANCAKE_POS_SHOP_API_KEY?.trim()) {
    throw new CatalogConfigError('missing-api-key', 'PANCAKE_POS_SHOP_API_KEY is required to read the catalog from POS');
  }
  if (kind === 'snapshot' && production) {
    return { kind, warning: 'production build is using the committed snapshot (CATALOG_SOURCE=snapshot), not live POS prices' };
  }
  return { kind };
}

export interface LoadCatalogOptions {
  env: CatalogEnv;
  /** Reads the committed snapshot file; throws (ENOENT) when it does not exist. */
  readFile: () => string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  log?: (line: string) => void;
}

export async function loadCatalog(opts: LoadCatalogOptions): Promise<{ source: CatalogSourceKind; catalog: FetchedCatalog; warning?: string }> {
  const { kind, warning } = resolveCatalogSource(opts.env);
  if (kind === 'snapshot') {
    let text: string;
    try {
      text = opts.readFile();
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') throw new CatalogConfigError('snapshot-missing', 'catalog snapshot file not found');
      throw error;
    }
    return { source: kind, catalog: parseSnapshot(text), warning };
  }

  // Validate the host before the key is put on any request.
  const client = {
    baseUrl: resolvePosBaseUrl(opts.env.PANCAKE_POS_BASE_URL),
    shopId: opts.env.PANCAKE_POS_SHOP_ID?.trim() || DEFAULT_SHOP_ID,
    apiKey: opts.env.PANCAKE_POS_SHOP_API_KEY!.trim(),
    fetchImpl: opts.fetchImpl,
    sleep: opts.sleep,
    timeoutMs: opts.timeoutMs,
    log: opts.log,
  };
  const { currency, divisor } = await fetchShopCurrency({ ...client, override: opts.env.PANCAKE_POS_CURRENCY });
  const listing = await fetchAllVariations(client);
  return {
    source: kind,
    catalog: {
      currency,
      totalEntries: listing.totalEntries,
      variations: listing.variations.map((raw) => projectVariation(raw, { currencyDivisor: divisor })),
    },
  };
}
