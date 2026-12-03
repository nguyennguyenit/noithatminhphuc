// Product categories for the header dropdown, footer and category grids: the public categories
// of the catalog taxonomy (CATEGORY_ORDER), in their fixed order (no CMS fetch, no request needed).
import { CATEGORIES, CATEGORY_ORDER } from './catalog/taxonomy.ts';
import type { CategorySlug } from './catalog/types.ts';

export interface NavCategory {
  slug: CategorySlug;
  name: string;
  href: string;
}

export const NAV_CATEGORIES: NavCategory[] = CATEGORY_ORDER.map((slug) => ({
  slug,
  name: CATEGORIES[slug].name,
  href: `/san-pham/${slug}/`,
}));
