// Groups on-sale POS variations into public models (one page each).
// Acceptance: reports/fable-acceptance-dot1.md A8 (on sale), A9 (options, order, images).
// - "On sale" = not removed, hidden or locked. Off-sale variations are ignored entirely.
// - Price "từ X đ" = lowest retail price of the model's on-sale variations (brief §2).
// - Option of a variation = alias label + its `fields` values (leading "Size " dropped), joined
//   by " / "; neither -> "Tiêu chuẩn". Options merge case- and whitespace-insensitively; a model with a single option shows
//   none. Order: price, then alias order, then label. Images: options in that order, variations
//   by id, deduplicated. The result does not depend on the order POS returns rows in.
// - A variation whose normalized name matches no alias is returned in `unmapped`, so the
//   build guard can fail instead of dropping it.
import { DEFAULT_OPTION_LABEL, MODEL_MAP, type ModelDefinition } from './model-map.ts';
import { normalizeName, stripSupplierTokens, supplierFreeSlug } from './normalize.ts';
import type { CatalogVariation, GroupedCatalog, PublicModel } from './types.ts';

export const isOnSale = (v: CatalogVariation): boolean => !v.isRemoved && !v.isHidden && !v.isLocked;

interface OptionDraft {
  label: string;
  order: number;
  variations: CatalogVariation[];
}

interface ModelDraft {
  definition: ModelDefinition;
  variationIds: string[];
  options: Map<string, OptionDraft>;
}

const byId = (a: CatalogVariation, b: CatalogVariation) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const optionKey = (label: string) => label.toLowerCase().replace(/\s+/g, ' ').trim();

export function groupCatalog(variations: CatalogVariation[], models: ModelDefinition[] = MODEL_MAP): GroupedCatalog {
  const aliasIndex = new Map<string, { draft: ModelDraft; label: string | null; order: number }>();
  const drafts = models.map((definition): ModelDraft => ({ definition, variationIds: [], options: new Map() }));
  for (const draft of drafts) {
    Object.entries(draft.definition.aliases).forEach(([alias, label], order) => aliasIndex.set(alias, { draft, label, order }));
  }

  const unmapped: CatalogVariation[] = [];
  for (const variation of [...variations].sort(byId)) {
    if (!isOnSale(variation)) continue;
    const hit = aliasIndex.get(normalizeName(variation.name));
    if (!hit) {
      unmapped.push(variation);
      continue;
    }
    hit.draft.variationIds.push(variation.id);
    // Unpriced variations stay counted (the guard reports them) but never set a price.
    if (variation.retailPrice === null || variation.retailPrice <= 0) continue;

    // POS spells the size field inconsistently ("Size 40x60", "size 50x90"): show the size only.
    const parts = [hit.label, ...variation.fields.map((f) => f.value.trim().replace(/^size\s+/i, ''))].filter((p): p is string => Boolean(p));
    const label = stripSupplierTokens(parts.length ? parts.join(' / ') : DEFAULT_OPTION_LABEL);
    const key = optionKey(label);
    const option = hit.draft.options.get(key);
    if (option) option.variations.push(variation);
    else hit.draft.options.set(key, { label, order: hit.order, variations: [variation] });
  }

  const grouped: PublicModel[] = drafts.flatMap(({ definition, variationIds, options }) => {
    if (options.size === 0) return [];
    const priced = [...options.values()].map((o) => ({
      ...o,
      priceFrom: Math.min(...o.variations.map((v) => v.retailPrice as number)),
      images: [...new Set(o.variations.flatMap((v) => v.images))],
    }));
    priced.sort((a, b) => a.priceFrom - b.priceFrom || a.order - b.order || a.label.localeCompare(b.label, 'vi'));
    return [{
      slug: supplierFreeSlug(definition.slug),
      title: stripSupplierTokens(definition.title),
      category: supplierFreeSlug(definition.category) as PublicModel['category'],
      subgroup: definition.subgroup,
      priceFrom: priced[0].priceFrom,
      options: priced.length > 1 ? priced.map(({ label, priceFrom, images }) => ({ label, priceFrom, images })) : [],
      images: [...new Set(priced.flatMap((o) => o.images))],
      variationIds,
    }];
  });

  return { models: grouped, unmapped };
}
