// Document headings for the home page, the catalog hub and each category.
// The brand is appended once by BaseLayout (` | Nội Thất Minh Phúc`), not here.
// A price in a description stays "giá từ X đ" (the site's "từ X đồng"), taken from the catalog.
import { stripSupplierTokens } from '../catalog/normalize.ts';
import { catalog, copyText, type Copy } from '../copy-text.ts';
import { formatPrice } from '../utils.ts';

export const KEYWORD_TAIL = 'giá rẻ, đẹp cho quán';

/** "Ghế cafe" -> "Ghế cafe giá rẻ, đẹp cho quán". Supplier suffixes are not part of the heading. */
export function keywordHeading(name: string): string {
  const clean = stripSupplierTokens(name).replace(/\s+/g, ' ').trim();
  return `${clean} ${KEYWORD_TAIL}`;
}

/** A count and a "giá từ" price, or the empty-catalog sentence when there is no price. */
export function catalogPriceSummary(count: number, priceFrom: number | null): Copy {
  if (priceFrom === null || count === 0) return 'đang cập nhật mẫu';
  return copyText`${catalog(count)} mẫu, giá từ ${catalog(formatPrice(priceFrom))}`;
}
