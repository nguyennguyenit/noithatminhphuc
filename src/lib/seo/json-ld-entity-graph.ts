// The shop's entity graph for search engines: one node per entity with a stable `@id` on the site's
// origin, so every page that names the shop points at the same thing.
//   <site>/#organization  Organization: name, url, logo, email, description, telephone, contactPoint,
//                         sameAs (the official Facebook page only) and areaServed (the Country Việt
//                         Nam: the shop delivers nationwide). No address and no opening hours: the
//                         confirmed hours stay visible page text only.
//   <site>/#website       WebSite: name, url, publisher. No SearchAction: the site has no search page.
//   <site>/#workshop-<id> FurnitureStore, one per workshop (src/config/site.ts `workshops`): name,
//                         PostalAddress, telephone, url, hasMap, areaServed and parentOrganization,
//                         all from the data. A FurnitureStore, not a plain place: customers may come
//                         to the workshop to see the goods (calling first); it is not a showroom. No
//                         geo, opening hours, postal code, price range, image or rating: the shop has
//                         not given them.
//   AboutPage (/gioi-thieu/): about the Organization, part of the WebSite.
// Every value comes from src/config/site.ts or the site's origin; nothing here is invented.
// Serialize with jsonLd() from json-ld-escape.ts.
import type { AboutPage, ContactPoint, Country, FurnitureStore, Organization, WebSite, WithContext } from 'schema-dts';
import { contact, officialFacebookUrl, siteSummary, type Workshop } from '../../config/site.ts';
import { canonicalUrl } from './site-url.ts';

export const BRAND_NAME = 'Nội Thất Minh Phúc';
export const PHONE_E164 = '+84799169486';

/** Where the shop sells: it delivers nationwide. One schema.org Country, shared by every node that has an areaServed. */
export const AREA_SERVED = { '@type': 'Country', name: 'Việt Nam' } as const satisfies Country;

/** Where the workshops are listed with their addresses and map links. */
export const WORKSHOPS_PATH = '/lien-he/';

/** The about page (src/pages/gioi-thieu.astro). */
export const ABOUT_PATH = '/gioi-thieu/';

/** A stable node id on the site's origin: "https://www.noithatminhphuc.com/#organization". */
const entityId = (site: string, fragment: string): string => `${canonicalUrl(site, '/')}#${fragment}`;

export const organizationId = (site: string): string => entityId(site, 'organization');
export const websiteId = (site: string): string => entityId(site, 'website');
export const workshopId = (site: string, workshop: Pick<Workshop, 'id'>): string => entityId(site, `workshop-${workshop.id}`);

/** A reference to a node of the graph by its `@id`. */
const ref = (id: string): { '@id': string } => ({ '@id': id });

/** How customers reach the shop: the hotline (calls and Zalo), in Vietnamese, nationwide. */
const CONTACT_POINT = {
  '@type': 'ContactPoint',
  telephone: PHONE_E164,
  contactType: 'customer service',
  areaServed: AREA_SERVED,
  availableLanguage: 'vi',
} as const satisfies ContactPoint;

/** The shop's identity as a schema.org Organization (no address: not confirmed; no hours), serving Việt Nam. */
export function organizationNode(site: string) {
  return {
    '@type': 'Organization',
    '@id': organizationId(site),
    name: BRAND_NAME,
    url: canonicalUrl(site, '/'),
    logo: new URL('/images/logo.png', site).href,
    email: contact.email,
    description: siteSummary,
    telephone: PHONE_E164,
    contactPoint: CONTACT_POINT,
    sameAs: [officialFacebookUrl],
    areaServed: AREA_SERVED,
  } satisfies Organization;
}

export function organizationJsonLd(site: string): WithContext<Organization> {
  return { '@context': 'https://schema.org', ...organizationNode(site) };
}

/** The site itself, published by the shop. */
export function websiteJsonLd(site: string): WithContext<WebSite> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': websiteId(site),
    name: BRAND_NAME,
    url: canonicalUrl(site, '/'),
    publisher: ref(organizationId(site)),
  };
}

/** One workshop as a schema.org FurnitureStore of the shop, every value taken from the workshop data. */
export function workshopJsonLd(site: string, workshop: Workshop): WithContext<FurnitureStore> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FurnitureStore',
    '@id': workshopId(site, workshop),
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
    parentOrganization: ref(organizationId(site)),
  };
}

/** The about page: its title and meta description, about the shop, part of the site. */
export function aboutPageJsonLd(site: string, { name, description }: { name: string; description: string }): WithContext<AboutPage> {
  return {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name,
    description,
    url: canonicalUrl(site, ABOUT_PATH),
    isPartOf: ref(websiteId(site)),
    about: ref(organizationId(site)),
  };
}
