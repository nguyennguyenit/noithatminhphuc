// Build-time source of the route list (site-paths.ts): the catalog and the published posts of this
// build. Imported by BaseLayout only for the prerendered pages; the on-demand /lien-he/ page (the
// Worker) gets the fixed routes, so the Worker needs neither the catalog nor the blog.
import { getBuiltCatalog } from '../catalog/build-catalog.ts';
import { getPublishedSlugs } from '../blog/load-posts.ts';
import { dynamicSiteRoutes, knownSitePaths, type SiteRoutes } from './site-paths.ts';
import { publishedBlogSlugs } from './blog-route-slugs.ts';

export async function builtSitePaths(): Promise<string[]> {
  const [{ models }, blogSlugs] = await Promise.all([getBuiltCatalog(), getPublishedSlugs()]);
  return knownSitePaths({ products: models, blogSlugs });
}

/** Every route of the build for the GA4 head: exact routes (fixed pages, categories, policies, products, posts) and the dynamic route patterns. */
export async function builtSiteRoutes(): Promise<SiteRoutes> {
  const exact = await builtSitePaths();
  return { exact, dynamic: dynamicSiteRoutes(publishedBlogSlugs()) };
}

