/**
 * Format price in Vietnamese Dong
 */
export function formatPrice(price: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(price);
}

/** Text shown instead of a price when the product has none yet. */
export const PRICE_PLACEHOLDER = 'Liên hệ báo giá';

/**
 * Price label "Từ 120.000 đ" from the product's price, or the placeholder when the
 * product has no usable price yet.
 */
export function formatPriceFrom(price: number | null | undefined): string {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return PRICE_PLACEHOLDER;
  return `Từ ${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(price)} đ`;
}

/**
 * Format date in Vietnamese locale
 */
export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat('vi-VN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(date));
}

/**
 * Slugify Vietnamese text
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

/**
 * Truncate text with ellipsis
 */
export function truncate(text: string, length: number): string {
  if (text.length <= length) return text;
  return text.slice(0, length).trim() + '...';
}

/**
 * Generate class names conditionally
 */
export function cn(...classes: (string | boolean | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * Calculate discount percentage
 */
export function getDiscountPercentage(price: number, originalPrice: number): number {
  if (!originalPrice || originalPrice <= 0 || price < 0 || originalPrice <= price) return 0;
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}

/**
 * Product detail URL `/san-pham/<category>/<slug>`, or null when the CMS item lacks
 * a slug or a category slug (callers skip it instead of crashing the page).
 */
export function productDetailHref(product: {
  slug?: { current?: string | null } | null;
  categorySlug?: string | null;
}): string | null {
  const slug = product.slug?.current;
  return slug && product.categorySlug ? `/san-pham/${product.categorySlug}/${slug}` : null;
}
