// Document headings (the <title> before the brand, and the page's <h1>) of the pages that target
// a search query, one intent per URL as docs/seo-keyword-map.md sets it:
//   /                 the shop: a supplier of café furniture at workshop prices;
//   /san-pham/        browse the models and pick one (every model with its price);
//   categories        the models of one kind;
//   /theo-kieu-quan/  advice by shop type;   /blog/  advice articles.
// No two of them are equal, and none says "giá rẻ": that query belongs to an advice post, the
// pages only state what the catalog shows (a price per model, "giá từ X đ").
// The brand is appended once by BaseLayout (` | Nội Thất Minh Phúc`), not here.
import { catalog, copyText, type Copy } from '../copy-text.ts';
import { formatPrice } from '../utils.ts';
import type { CategorySlug } from '../catalog/types.ts';

/** Headings of the pages that are not a category. */
export const PAGE_HEADINGS = {
  home: 'Bàn ghế cafe giá xưởng cho quán',
  hub: 'Mẫu bàn ghế cafe có giá từng mẫu',
  foldingChairs: 'Ghế xếp cafe cho quán, có giá từng mẫu',
  shopTypes: 'Chọn bàn ghế cafe theo kiểu quán',
  blog: 'Blog tư vấn chọn bàn ghế cafe',
} as const;

export interface CategorySeo {
  /** <title> before the brand and <h1> of the category page. */
  heading: string;
  /** Opening words of the meta description, before the count and "giá từ" price. */
  lead: string;
}

/** One entry per category: a new CategorySlug without one is a type error. */
export const CATEGORY_SEO: Record<CategorySlug, CategorySeo> = {
  'ghe-cafe': { heading: 'Mẫu ghế cafe cho quán, có giá từng mẫu', lead: 'Ghế cafe cho quán cafe, trà sữa, quán vỉa hè' },
  'ban-cafe': { heading: 'Mẫu bàn cafe cho quán, có giá từng mẫu', lead: 'Bàn cafe cho quán cafe, trà sữa, quán vỉa hè' },
  'xe-quay-cafe': { heading: 'Mẫu xe quầy cafe, có giá từng mẫu', lead: 'Xe quầy cafe cho quán cafe, trà sữa, quán vỉa hè' },
  'phu-kien': { heading: 'Phụ kiện ghế cafe: lưới ghế, có giá từng mẫu', lead: 'Phụ kiện ghế cafe (lưới ghế)' },
};

/** <title> before the brand and <h1> of a category page. */
export function categoryHeading(slug: CategorySlug): string {
  return CATEGORY_SEO[slug].heading;
}

/** A count and a "giá từ" price, or the empty-catalog sentence when there is no price. */
export function catalogPriceSummary(count: number, priceFrom: number | null): Copy {
  if (priceFrom === null || count === 0) return 'đang cập nhật mẫu';
  return copyText`${catalog(count)} mẫu, giá từ ${catalog(formatPrice(priceFrom))}`;
}
