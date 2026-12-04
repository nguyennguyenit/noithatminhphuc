/** Price in whole VND as shown on the site: 155000 -> "155.000 đ". */
export function formatPrice(price: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(price)} đ`;
}

/** Text shown instead of a price when a model has no usable price. */
export const PRICE_PLACEHOLDER = 'Liên hệ báo giá';

/**
 * Price label "Từ 155.000 đ" from a model's lowest price, or the placeholder when there is no
 * usable price.
 */
export function formatPriceFrom(price: number | null | undefined): string {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return PRICE_PLACEHOLDER;
  return `Từ ${formatPrice(price)}`;
}
