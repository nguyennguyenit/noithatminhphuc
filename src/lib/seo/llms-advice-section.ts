// The advice part of /llms.txt (src/pages/llms.txt.ts), pure so node tests can call it:
// - "Tư vấn": the shop-type guide (/theo-kieu-quan/), and the blog index once a post is published
//   (before that /blog/ is an empty noindex page, so it is not offered to a model either);
// - "Bài viết": every published post, in the order /blog/ lists them, as title and description.
// The caller passes the posts getPublishedPosts() returns, so a draft is never listed.
import { secondaryLinks } from '../../config/site.ts';
import { BLOG_PATH } from '../blog/rss-feed.ts';
import type { BlogPostData } from '../blog/schema.ts';

export type LlmsPost = Pick<BlogPostData, 'title' | 'description' | 'slug'>;

const SHOP_TYPES_PATH = '/theo-kieu-quan/';

/** One line of Markdown: a title or description written over several YAML lines stays one item. */
const oneLine = (text: string) => text.replace(/\s+/gu, ' ').trim();

const linkLabel = (href: string): string => {
  const link = secondaryLinks.find((l) => l.href === href);
  if (!link) throw new Error(`llms.txt: no secondary link for ${href} in src/config/site.ts`);
  return link.label;
};

/** Lines of the "Tư vấn" and "Bài viết" sections; `url` makes a site path absolute. */
export function llmsAdviceSection(posts: readonly LlmsPost[], url: (path: string) => string): string[] {
  return [
    '## Tư vấn',
    '',
    `- [${linkLabel(SHOP_TYPES_PATH)}](${url(SHOP_TYPES_PATH)})`,
    ...(posts.length > 0 ? [`- [${linkLabel(BLOG_PATH)}](${url(BLOG_PATH)}): tất cả bài viết`] : []),
    '',
    ...(posts.length > 0
      ? ['## Bài viết', '', ...posts.map((p) => `- [${oneLine(p.title)}](${url(`${BLOG_PATH}${p.slug}/`)}): ${oneLine(p.description)}`), '']
      : []),
  ];
}
