// Public catalog snapshot: committed as the dev/CI/preview source and the baseline the guard
// compares against; production later publishes the same format at /catalog-public.json.
// Because it is public it holds only on-sale variations, normalized names (no supplier codes,
// no display_id) and public fields. Serialization is byte-stable: sorted by id, fixed key order,
// no timestamp (the fetch time lives in a separate .meta.json).
import { CatalogConfigError } from './errors.ts';
import { isOnSale } from './group.ts';
import { normalizeName } from './normalize.ts';
import type { CatalogField, CatalogVariation, FetchedCatalog } from './types.ts';
import { catalogFields, catalogImages, validateCatalog } from './validate.ts';

export const SNAPSHOT_SCHEMA_VERSION = 1;

export interface SnapshotVariation {
  id: string;
  name: string;
  retailPrice: number | null;
  fields: CatalogField[];
  images: string[];
}

export interface CatalogSnapshot {
  schemaVersion: typeof SNAPSHOT_SCHEMA_VERSION;
  currency: string;
  totalEntries: number;
  variations: SnapshotVariation[];
}

export function buildSnapshot(catalog: FetchedCatalog): CatalogSnapshot {
  const variations = catalog.variations
    .filter(isOnSale)
    .map((v) => ({
      id: v.id,
      name: normalizeName(v.name),
      retailPrice: v.retailPrice,
      fields: v.fields.map(({ name, value }) => ({ name, value })),
      images: [...v.images],
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { schemaVersion: SNAPSHOT_SCHEMA_VERSION, currency: catalog.currency, totalEntries: catalog.totalEntries, variations };
}

export function serializeSnapshot(snapshot: CatalogSnapshot): string {
  return `${JSON.stringify(snapshot, null, 2)}\n`;
}

export function parseSnapshot(text: string): FetchedCatalog {
  const invalid = (why: string) => new CatalogConfigError('snapshot-invalid', why);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw invalid('not JSON');
  }
  const snap = data as Partial<CatalogSnapshot> | null;
  if (!snap || snap.schemaVersion !== SNAPSHOT_SCHEMA_VERSION) throw invalid('unknown schemaVersion');
  if (typeof snap.currency !== 'string' || !Number.isInteger(snap.totalEntries) || !Array.isArray(snap.variations)) {
    throw invalid('missing currency, totalEntries or variations');
  }
  // validate.ts holds the rules the live reader applies too: ids non-blank and unique, images only
  // non-blank string URLs, fields only named ones with a value, so the same list gets the same verdict.
  const variations: CatalogVariation[] = snap.variations.map((v, i) => {
    const ok = v && typeof v.id === 'string' && typeof v.name === 'string'
      && (v.retailPrice === null || typeof v.retailPrice === 'number')
      && Array.isArray(v.fields) && Array.isArray(v.images);
    if (!ok) throw invalid(`variation #${i} is malformed`);
    return { id: v.id, productId: null, name: v.name, retailPrice: v.retailPrice, fields: catalogFields(v.fields), images: catalogImages(v.images), isHidden: false, isLocked: false, isRemoved: false, badFields: [] };
  });
  const problem = validateCatalog(variations);
  if (problem) throw invalid(problem);
  return { currency: snap.currency, totalEntries: snap.totalEntries as number, variations };
}
