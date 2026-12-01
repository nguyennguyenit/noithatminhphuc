// Public categories (brief: Bàn ghế cafe hub > Ghế cafe, Bàn cafe, Xe quầy cafe, Phụ kiện).
// POS has only one or two categories, so the site taxonomy lives here, not in POS.
// Subgroups are sections on the category page, not URLs.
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
