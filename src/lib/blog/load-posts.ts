// Published blog posts for the pages (/blog/ and /blog/[slug]/): the `blog` collection, filtered
// and checked by select-posts.ts against the build's guarded catalog. Not memoized, so the dev
// server picks up edited posts.
import { getCollection, type CollectionEntry } from 'astro:content';
import { getBuiltCatalog } from '../catalog/build-catalog.ts';
import { selectPublishedPosts, type PublishedPost } from './select-posts.ts';

export type BlogEntry = CollectionEntry<'blog'>;

export async function getPublishedPosts(): Promise<PublishedPost<BlogEntry>[]> {
  const [entries, { models }] = await Promise.all([getCollection('blog'), getBuiltCatalog()]);
  return selectPublishedPosts(entries, { models });
}
