// The routes of the site, as the GA4 head script may report them (ga4-tag.ts): the one list the
// script checks a visitor's URL path against. A path that is not on it is never sent to Google, so a
// phone number or an email typed into a link cannot ride in the path (a rule that tries to spot
// personal data always leaves a gap; a list of known routes leaves none).
//
// Every route is written /x/ (leading and trailing slash). Built from the sources the pages use:
// the fixed pages (listed here, checked against src/pages by tests/ga4-conversion-events.test.mjs),
// the categories (CATEGORY_ORDER), the policy topics, and, for the pages that depend on data, the
// catalog models and the published blog posts.
import { productPath } from '../catalog/public-urls.ts';
import { CATEGORY_ORDER } from '../catalog/taxonomy.ts';
import { policyTopics } from '../shop-policy/shop-policy.ts';
import type { PublicModel } from '../catalog/types.ts';
import { MODEL_MAP } from '../catalog/model-map.ts';

/** The pages that have a file in src/pages with no [param] in its name, as /x/. */
const FIXED_PAGES = ['/', '/blog/', '/bo-suu-tap/', '/cong-trinh/', '/lien-he/', '/san-pham/', '/san-pham/ghe-xep/', '/theo-kieu-quan/'] as const;

export interface SiteRouteData {
  /** Every catalog model (its page is /san-pham/<category>/<slug>/). */
  products: ReadonlyArray<Pick<PublicModel, 'category' | 'slug'>>;
  /** The slug of every published blog post (its page is /blog/<slug>/). */
  blogSlugs: readonly string[];
}

/** The routes that need no data: fixed pages, categories and policy pages. */
export function staticSitePaths(): string[] {
  return [
    ...FIXED_PAGES,
    ...CATEGORY_ORDER.map((category) => `/san-pham/${category}/`),
    ...policyTopics.map((topic) => `/chinh-sach-${topic}/`),
  ];
}

/** Every route of the site: the static ones plus the catalog's product pages and the published posts. */
export function knownSitePaths({ products, blogSlugs }: SiteRouteData): string[] {
  const paths = [...staticSitePaths(), ...products.map(productPath), ...blogSlugs.map((slug) => `/blog/${slug}/`)];
  return [...new Set(paths)];
}

/**
 * Dynamic routes of src/pages, as a pattern (the file name with its [param] segments) and the
 * concrete paths that exist. A referrer of this site that is one of those paths is reported as the
 * pattern, so a product or a post is a route and not "/(khac)", and the slug itself (which could be
 * anything) is not sent. A path that fits the pattern but is not in `paths` is not a page: "/(khac)".
 * Products: MODEL_MAP is the pinned list of product pages (the build guard fails when a mapped model
 * has nothing on sale, so every entry has a page). Blog: the published posts.
 */
export interface DynamicRoute {
  pattern: string;
  paths: string[];
}

export function dynamicSiteRoutes(blogSlugs: readonly string[]): DynamicRoute[] {
  return [
    { pattern: '/san-pham/[category]/[slug]/', paths: MODEL_MAP.map(productPath) },
    { pattern: '/blog/[slug]/', paths: blogSlugs.map((slug) => `/blog/${slug}/`) },
  ];
}

/** What the GA4 head script matches a path against: exact routes and dynamic routes. */
export interface SiteRoutes {
  exact: readonly string[];
  dynamic: readonly DynamicRoute[];
}


