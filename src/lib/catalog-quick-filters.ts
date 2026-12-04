// "Lọc nhanh" chips on the catalog pages. A chip is one catalog subgroup (category + subgroup
// slug from src/lib/catalog/taxonomy.ts), and a model matches a chip only when its own
// category and subgroup are that chip's: never by words in its title, so "Ghế inox" cannot
// pick up "Bàn inox". Shared by CatalogView (build time and its client script) and the tests.
import { CATEGORIES, CATEGORY_ORDER } from './catalog/taxonomy.ts';
import type { CategorySlug, PublicModel } from './catalog/types.ts';

export interface QuickFilter {
  /** `<category>/<subgroup>`, the value a chip and a product item carry. */
  key: string;
  label: string;
  count: number;
}

type Classified = Pick<PublicModel, 'category' | 'subgroup'>;

/** The filter key of a model: its category and subgroup slugs. */
export function quickFilterKey(model: Classified): string {
  return `${model.category}/${model.subgroup}`;
}

/** One chip per subgroup that has at least one of `models`, in taxonomy order. */
export function quickFilters(models: Classified[]): QuickFilter[] {
  const counts = new Map<string, number>();
  for (const model of models) counts.set(quickFilterKey(model), (counts.get(quickFilterKey(model)) ?? 0) + 1);
  return CATEGORY_ORDER.flatMap((category: CategorySlug) =>
    CATEGORIES[category].subgroups.flatMap((subgroup) => {
      const key = `${category}/${subgroup.slug}`;
      const count = counts.get(key) ?? 0;
      return count > 0 ? [{ key, label: subgroup.name, count }] : [];
    }),
  );
}

/** True when no chip is active, or the model's own subgroup is one of the active chips. */
export function matchesQuickFilters(modelKey: string, activeKeys: readonly string[]): boolean {
  return activeKeys.length === 0 || activeKeys.includes(modelKey);
}
