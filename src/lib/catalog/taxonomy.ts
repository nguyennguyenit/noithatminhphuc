// Public categories (brief: Bàn ghế cafe hub > Ghế cafe, Bàn cafe, Xe quầy cafe, Phụ kiện), plus
// Bàn ghế ngoài trời, a peer group outside the cafe hub (no model mapped yet: the page may be empty).
// POS has only one or two categories, so the site taxonomy lives here, not in POS.
// Subgroups are sections on the category page, not URLs.
import { supplierFreeSlug } from './normalize.ts';
import type { CategorySlug } from './types.ts';

/** URL slug of the outdoor category (provisional). Renaming it: also public/_redirects and the verify ledger. */
export const OUTDOOR_CATEGORY_SLUG = 'ban-ghe-ngoai-troi';

export interface Subgroup {
  slug: string;
  name: string;
}

export interface Category {
  name: string;
  subgroups: Subgroup[];
  /** Under the cafe hub ("Bàn ghế cafe") or a peer group whose trail goes through "Sản phẩm". */
  inCafeHub: boolean;
}

export const HUB_NAME = 'Bàn ghế cafe';
/** Breadcrumb label of /san-pham/ for a category outside the cafe hub. */
export const PRODUCTS_NAME = 'Sản phẩm';

export const CATEGORY_ORDER: CategorySlug[] = ['ghe-cafe', 'ban-cafe', 'xe-quay-cafe', 'phu-kien', OUTDOOR_CATEGORY_SLUG];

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
    inCafeHub: true,
  },
  'ban-cafe': {
    name: 'Bàn cafe',
    subgroups: [
      { slug: 'tra-chanh', name: 'Bàn trà chanh' },
      { slug: 'nhua', name: 'Bàn nhựa' },
    ],
    inCafeHub: true,
  },
  'xe-quay-cafe': {
    name: 'Xe quầy cafe',
    subgroups: [{ slug: 'xe-quay', name: 'Xe quầy cafe' }],
    inCafeHub: true,
  },
  'phu-kien': {
    name: 'Phụ kiện',
    subgroups: [{ slug: 'luoi-ghe', name: 'Lưới ghế' }],
    inCafeHub: true,
  },
  [OUTDOOR_CATEGORY_SLUG]: {
    name: 'Bàn ghế ngoài trời',
    subgroups: [],
    inCafeHub: false,
  },
};

/** Breadcrumb items (after "Trang chủ") of a category page; a product page appends its model. */
export function categoryTrail(slug: CategorySlug): { label: string; href: string }[] {
  const category = CATEGORIES[slug];
  return [
    { label: category.inCafeHub ? HUB_NAME : PRODUCTS_NAME, href: '/san-pham/' },
    { label: category.name, href: `/san-pham/${supplierFreeSlug(slug)}/` },
  ];
}
