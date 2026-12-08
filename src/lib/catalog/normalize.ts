// Normalized POS product name: the key that maps variations to public models.
// Drops supplier tokens (BQ/BTD/HL/PAK) and the "Sao chép" copy prefix, fixes spelling
// (caming -> camping, café -> cafe) and folds synonyms (lùn -> thấp, ba mảnh -> 3 mảnh).
// Idempotent: snapshots store normalized names and are normalized again on read.

const SUPPLIER_TOKEN = /(^|[\s\-(])(bq|btd|hl|pak)(?=$|[\s\-)])/g;
// Same tokens, any case, also inside a URL path (/ghe-camping-bq/).
const SUPPLIER_TOKEN_CI = /(^|[\s\-(/])(bq|btd|hl|pak)(?=$|[\s\-)/])/gi;

/**
 * Removes supplier suffixes BQ, BTD, HL and PAK from a displayed name or a URL.
 * Case is kept. "Ghế inox cao - lưới" is left alone: "lưới" is not a supplier token.
 */
export function stripSupplierTokens(value: string): string {
  const stripped = value.normalize('NFC').replace(SUPPLIER_TOKEN_CI, '$1');
  return stripped
    .replace(/[ \t]*-[ \t]*(?=\/|$)/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/-(?=\/)/g, '')
    .replace(/(?<=\/)-+/g, '')
    .replace(/^-+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** A category or product slug with supplier tokens removed, still a single path segment. */
export function supplierFreeSlug(value: string): string {
  return stripSupplierTokens(value).replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-');
}

export function normalizeName(name: string): string {
  return name
    .normalize('NFC')
    .toLowerCase()
    .replace(/sao chép/g, ' ')
    .replace(SUPPLIER_TOKEN, '$1 ')
    .replace(/café/g, 'cafe')
    .replace(/\bcaming\b/g, 'camping')
    .replace(/\(\s*lùn\s*\)/g, ' ')
    .replace(/lùn/g, 'thấp')
    .replace(/ba mảnh/g, '3 mảnh')
    .replace(/[\s-]+/g, ' ')
    .trim();
}
