// Price line for the ghế xếp landing only. Other pages keep formatPriceFrom ("Từ X đ")
// and catalogPriceSummary ("giá từ X đ"). The amount is the catalog price, grouped the
// same way as formatPrice, with the word "đồng" and without "từ".
import { catalog, copyText, type Copy } from '../copy-text.ts';

/** Grouped catalog amount, with no currency word. */
export function formatCatalogAmount(price: number): string {
  return new Intl.NumberFormat('vi-VN').format(price);
}

/** Catalog amount plus the word đồng. The amount stays a catalog mark. The card shows only this. */
export function foldingChairPriceLabel(price: number): Copy {
  return copyText`${catalog(formatCatalogAmount(price))} đồng`;
}

/**
 * Intro and meta. priceFrom is the lowest on-sale variation, not every option,
 * so the sentence names that scope and says the price changes with the option.
 */
export function foldingChairPriceSummary(count: number, priceFrom: number | null): Copy {
  if (priceFrom === null || count === 0) return 'đang cập nhật mẫu';
  return copyText`${catalog(count)} mẫu, giá thấp nhất ${foldingChairPriceLabel(priceFrom)}. Giá thay đổi theo mẫu lựa chọn`;
}
