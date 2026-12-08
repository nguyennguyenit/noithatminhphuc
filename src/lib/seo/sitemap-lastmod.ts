// `lastmod` of a sitemap URL: the date the page itself says its content last changed, read from the
// built HTML in astro.config.mjs. Only an article states one (src/layouts/BaseDocument.astro writes
// article:modified_time from a blog post's `updatedAt` and article:published_time from its
// `publishedAt`); every other page has no dated content change, so it gets no lastmod rather than
// the build date, which would claim a change on every rebuild.

const metaContent = (html: string, property: string): string | undefined =>
  new RegExp(`<meta property="${property}" content="([^"]+)"`).exec(html)?.[1];

/** ISO date of the page's last content change: modified, else published; undefined when it states neither (or an invalid date). */
export function contentLastmod(html: string): string | undefined {
  const raw = metaContent(html, 'article:modified_time') ?? metaContent(html, 'article:published_time');
  if (raw === undefined) return undefined;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}
