// Build-time source of the route list (site-paths.ts): the catalog and the published posts of this
// build. Imported by BaseLayout only for the prerendered pages; the on-demand /lien-he/ page (the
// Worker) gets the fixed routes, so the Worker needs neither the catalog nor the blog.
import { getBuiltCatalog } from '../catalog/build-catalog.ts';
import { getPublishedSlugs } from '../blog/load-posts.ts';
import { knownSitePaths } from './site-paths.ts';

export async function builtSitePaths(): Promise<string[]> {
  const [{ models }, blogSlugs] = await Promise.all([getBuiltCatalog(), getPublishedSlugs()]);
  return knownSitePaths({ products: models, blogSlugs });
}
