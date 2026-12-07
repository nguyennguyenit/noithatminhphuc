// /rss.xml: RSS 2.0 feed of the published blog posts (pure: node tests call it). The caller passes
// the posts getPublishedPosts() returns, so a draft is never in it; they are listed in that order
// (newest first). Each item: title, canonical link (also the permalink guid), description, and
// pubDate only when the post has a `publishedAt`. With no published post the feed is still valid
// RSS: the channel alone, no item. The feed is advertised (<link rel="alternate">) only on the
// blog pages, which exist with a post (src/pages/blog/).
import { canonicalUrl } from '../seo/site-url.ts';
import { BRAND_NAME } from '../seo/json-ld.ts';
import type { BlogPostData } from './schema.ts';

export const BLOG_PATH = '/blog/';
export const RSS_PATH = '/rss.xml';
/** The blog's one-line description: /blog/'s meta description and the feed's channel description. */
export const BLOG_DESCRIPTION = `Bài viết của ${BRAND_NAME} về bàn ghế cafe.`;

export type RssPost = Pick<BlogPostData, 'title' | 'description' | 'slug' | 'publishedAt'>;

/** Characters XML 1.0 does not allow at all, even escaped. */
const XML_INVALID = /[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu;
const XML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

/** Text as XML character data or attribute value. */
export function escapeXml(text: string): string {
  return text.replace(XML_INVALID, '').replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);
}

export function rssFeed(posts: readonly RssPost[], site: string): string {
  const items = posts.map((post) => {
    const link = escapeXml(canonicalUrl(site, `${BLOG_PATH}${post.slug}/`));
    return [
      '    <item>',
      `      <title>${escapeXml(post.title)}</title>`,
      `      <link>${link}</link>`,
      `      <guid isPermaLink="true">${link}</guid>`,
      `      <description>${escapeXml(post.description)}</description>`,
      ...(post.publishedAt ? [`      <pubDate>${post.publishedAt.toUTCString()}</pubDate>`] : []),
      '    </item>',
    ].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(`Blog | ${BRAND_NAME}`)}</title>`,
    `    <link>${escapeXml(canonicalUrl(site, BLOG_PATH))}</link>`,
    `    <atom:link href="${escapeXml(new URL(RSS_PATH, site).href)}" rel="self" type="application/rss+xml"/>`,
    `    <description>${escapeXml(BLOG_DESCRIPTION)}</description>`,
    '    <language>vi</language>',
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
