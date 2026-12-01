/** Price in whole VND as shown on the site: 155000 -> "155.000 đ". */
export function formatPrice(price: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(price)} đ`;
}
