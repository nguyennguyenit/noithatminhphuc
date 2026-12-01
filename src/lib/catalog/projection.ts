// Whitelist projection of a raw POS variation. Only the fields below leave this function:
// import/wholesale prices, stock, warehouses and supplier data in the POS response never do.
import type { CatalogField, CatalogVariation } from './types.ts';

export const CATALOG_VARIATION_KEYS = [
  'id',
  'productId',
  'name',
  'retailPrice',
  'fields',
  'images',
  'isHidden',
  'isLocked',
  'isRemoved',
  'badFields',
] as const satisfies readonly (keyof CatalogVariation)[];

const text = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value));

/**
 * Status flags (Fable acceptance A8): true or 1 = off sale; false, 0, null or absent = on sale.
 * Anything else is not guessed: the flag reads as on sale and its name is reported in
 * `badFields`, which fails the build guard.
 */
function readFlag(raw: Record<string, unknown>, key: string, bad: string[]): boolean {
  const value = raw[key];
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value === null || value === undefined) return false;
  bad.push(key);
  return false;
}

export function projectVariation(raw: Record<string, unknown>, { currencyDivisor }: { currencyDivisor: number }): CatalogVariation {
  const product = (raw.product ?? {}) as Record<string, unknown>;
  const price = raw.retail_price;
  const fields: CatalogField[] = Array.isArray(raw.fields)
    ? raw.fields.flatMap((field) => {
        const f = field as Record<string, unknown> | null;
        return f && typeof f.name === 'string' && f.value != null ? [{ name: f.name, value: text(f.value) }] : [];
      })
    : [];
  const badFields: string[] = [];
  return {
    id: text(raw.id),
    productId: raw.product_id == null ? null : text(raw.product_id),
    name: text(product.name),
    retailPrice: typeof price === 'number' && Number.isFinite(price) ? price / currencyDivisor : null,
    fields,
    images: Array.isArray(raw.images) ? raw.images.filter((url): url is string => typeof url === 'string' && url.length > 0) : [],
    isHidden: readFlag(raw, 'is_hidden', badFields),
    isLocked: readFlag(raw, 'is_locked', badFields),
    isRemoved: readFlag(raw, 'is_removed', badFields),
    badFields,
  };
}
