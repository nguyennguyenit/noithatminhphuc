// The routes the on-demand /lien-he/ page (the Worker) matches a URL against: the fixed routes plus
// the dynamic route patterns with the concrete product and post paths. Only small pinned data is
// bundled (MODEL_MAP, the blog frontmatter through import.meta.glob), never the catalog build code
// (site-paths-build.ts), so the Worker stays small.
import { dynamicSiteRoutes, staticSitePaths, type SiteRoutes } from './site-paths.ts';
import { publishedBlogSlugs } from './blog-route-slugs.ts';

export function workerSiteRoutes(): SiteRoutes {
  return { exact: staticSitePaths(), dynamic: dynamicSiteRoutes(publishedBlogSlugs()) };
}
