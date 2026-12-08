// Build guard: any issue fails the build so the previous deployment stays live.
// Hard layer (always): empty catalog, bad status flags, missing required fields (price must be
// whole VND > 0), an image outside the POS image host (the only image host the CSP allows),
// unmapped names, a mapped model with nothing on sale (its page would 404), a
// "từ" price below 10.000 đ. Soft layer (needs a baseline): on-sale count * 100 < baseline * 80,
// |price - baseline| * 100 > baseline * 30 for a model present in both.
// Thresholds: Fable pre-plan §3 (plan Q4); boundaries: reports/fable-acceptance-dot1.md A8, A10;
// image host: reports/fable-acceptance-dot2.md B11.
import { groupCatalog, isOnSale } from './group.ts';
import { MODEL_MAP, type ModelDefinition } from './model-map.ts';
import { normalizeName } from './normalize.ts';
import type { CatalogVariation, GroupedCatalog } from './types.ts';

export const MIN_VARIATION_PERCENT = 80;
export const MAX_PRICE_CHANGE_PERCENT = 30;
export const MIN_PRICE_VND = 10_000;
export const POS_IMAGE_PREFIX = 'https://content.pancake.vn/';

/** Characters that end a candidate in an HTML `srcset` (comma, ASCII whitespace) or are controls. */
const SRCSET_BREAKING = /[\u0000-\u0020\u007f,]/;
/** Path characters kept as they are in a URL path and harmless in `srcset` (RFC 3986 unreserved + sub-delims without , ( ) ' & ; plus `%`). */
const SAFE_PATH_SEGMENT = /^[A-Za-z0-9._~%!$*+=:@-]+$/;
/** Origin of POS photos: the only image host the CSP allows. */
const POS_IMAGE_ORIGIN = new URL(POS_IMAGE_PREFIX).origin;

/**
 * True only for one plain POS photo URL, checked on the parsed URL rather than a string prefix:
 * no srcset-breaking or control character, parses unchanged (so no `..`, tab, newline or trailing
 * space that the parser would rewrite), `https:` on exactly the POS image host with no port or
 * credentials, no `?`/`#`, and at least two non-empty path segments of safe characters.
 * A URL that fails is never put in `srcset`, and the build guard reports it.
 */
export function isPosImageUrl(url: string): boolean {
  if (SRCSET_BREAKING.test(url) || /[?#]/.test(url)) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.href !== url) return false;
  if (parsed.origin !== POS_IMAGE_ORIGIN || parsed.username !== '' || parsed.password !== '') return false;
  const segments = parsed.pathname.split('/').slice(1);
  return segments.length >= 2 && segments.every((segment) => SAFE_PATH_SEGMENT.test(segment));
}

export type GuardCode =
  | 'empty'
  | 'missing-field'
  | 'bad-field'
  | 'unmapped'
  | 'model-missing'
  | 'variation-drop'
  | 'price-jump'
  | 'price-too-low';

export interface GuardIssue {
  code: GuardCode;
  detail: string;
}

export interface CatalogBaseline {
  variationCount: number;
  priceFrom: Record<string, number>;
}

export interface GuardInput {
  variations: CatalogVariation[];
  grouped: GroupedCatalog;
  baseline: CatalogBaseline | null;
  models?: ModelDefinition[];
}

export function baselineFromVariations(variations: CatalogVariation[], models: ModelDefinition[] = MODEL_MAP): CatalogBaseline {
  return {
    variationCount: variations.filter(isOnSale).length,
    priceFrom: Object.fromEntries(groupCatalog(variations, models).models.map((m) => [m.slug, m.priceFrom])),
  };
}

export function checkCatalog({ variations, grouped, baseline, models = MODEL_MAP }: GuardInput): { ok: boolean; issues: GuardIssue[] } {
  const issues: GuardIssue[] = [];
  const onSale = variations.filter(isOnSale);

  if (onSale.length === 0) issues.push({ code: 'empty', detail: 'POS returned no variation on sale' });

  for (const v of variations) {
    if (v.badFields.length) issues.push({ code: 'bad-field', detail: `${v.id || '(no id)'} ${normalizeName(v.name)}: unexpected value in ${v.badFields.join(', ')}` });
  }

  for (const v of onSale) {
    const missing = [
      !v.id && 'id',
      !v.name.trim() && 'name',
      // Whole VND after the currency divisor (A10).
      (v.retailPrice === null || !Number.isInteger(v.retailPrice) || v.retailPrice <= 0) && 'retail_price',
      v.images.length === 0 && 'images',
    ].filter(Boolean);
    if (missing.length) issues.push({ code: 'missing-field', detail: `${v.id || '(no id)'} ${normalizeName(v.name)}: ${missing.join(', ')}` });
    const foreign = v.images.filter((url) => !isPosImageUrl(url));
    if (foreign.length) issues.push({ code: 'bad-field', detail: `${v.id || '(no id)'} ${normalizeName(v.name)}: ${foreign.length} image(s) outside ${POS_IMAGE_PREFIX}` });
  }

  for (const v of grouped.unmapped) {
    issues.push({ code: 'unmapped', detail: `"${normalizeName(v.name)}" (${v.id}) matches no model; add an alias in model-map.ts` });
  }

  const present = new Set(grouped.models.map((m) => m.slug));
  for (const m of models) {
    if (!present.has(m.slug)) issues.push({ code: 'model-missing', detail: `${m.slug} has no priced variation on sale; remove it from the map with a redirect, or fix POS` });
  }

  for (const m of grouped.models) {
    if (m.priceFrom < MIN_PRICE_VND) issues.push({ code: 'price-too-low', detail: `${m.slug} from ${m.priceFrom} đ` });
  }

  if (baseline) {
    if (onSale.length * 100 < baseline.variationCount * MIN_VARIATION_PERCENT) {
      issues.push({ code: 'variation-drop', detail: `${onSale.length} on sale vs baseline ${baseline.variationCount}` });
    }
    for (const m of grouped.models) {
      const before = baseline.priceFrom[m.slug];
      // Integer VND, compared without division: |now - before| * 100 > 30 * before.
      if (before > 0 && Math.abs(m.priceFrom - before) * 100 > MAX_PRICE_CHANGE_PERCENT * before) {
        issues.push({ code: 'price-jump', detail: `${m.slug} from ${before} đ to ${m.priceFrom} đ` });
      }
    }
  }

  return { ok: issues.length === 0, issues };
}
