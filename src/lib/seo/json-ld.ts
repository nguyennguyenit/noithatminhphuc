// Structured data for search engines (plan phase 05).
// - Product with a single Offer at the model's "từ" price (Q11: no AggregateOffer for variants,
//   no availability: stock is not published, no brand: the shop resells several makers).
// - BreadcrumbList with absolute URLs.
// - Organization (Q6): no address until confirmed. Confirmed consultation and warehouse
//   hours are published as openingHoursSpecification (days of the week were not confirmed).
// - BlogPosting for a blog post: the shop's Organization identity (name, url, logo, telephone)
//   as author and publisher, dates only when the post has them, no price or store claim
//   (no opening hours either: they belong to the home page Organization).
// Serialize with jsonLd() from json-ld-escape.ts.
import type { BlogPosting, BreadcrumbList, Organization, Product, WithContext } from 'schema-dts';
import { openingHoursForSchema } from '../../config/site.ts';
import type { BlogPostData } from '../blog/schema.ts';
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

/** The shop's identity as a schema.org Organization (no address: not confirmed; no hours). */
function organizationNode(site: string) {
  return {
    '@type': 'Organization',
    name: BRAND_NAME,
    url: canonicalUrl(site, '/'),
    logo: new URL('/images/logo.png', site).href,
    telephone: PHONE_E164,
  } satisfies Organization;
}

export function organizationJsonLd(site: string): WithContext<Organization> {
  const hours = openingHoursForSchema();
  return {
    '@context': 'https://schema.org',
    ...organizationNode(site),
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

type BlogPostLd = Pick<BlogPostData, 'title' | 'description' | 'slug' | 'publishedAt' | 'updatedAt' | 'image'>;

export function blogPostingJsonLd(post: BlogPostLd, site: string): WithContext<BlogPosting> {
  const url = canonicalUrl(site, `/blog/${post.slug}/`);
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    inLanguage: 'vi',
    author: organizationNode(site),
    publisher: organizationNode(site),
    ...(post.image ? { image: new URL(post.image, site).href } : {}),
    ...(post.publishedAt ? { datePublished: post.publishedAt.toISOString() } : {}),
    ...(post.updatedAt ? { dateModified: post.updatedAt.toISOString() } : {}),
  };
}
