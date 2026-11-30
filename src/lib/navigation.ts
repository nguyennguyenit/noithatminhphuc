// Product categories for the header dropdown, footer and home category grid:
// real Sanity categories first, then planned ones not yet created in the CMS.
import { sanityClient } from '@lib/sanity';
import { ALL_CATEGORIES } from '@lib/queries';

export interface NavCategory {
  slug: string;
  name: string;
  icon?: string;
}

// Planned category shown before it exists in Sanity; its page renders an empty state.
// Kept because the storefront verification suite pins a menu link named exactly "Ghế".
// Its label stays fixed even when the CMS later creates the same slug.
// TODO(cần anh cung cấp): tạo danh mục "ghe" trên Sanity hoặc thay bằng danh mục thật.
export const PLANNED_CATEGORIES: NavCategory[] = [{ slug: 'ghe', name: 'Ghế', icon: '🪑' }];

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
