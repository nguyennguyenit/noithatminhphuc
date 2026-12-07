// The catalog the pages are built from: read (live POS in production, the committed snapshot
// otherwise, see source.ts), grouped into models and checked by the guard, once per build
// process. Any failure throws, so `astro build` exits non-zero and the live deployment stays.
// A live read runs the soft layer too (count drop, price jump) against the baseline chosen by
// live-baseline.ts (live /build-info.json in production, the committed snapshot otherwise);
// a snapshot read runs the hard layer only.
// The same guarded catalog yields the two public files: /catalog-public.json (the snapshot
// format, whitelisted) and /build-info.json (what this build was made from).
// The pages get the models without the blocked images (image-blocklist.ts); the guard and the two
// public files see the POS data as read.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createBuildInfo, parseSnapshotMeta, type BuildInfo } from './build-info.ts';
import { groupCatalog, isOnSale } from './group.ts';
import { checkCatalog } from './guard.ts';
import { withoutBlockedImages } from './image-blocklist.ts';
import { resolveSoftBaseline } from './live-baseline.ts';
import { buildSnapshot, parseSnapshot, serializeSnapshot } from './snapshot.ts';
import { loadCatalog } from './source.ts';
import { CATEGORY_ORDER } from './taxonomy.ts';
import type { CategorySlug, PublicModel } from './types.ts';

export const SNAPSHOT_PATH = path.join(process.cwd(), 'src/data/catalog-snapshot.json');
export const SNAPSHOT_META_PATH = path.join(process.cwd(), 'src/data/catalog-snapshot.meta.json');

export interface BuiltCatalog {
  /** The guarded models, blocked images removed: what every page shows. */
  models: PublicModel[];
  byCategory: Record<CategorySlug, PublicModel[]>;
  /** Bytes of /catalog-public.json. */
  publicCatalogText: string;
  buildInfo: BuildInfo;
}

let pending: Promise<BuiltCatalog> | null = null;

/** The guarded catalog for this build (memoized: POS is read once per process). */
export function getBuiltCatalog(): Promise<BuiltCatalog> {
  pending ??= buildCatalog(process.env);
  return pending;
}

export async function buildCatalog(env: Record<string, string | undefined>): Promise<BuiltCatalog> {
  const readSnapshot = () => readFileSync(SNAPSHOT_PATH, 'utf8');
  const { source, catalog, warning } = await loadCatalog({ env, readFile: readSnapshot, log: (line) => console.warn(line) });
  const catalogFetchedAt = source === 'live' ? new Date().toISOString() : parseSnapshotMeta(readFileSync(SNAPSHOT_META_PATH, 'utf8'));
  if (warning) console.warn(`[catalog] warning: ${warning}`);

  const baseline = await resolveSoftBaseline({
    env,
    source,
    snapshotVariations: source === 'live' ? parseSnapshot(readSnapshot()).variations : [],
    log: (line) => console.log(line),
  });
  const grouped = groupCatalog(catalog.variations);
  const result = checkCatalog({ variations: catalog.variations, grouped, baseline });
  if (!result.ok) {
    throw new Error(`catalog guard failed (${result.issues.length}): ${result.issues.map((i) => `${i.code}: ${i.detail}`).join('; ')}`);
  }
  console.log(`[catalog] source=${source} models=${grouped.models.length} soft-layer=${baseline ? 'checked' : 'skipped'}`);

  const publicCatalogText = serializeSnapshot(buildSnapshot(catalog));
  const buildInfo = createBuildInfo({
    builtAt: new Date(),
    catalogSource: source,
    catalogFetchedAt,
    publicCatalogText,
    variationCount: catalog.variations.filter(isOnSale).length,
    models: grouped.models,
  });
  const models = withoutBlockedImages(grouped.models);
  const byCategory = Object.fromEntries(CATEGORY_ORDER.map((c) => [c, models.filter((m) => m.category === c)])) as Record<CategorySlug, PublicModel[]>;
  return { models, byCategory, publicCatalogText, buildInfo };
}
