// The catalog the pages are built from: read (live POS in production, the committed snapshot
// otherwise, see source.ts), grouped into models and checked by the guard, once per build
// process. Any failure throws, so `astro build` exits non-zero and the live deployment stays.
// A live read is compared against the committed snapshot (soft layer: count drop, price jump);
// a snapshot read runs the hard layer only.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { groupCatalog } from './group.ts';
import { baselineFromVariations, checkCatalog } from './guard.ts';
import { parseSnapshot } from './snapshot.ts';
import { loadCatalog } from './source.ts';
import { CATEGORY_ORDER } from './taxonomy.ts';
import type { CategorySlug, PublicModel } from './types.ts';

export const SNAPSHOT_PATH = path.join(process.cwd(), 'src/data/catalog-snapshot.json');

export interface BuiltCatalog {
  models: PublicModel[];
  byCategory: Record<CategorySlug, PublicModel[]>;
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
  if (warning) console.warn(`[catalog] warning: ${warning}`);

  const baseline = source === 'live' ? baselineFromVariations(parseSnapshot(readSnapshot()).variations) : null;
  const grouped = groupCatalog(catalog.variations);
  const result = checkCatalog({ variations: catalog.variations, grouped, baseline });
  if (!result.ok) {
    throw new Error(`catalog guard failed (${result.issues.length}): ${result.issues.map((i) => `${i.code}: ${i.detail}`).join('; ')}`);
  }
  console.log(`[catalog] source=${source} models=${grouped.models.length} soft-layer=${baseline ? 'checked against src/data/catalog-snapshot.json' : 'skipped'}`);

  const byCategory = Object.fromEntries(CATEGORY_ORDER.map((c) => [c, grouped.models.filter((m) => m.category === c)])) as Record<CategorySlug, PublicModel[]>;
  return { models: grouped.models, byCategory };
}

