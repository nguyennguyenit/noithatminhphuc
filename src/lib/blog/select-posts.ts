// Which blog posts are built, from the loaded collection entries (pure: no Astro import, so node
// tests can call it). Rules:
// - every post's `slug` equals its file name (the glob loader uses `slug` as the entry id);
// - `draft: true` posts are skipped: no page, not in /blog/, not in the sitemap, no content gate;
// - a published post's `relatedProducts` must all be catalog models: an unknown slug (typo, or a
//   model gone from POS) fails the build with the file and the slug, like the catalog guard;
// - newest first by `publishedAt`, posts without a date last, then by slug.
// Any problem throws one error listing every file, so `astro build` exits non-zero.
import type { PublicModel } from '../catalog/types.ts';
import type { BlogPostData } from './schema.ts';

export interface BlogEntryLike {
  id: string;
  /** Project-relative path of the Markdown file (set by the glob loader). */
  filePath?: string;
  /** Raw Markdown body. */
  body?: string;
  data: BlogPostData;
}

export interface PublishedPost<E extends BlogEntryLike> {
  entry: E;
  /** The catalog models of `relatedProducts`, in frontmatter order. */
  related: PublicModel[];
}

const fileOf = (entry: BlogEntryLike) => entry.filePath ?? entry.id;
const baseName = (file: string) => file.split('/').pop()!.replace(/\.md$/, '');

/** Newest `publishedAt` first, undated last, then slug. */
export function comparePosts(a: BlogPostData, b: BlogPostData): number {
  const ta = a.publishedAt?.getTime() ?? -Infinity;
  const tb = b.publishedAt?.getTime() ?? -Infinity;
  if (ta !== tb) return tb - ta;
  return a.slug.localeCompare(b.slug);
}

export function selectPublishedPosts<E extends BlogEntryLike>(entries: E[], { models }: { models: PublicModel[] }): PublishedPost<E>[] {
  const bySlug = new Map(models.map((m) => [m.slug, m]));
  const problems: string[] = [];
  const posts: PublishedPost<E>[] = [];
  for (const entry of entries) {
    const file = fileOf(entry);
    if (baseName(file) !== entry.data.slug) problems.push(`${file}: slug "${entry.data.slug}" differs from the file name`);
    if (entry.data.draft) continue;
    for (const slug of entry.data.relatedProducts) {
      if (!bySlug.has(slug)) problems.push(`${file}: relatedProducts "${slug}" is not a catalog model`);
    }
    posts.push({ entry, related: entry.data.relatedProducts.flatMap((slug) => bySlug.get(slug) ?? []) });
  }
  if (problems.length > 0) throw new Error(`blog posts invalid (${problems.length}):\n  ${problems.join('\n  ')}`);
  return posts.sort((a, b) => comparePosts(a.entry.data, b.entry.data));
}
