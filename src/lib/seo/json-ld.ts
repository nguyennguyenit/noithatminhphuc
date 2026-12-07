// Structured data for search engines.
// - Product with a single Offer at the model's "từ" price (no AggregateOffer for variants, no
//   availability: stock is not published, no brand: the shop resells several makers), its category
//   name, and the shop (#organization) as the Offer's seller. No return policy or shipping details:
//   schema.org cannot state the shop's real return conditions and shipping fee.
// - BreadcrumbList with absolute URLs.
// - The shop's entity graph (Organization, WebSite, the workshops' FurnitureStore, AboutPage):
//   json-ld-entity-graph.ts, re-exported here.
// - BlogPosting for a blog post: the same Organization node as author and publisher, dates only when
//   the post has them, no price or store claim.
// - ItemList for a catalog listing (/san-pham/ and a category with models): the models shown,
//   in their order, each a ListItem with its canonical product URL and public title only.
// - Product, BreadcrumbList and ItemList carry no areaServed.
// Product, BreadcrumbList and ItemList mark their catalog values (a model title, a price, a count)
// with catalog() from src/lib/copy-text.ts: jsonLd() writes the values, jsonLdTemplate() the same block with
// [catalog] in their place, for the visible-copy ledger (tests/copy-ledger.txt).
// Serialize with jsonLd() from json-ld-escape.ts.
import type { BlogPosting, WithContext } from 'schema-dts';
import type { BlogPostData } from '../blog/schema.ts';
import { productPath } from '../catalog/public-urls.ts';
import type { PublicModel } from '../catalog/types.ts';
import { catalog, copyText, type Copy, type CopyText } from '../copy-text.ts';
import { formatPrice } from '../utils.ts';
import { BRAND_NAME, organizationId, organizationNode } from './json-ld-entity-graph.ts';
import { canonicalUrl } from './site-url.ts';

export {
  ABOUT_PATH,
  AREA_SERVED,
  BRAND_NAME,
  PHONE_E164,
  WORKSHOPS_PATH,
  aboutPageJsonLd,
  organizationId,
  organizationJsonLd,
  websiteId,
  websiteJsonLd,
  workshopId,
  workshopJsonLd,
} from './json-ld-entity-graph.ts';

/** A schema.org Product (single Offer) whose catalog values are marked; JSON as schema-dts Product. */
export interface ProductLd {
  '@context': 'https://schema.org';
  '@type': 'Product';
  name: CopyText;
  image: string[];
  /** Also the page's meta description. */
  description: CopyText;
  url: string;
  /** The name of the model's category ("Ghế cafe"). */
  category: string;
  offers: { '@type': 'Offer'; price: CopyText; priceCurrency: 'VND'; url: string; itemCondition: string; seller: { '@id': string } };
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
    category: categoryName,
    offers: {
      '@type': 'Offer',
      price: catalog(model.priceFrom),
      priceCurrency: 'VND',
      url,
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@id': organizationId(site) },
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
