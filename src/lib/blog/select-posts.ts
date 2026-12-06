// Which blog posts are built, from the loaded collection entries (pure: no Astro import, so node
// tests can call it). Rules:
// - every post's `slug` equals its file name (the glob loader uses `slug` as the entry id);
// - `draft: true` posts are skipped: no page, not in /blog/, not in the sitemap, no content gate;
// - a published post passes the content gate (content-gate.ts `checkPublishedPost`: placeholders,
//   fabricated claims, policy or price claims that are not a claim of src/data/shop-policy.json
//   as stated, and values in a service sentence that neither that file nor the catalog's prices
//   write, see policy-claims.ts), run on its rendered HTML and frontmatter text, and for
//   placeholders also on its Markdown file as written (`filePath`, read when it is on disk); the
//   prices are every `priceFrom` of `models` (each model and each of its options);
// - a published post's `relatedProducts` must all be catalog models: an unknown slug (typo, or a
//   model gone from POS) fails the build with the file and the slug, like the catalog guard;
// - newest first by `publishedAt`, posts without a date last, then by slug.
// Any problem throws one error listing every file and offending text, so `astro build` exits
// non-zero.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { PublicModel } from '../catalog/types.ts';
import { checkPublishedPost, formatGateIssues, type SharedMatcher } from './content-gate.ts';
import type { BlogPostData } from './schema.ts';

export interface BlogEntryLike {
  id: string;
  /** Project-relative path of the Markdown file (set by the glob loader). */
  filePath?: string;
  /** The body rendered by Astro's Markdown pipeline (set by the glob loader). */
  rendered?: { html: string };
  data: BlogPostData;
}

export interface PublishedPost<E extends BlogEntryLike> {
  entry: E;
  /** The catalog models of `relatedProducts`, in frontmatter order. */
  related: PublicModel[];
}

/** Newest `publishedAt` first, undated last, then slug. */
export function comparePosts(a: BlogPostData, b: BlogPostData): number {
  const ta = a.publishedAt?.getTime() ?? -Infinity;
  const tb = b.publishedAt?.getTime() ?? -Infinity;
  if (ta !== tb) return tb - ta;
  return a.slug.localeCompare(b.slug);
}

export function selectPublishedPosts<E extends BlogEntryLike>(
  entries: E[],
  { models, matcher }: { models: PublicModel[]; matcher: SharedMatcher },
): PublishedPost<E>[] {
  const bySlug = new Map(models.map((m) => [m.slug, m]));
  const prices = [...new Set(models.flatMap((m) => [m.priceFrom, ...m.options.map((o) => o.priceFrom)]))];
  const problems: string[] = [];
  const posts: PublishedPost<E>[] = [];
  for (const entry of entries) {
    const file = entry.filePath ?? entry.id;
    const fileName = file.split('/').pop()!.replace(/\.md$/, '');
    if (fileName !== entry.data.slug) problems.push(`${file}: slug "${entry.data.slug}" differs from the file name`);
    if (entry.data.draft) continue;
    const { title, seoTitle, description, faq = [] } = entry.data;
    const frontmatter = [title, seoTitle ?? '', description, ...faq.flatMap(({ q, a }) => [q, a])];
    const onDisk = entry.filePath && path.resolve(entry.filePath);
    const source = onDisk && existsSync(onDisk) ? readFileSync(onDisk, 'utf8') : undefined;
    problems.push(...formatGateIssues(checkPublishedPost({ file, html: entry.rendered?.html, frontmatter, source }, matcher, { prices })));
    for (const slug of entry.data.relatedProducts) {
      if (!bySlug.has(slug)) problems.push(`${file}: relatedProducts "${slug}" is not a catalog model`);
    }
    posts.push({ entry, related: entry.data.relatedProducts.flatMap((slug) => bySlug.get(slug) ?? []) });
  }
  if (problems.length > 0) throw new Error(`blog posts invalid (${problems.length}):\n  ${problems.join('\n  ')}`);
  return posts.sort((a, b) => comparePosts(a.entry.data, b.entry.data));
}
