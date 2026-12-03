// Structured data for search engines (plan phase 05).
// - Product with a single Offer at the model's "từ" price (Q11: no AggregateOffer for variants,
//   no availability: stock is not published, no brand: the shop resells several makers).
// - BreadcrumbList with absolute URLs.
// - Organization (Q6): no address until confirmed. Confirmed consultation and warehouse
//   hours are published as openingHoursSpecification (days of the week were not confirmed).
// Serialize with jsonLd() from json-ld-escape.ts.
import type { BreadcrumbList, Organization, Product, WithContext } from 'schema-dts';
import { openingHoursForSchema } from '../../config/site.ts';
import { productPath } from '../catalog/public-urls.ts';
import type { PublicModel } from '../catalog/types.ts';
import { formatPrice } from '../utils.ts';
import { canonicalUrl } from './site-url.ts';

export const BRAND_NAME = 'Nội Thất Minh Phúc';
export const PHONE_E164 = '+84799169486';

type ProductLd = WithContext<Product> & { offers: Record<string, unknown> };

export function productJsonLd(model: PublicModel, { site, categoryName }: { site: string; categoryName: string }): ProductLd {
  const url = canonicalUrl(site, productPath(model));
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: model.title,
    image: model.images,
    description: `${model.title} (${categoryName}) giá từ ${formatPrice(model.priceFrom)} tại ${BRAND_NAME}. Gọi hoặc nhắn Zalo 0799 169 486 để được báo giá.`,
    url,
    offers: {
      '@type': 'Offer',
      price: model.priceFrom,
      priceCurrency: 'VND',
      url,
      itemCondition: 'https://schema.org/NewCondition',
    },
  };
}

export function breadcrumbJsonLd(site: string, items: { name: string; path: string }[]): WithContext<BreadcrumbList> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: canonicalUrl(site, item.path),
    })),
  };
}

export function organizationJsonLd(site: string): WithContext<Organization> {
  const hours = openingHoursForSchema();
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: BRAND_NAME,
    url: canonicalUrl(site, '/'),
    logo: new URL('/images/logo.png', site).href,
    telephone: PHONE_E164,
    ...(hours.length
      ? {
          openingHoursSpecification: hours.map((h) => ({
            '@type': 'OpeningHoursSpecification' as const,
            name: h.name,
            opens: h.opens,
            closes: h.closes,
          })),
        }
      : {}),
  };
}
