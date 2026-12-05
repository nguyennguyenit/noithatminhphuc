// Product categories for the header, footer, catalog sidebar and category grids: the public
// categories of the catalog taxonomy (CATEGORY_ORDER), no CMS fetch, no request needed.
// The café menu below only orders them: a category it does not name still shows, after the
// named ones, in catalog order, and keeps its own page.
import { supplierFreeSlug } from './catalog/normalize.ts';
import { CATEGORIES, CATEGORY_ORDER, HUB_NAME } from './catalog/taxonomy.ts';
import type { CategorySlug } from './catalog/types.ts';

export interface NavCategory {
  slug: CategorySlug;
  name: string;
  href: string;
}

export const NAV_CATEGORIES: NavCategory[] = CATEGORY_ORDER.map((slug) => ({
  slug,
  name: CATEGORIES[slug].name,
  href: `/san-pham/${supplierFreeSlug(slug)}/`,
}));

/** Display priority of the café menu (design order). Ordering only, never a filter. */
export const CAFE_MENU_PRIORITY: readonly string[] = ['ghe-cafe', 'ban-cafe', 'ban-ghe-ngoai-troi', 'xe-quay-cafe', 'phu-kien'];

/**
 * Categories in menu order: those named in `priority` first (in that order), then every other
 * category in its original order. Nothing is dropped.
 */
export function orderByMenuPriority<T extends { slug: string }>(categories: readonly T[], priority: readonly string[] = CAFE_MENU_PRIORITY): T[] {
  const rank = (slug: string) => {
    const i = priority.indexOf(slug);
    return i === -1 ? priority.length : i;
  };
  return categories
    .map((category, index) => ({ category, index }))
    .sort((a, b) => rank(a.category.slug) - rank(b.category.slug) || a.index - b.index)
    .map(({ category }) => category);
}

/** The catalog categories in café menu order. */
export const MENU_CATEGORIES: NavCategory[] = orderByMenuPriority(NAV_CATEGORIES);

export interface MenuLink {
  label: string;
  href: string;
}

/** Header, footer and catalog sidebar: the hub "Bàn ghế cafe" then every category. */
export const MENU_LINKS: MenuLink[] = [
  { label: HUB_NAME, href: '/san-pham/' },
  ...MENU_CATEGORIES.map((category) => ({ label: category.name, href: category.href })),
];
