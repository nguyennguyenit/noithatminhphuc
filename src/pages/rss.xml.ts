// /rss.xml: the published blog posts as RSS 2.0 (src/lib/blog/rss-feed.ts), prerendered from the
// same posts /blog/ lists, so a draft is never in it. Always built, an empty channel while no post
// is published, so the feed URL never answers 404 between the first and the last post.
import type { APIRoute } from 'astro';
import { getPublishedPosts } from '../lib/blog/load-posts.ts';
import { rssFeed } from '../lib/blog/rss-feed.ts';

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
  const posts = await getPublishedPosts();
  return new Response(rssFeed(posts.map(({ entry }) => entry.data), String(site)), {
    headers: { 'content-type': 'application/rss+xml; charset=utf-8' },
  });
};
