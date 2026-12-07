// Public categories (brief: Bàn ghế cafe hub > Ghế cafe, Bàn cafe, Xe quầy cafe, Phụ kiện).
// POS has only one or two categories, so the site taxonomy lives here, not in POS.
// Subgroups are sections on the category page, not URLs.
// The shop's outdoor furniture is its folding tables and chairs (usable outdoors), listed with the
// other models: the old "Bàn ghế ngoài trời" category (never mapped to a model) is not a page; its
// URLs 301 to /san-pham/ (public/_redirects, vercel.json). A POS product
// no model alias knows is `unmapped` and fails the build guard, so it never creates a category.
import { supplierFreeSlug } from './normalize.ts';
import type { CategorySlug } from './types.ts';

export interface Subgroup {
  slug: string;
  name: string;
}

export interface Category {
  name: string;
  subgroups: Subgroup[];
}

export const HUB_NAME = 'Bàn ghế cafe';

export const CATEGORY_ORDER: CategorySlug[] = ['ghe-cafe', 'ban-cafe', 'xe-quay-cafe', 'phu-kien'];

export const CATEGORIES: Record<CategorySlug, Category> = {
  'ghe-cafe': {
    name: 'Ghế cafe',
    subgroups: [
      { slug: 'nhua-duc', name: 'Ghế nhựa đúc' },
      { slug: 'inox', name: 'Ghế inox' },
      { slug: 'lo-xo', name: 'Ghế lò xo' },
      { slug: 'ban-luoi-ban-nem', name: 'Ghế bắn lưới, bắn nệm' },
      { slug: 'camping', name: 'Ghế camping' },
      { slug: 'sat-vai-bo', name: 'Ghế sắt vải bố' },
      { slug: 'bar', name: 'Ghế bar' },
    ],
  },
  'ban-cafe': {
    name: 'Bàn cafe',
    subgroups: [
      { slug: 'tra-chanh', name: 'Bàn trà chanh' },
      { slug: 'nhua', name: 'Bàn nhựa' },
    ],
  },
  'xe-quay-cafe': {
    name: 'Xe quầy cafe',
    subgroups: [{ slug: 'xe-quay', name: 'Xe quầy cafe' }],
  },
  'phu-kien': {
    name: 'Phụ kiện',
    subgroups: [{ slug: 'luoi-ghe', name: 'Lưới ghế' }],
  },
};

/** Breadcrumb items (after "Trang chủ") of a category page; a product page appends its model. */
export function categoryTrail(slug: CategorySlug): { label: string; href: string }[] {
  return [
    { label: HUB_NAME, href: '/san-pham/' },
    { label: CATEGORIES[slug].name, href: `/san-pham/${supplierFreeSlug(slug)}/` },
  ];
}
