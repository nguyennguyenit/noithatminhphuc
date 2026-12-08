// The one set of input rules for both catalog readers: the live POS listing (pos-client.ts +
// projection.ts) and the committed snapshot (snapshot.ts). Each reader used to keep its own copy
// (String(id) vs typeof id, images filtered on one side only, fields trusted on one side), so the
// same variation list could pass one path and fail or crash the other.
//   - id: the text of the raw value (null/absent -> ''); a catalog with a blank or repeated id is
//     rejected;
//   - images: only strings with a non-blank URL count; anything else is dropped;
//   - fields: only entries with a string name and a non-null value, the value as text.
import type { CatalogField } from './types.ts';

/** Text of a raw POS value: strings as is, null/absent as '', anything else through String(). */
export const catalogText = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value));

export function catalogImages(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((url): url is string => typeof url === 'string' && url.trim() !== '') : [];
}

export function catalogFields(value: unknown): CatalogField[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((field) => {
    const f = field as Record<string, unknown> | null;
    return f && typeof f === 'object' && typeof f.name === 'string' && f.value != null ? [{ name: f.name, value: catalogText(f.value) }] : [];
  });
}

/** First reason the catalog cannot be used (blank or repeated id), or null when it is valid. */
export function validateCatalog(variations: readonly { id: string }[]): string | null {
  const seen = new Set<string>();
  for (const [i, { id }] of variations.entries()) {
    if (id.trim() === '') return `blank id at variation #${i}`;
    if (seen.has(id)) return `duplicate id ${JSON.stringify(id)} at variation #${i}`;
    seen.add(id);
  }
  return null;
}
