// Published blog posts for the pages (/blog/ and /blog/[slug]/): the `blog` collection, filtered
// and checked by select-posts.ts (content gate included, on each entry's `rendered.html`: the body
// as the glob loader rendered it with the site's Markdown config, and for placeholders on the post
// file at `entry.filePath`) against the build's guarded catalog. Not memoized, so the dev server
// picks up edited posts.
import { getCollection, type CollectionEntry } from 'astro:content';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getBuiltCatalog } from '../catalog/build-catalog.ts';
import type { SharedMatcher } from './content-gate.ts';
import { selectPublishedPosts, type PublishedPost } from './select-posts.ts';

export type BlogEntry = CollectionEntry<'blog'>;

/**
 * The shared claim matcher the page tests use (content-gate.ts). Imported from the project root
 * at run time, not bundled: from PR #4 on it reads its allowlist file relative to its own
 * location (`import.meta.url`), which a bundled copy would not have.
 */
const MATCHER_FILE = 'tests/helpers/fabricated-content.mjs';

export async function getPublishedPosts(): Promise<PublishedPost<BlogEntry>[]> {
  const [entries, { models }, matcher] = await Promise.all([
    getCollection('blog'),
    getBuiltCatalog(),
    import(/* @vite-ignore */ pathToFileURL(path.join(process.cwd(), MATCHER_FILE)).href) as Promise<SharedMatcher>,
  ]);
  // Astro 5's glob loader returns early when the folder has no Markdown file, without removing
  // the entries cached in node_modules/.astro/data-store.json: the last post deleted would still
  // be built. A post exists only while its file does.
  const onDisk = entries.filter((entry) => entry.filePath && existsSync(path.join(process.cwd(), entry.filePath)));
  return selectPublishedPosts(onDisk, { models, matcher });
}

let publishedSlugs: Promise<string[]> | null = null;

/**
 * The slug of every published post, for the route list the GA4 head reports (analytics/site-paths.ts).
 * Every page asks for it, so a build reads the posts once; the dev server (not memoized, like
 * getPublishedPosts) reads them each time.
 */
export function getPublishedSlugs(): Promise<string[]> {
  const read = async () => (await getPublishedPosts()).map(({ entry }) => entry.data.slug);
  if (!import.meta.env.PROD) return read();
  publishedSlugs ??= read();
  return publishedSlugs;
}
