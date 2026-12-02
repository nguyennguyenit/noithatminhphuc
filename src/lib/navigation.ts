// Product categories for the header dropdown, footer and home category grid:
// real Sanity categories first, then planned ones not yet created in the CMS.
import { sanityClient } from '@lib/sanity';
import { ALL_CATEGORIES } from '@lib/queries';

export interface NavCategory {
  slug: string;
  name: string;
  icon?: string;
}

// Categories in the café menu (src/config/site.ts) that may not exist in Sanity yet; their
// pages render an empty, noindex state until the CMS creates the same slug. Labels stay
// fixed even after the CMS creates the category.
// TODO(cần anh cung cấp): tạo các danh mục này trên Sanity (slug giữ nguyên).
export const PLANNED_CATEGORIES: NavCategory[] = [
  { slug: 'ghe-cafe', name: 'Ghế cafe' },
  { slug: 'ban-cafe', name: 'Bàn cafe' },
  { slug: 'xe-quay-cafe', name: 'Xe quầy cafe' },
  { slug: 'phu-kien', name: 'Phụ kiện' },
];

const NAV_FETCH_TIMEOUT_MS = 2500;

// One fetch per request, shared by Header and Footer. Keyed by the request object so
// nothing outlives the request (no stale menu on a warm serverless instance).
const perRequest = new WeakMap<Request, Promise<NavCategory[]>>();

export function getNavCategories(request: Request): Promise<NavCategory[]> {
  let categories = perRequest.get(request);
  if (!categories) {
    categories = loadNavCategories();
    perRequest.set(request, categories);
  }
  return categories;
}

async function loadNavCategories(): Promise<NavCategory[]> {
  // The menu must never break or stall a page (the contact page included): on error or
  // timeout fall back to the planned categories only.
  const cms = await sanityClient
    .fetch<{ name: string; slug?: { current?: string } }[]>(ALL_CATEGORIES, {}, {
      signal: AbortSignal.timeout(NAV_FETCH_TIMEOUT_MS),
    })
    .catch((error: unknown) => {
      console.warn('[navigation] Sanity categories unavailable, using planned categories:', error);
      return [];
    });

  const fromCms: NavCategory[] = cms.flatMap((c) => {
    const slug = c.slug?.current;
    if (!slug) return [];
    const planned = PLANNED_CATEGORIES.find((p) => p.slug === slug);
    return [{ slug, name: planned?.name ?? c.name }];
  });
  const notInCms = PLANNED_CATEGORIES.filter((p) => !fromCms.some((c) => c.slug === p.slug));
  return [...fromCms, ...notInCms];
}
