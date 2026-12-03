// Normalized POS product name: the key that maps variations to public models.
// Drops supplier tokens (BQ/BTD/HL/PAK) and the "Sao chép" copy prefix, fixes spelling
// (caming -> camping, café -> cafe) and folds synonyms (lùn -> thấp, ba mảnh -> 3 mảnh).
// Idempotent: snapshots store normalized names and are normalized again on read.

const SUPPLIER_TOKEN = /(^|[\s\-(])(bq|btd|hl|pak)(?=$|[\s\-)])/g;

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
