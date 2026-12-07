// Structured data for search engines (plan phase 05).
// - Product with a single Offer at the model's "từ" price (Q11: no AggregateOffer for variants,
//   no availability: stock is not published, no brand: the shop resells several makers).
// - BreadcrumbList with absolute URLs.
// - Organization (Q6): name, url, logo, telephone and areaServed (the Country Việt Nam: the shop
//   delivers nationwide) only. No address and no opening hours in its JSON-LD: the confirmed hours
//   stay as visible page text only.
// - FurnitureStore, one per workshop (src/config/site.ts `workshops`): name, PostalAddress
//   (street, locality, region, country), telephone, url, hasMap and the same areaServed only, all
//   from the data. No geo, opening hours, postal code, price range, image or rating: the shop has
//   not given them.
// - BlogPosting for a blog post: the same Organization identity (name, url, logo, telephone,
//   areaServed) as author and publisher (no person: nobody has signed a post), dates only when the
//   post has them, its cited `sources` as `citation` (each a CreativeWork with its URL; the
//   price-survey pages are never listed), the body's `wordCount`, no price or store claim.
// - FAQPage for a blog post with a frontmatter `faq`: the same questions and answers, word for
//   word, as the FAQ block the page shows (src/components/common/FaqList.astro). A FAQ written in
//   the body as Markdown gets none.
// - ItemList for a catalog listing (/san-pham/ and a category with models): the models shown,
//   in their order, each a ListItem with its canonical product URL and public title only.
// - Product, BreadcrumbList and ItemList carry no areaServed.
// Product, BreadcrumbList and ItemList mark their catalog values (a model title, a price, a count)
// with catalog() from src/lib/copy-text.ts: jsonLd() writes the values, jsonLdTemplate() the same block with
// [catalog] in their place, for the visible-copy ledger (tests/copy-ledger.txt).
// Serialize with jsonLd() from json-ld-escape.ts.
import type { BlogPosting, Country, FAQPage, FurnitureStore, Organization, WithContext } from 'schema-dts';
import type { Workshop } from '../../config/site.ts';
import type { BlogPostData } from '../blog/schema.ts';
import { productPath } from '../catalog/public-urls.ts';
import type { PublicModel } from '../catalog/types.ts';
import { catalog, copyText, type Copy, type CopyText } from '../copy-text.ts';
import { formatPrice } from '../utils.ts';
import { canonicalUrl } from './site-url.ts';

export const BRAND_NAME = 'Nội Thất Minh Phúc';
export const PHONE_E164 = '+84799169486';

/** Where the shop sells: it delivers nationwide. One schema.org Country, shared by Organization and FurnitureStore. */
export const AREA_SERVED = { '@type': 'Country', name: 'Việt Nam' } as const satisfies Country;

/** A schema.org Product (single Offer) whose catalog values are marked; JSON as schema-dts Product. */
export interface ProductLd {
  '@context': 'https://schema.org';
  '@type': 'Product';
  name: CopyText;
  image: string[];
  /** Also the page's meta description. */
  description: CopyText;
  url: string;
  offers: { '@type': 'Offer'; price: CopyText; priceCurrency: 'VND'; url: string; itemCondition: string };
}

export function productJsonLd(model: PublicModel, { site, categoryName }: { site: string; categoryName: string }): ProductLd {
  const url = canonicalUrl(site, productPath(model));
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: catalog(model.title),
    image: model.images,
    description: copyText`${catalog(model.title)} (${categoryName}) giá từ ${catalog(formatPrice(model.priceFrom))} tại ${BRAND_NAME}. Gọi hoặc nhắn Zalo 0799 169 486 để được báo giá.`,
    url,
    offers: {
      '@type': 'Offer',
      price: catalog(model.priceFrom),
      priceCurrency: 'VND',
      url,
      itemCondition: 'https://schema.org/NewCondition',
    },
  };
}

/** A schema.org BreadcrumbList; a name may be marked catalog copy (a model title). */
export interface BreadcrumbLd {
  '@context': 'https://schema.org';
  '@type': 'BreadcrumbList';
  itemListElement: { '@type': 'ListItem'; position: number; name: Copy; item: string }[];
}

export function breadcrumbJsonLd(site: string, items: { name: Copy; path: string }[]): BreadcrumbLd {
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

/** A schema.org ItemList of catalog models; titles, positions and the count are marked catalog copy. */
export interface ItemListLd {
  '@context': 'https://schema.org';
  '@type': 'ItemList';
  numberOfItems: CopyText;
  itemListElement: { '@type': 'ListItem'; position: CopyText; url: string; name: CopyText }[];
}

/** The models of a listing page as an ItemList, in the order the page shows them. */
export function itemListJsonLd(site: string, models: PublicModel[]): ItemListLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    numberOfItems: catalog(models.length),
    itemListElement: models.map((model, i) => ({
      '@type': 'ListItem',
      position: catalog(i + 1),
      url: canonicalUrl(site, productPath(model)),
      name: catalog(model.title),
    })),
  };
}

/** The shop's identity as a schema.org Organization (no address: not confirmed; no hours), serving Việt Nam. */
function organizationNode(site: string) {
  return {
    '@type': 'Organization',
    name: BRAND_NAME,
    url: canonicalUrl(site, '/'),
    logo: new URL('/images/logo.png', site).href,
    telephone: PHONE_E164,
    areaServed: AREA_SERVED,
  } satisfies Organization;
}

export function organizationJsonLd(site: string): WithContext<Organization> {
  return { '@context': 'https://schema.org', ...organizationNode(site) };
}

type BlogPostLd = Pick<BlogPostData, 'title' | 'description' | 'slug' | 'publishedAt' | 'updatedAt' | 'image'> &
  Partial<Pick<BlogPostData, 'sources'>>;

/** `wordCount`: words of the rendered body (src/lib/blog/word-count.ts), set by the post page. */
export function blogPostingJsonLd(post: BlogPostLd, site: string, { wordCount }: { wordCount?: number } = {}): WithContext<BlogPosting> {
  const url = canonicalUrl(site, `/blog/${post.slug}/`);
  const sources = post.sources ?? [];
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
    ...(sources.length > 0 ? { citation: sources.map((source) => ({ '@type': 'CreativeWork' as const, url: source })) } : {}),
    ...(wordCount !== undefined ? { wordCount } : {}),
  };
}

/** The frontmatter FAQ of a blog post as a FAQPage, each answer exactly as the page shows it. */
export function faqPageJsonLd(faq: readonly { q: string; a: string }[]): WithContext<FAQPage> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
}

/** Where the workshops are listed with their addresses and map links. */
export const WORKSHOPS_PATH = '/lien-he/';

/** One workshop as a schema.org FurnitureStore, every value taken from the workshop data. */
export function workshopJsonLd(site: string, workshop: Workshop): WithContext<FurnitureStore> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FurnitureStore',
    name: `${BRAND_NAME} - ${workshop.name}`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: workshop.streetAddress,
      addressLocality: workshop.addressLocality,
      addressRegion: workshop.addressRegion,
      addressCountry: 'VN',
    },
    telephone: PHONE_E164,
    url: canonicalUrl(site, WORKSHOPS_PATH),
    hasMap: workshop.mapUrl,
    areaServed: AREA_SERVED,
  };
}
