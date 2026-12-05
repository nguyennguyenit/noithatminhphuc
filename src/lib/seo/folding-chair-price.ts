// Price line for the ghế xếp landing only. Other pages keep formatPriceFrom ("Từ X đ")
// and catalogPriceSummary ("giá từ X đ"). The amount is the catalog price, grouped the
// same way as formatPrice, with the word "đồng" and without "từ".
import { catalog, copyText, type Copy } from '../copy-text.ts';

/** Grouped catalog amount, with no currency word. */
export function formatCatalogAmount(price: number): string {
  return new Intl.NumberFormat('vi-VN').format(price);
}

/** Catalog amount plus the word đồng. The amount stays a catalog mark. */
export function foldingChairPriceLabel(price: number): Copy {
  return copyText`${catalog(formatCatalogAmount(price))} đồng`;
}
