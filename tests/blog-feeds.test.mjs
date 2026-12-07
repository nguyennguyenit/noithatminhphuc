// What the blog gives outside its own pages, from the posts the build selects
// (src/lib/blog/select-posts.ts): the RSS feed (src/lib/blog/rss-feed.ts), the advice part of
// /llms.txt (src/lib/seo/llms-advice-section.ts); and what a post page adds: its cited sources
// (src/lib/blog/post-sources.ts) and the word count of its body (src/lib/blog/word-count.ts).
// The fixtures are one published post and one draft (tests/fixtures/blog/); a draft must reach
// neither the feed nor llms.txt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fab from './helpers/fabricated-content.mjs';
import { readFixture } from './helpers/blog-fixtures.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import { blogPostSchema } from '../src/lib/blog/schema.ts';
import { selectPublishedPosts } from '../src/lib/blog/select-posts.ts';
import { BLOG_DESCRIPTION, escapeXml, rssFeed } from '../src/lib/blog/rss-feed.ts';
import { postSourceLinks, sourceLabel } from '../src/lib/blog/post-sources.ts';
import { wordCount } from '../src/lib/blog/word-count.ts';
import { llmsAdviceSection } from '../src/lib/seo/llms-advice-section.ts';
import { canonicalUrl } from '../src/lib/seo/site-url.ts';

const SITE = 'https://www.noithatminhphuc.com';
const url = (path) => canonicalUrl(SITE, path);
const models = ['ghe-camping', 'ban-tra-chanh'].map((slug) => ({ slug, title: slug, category: 'ghe-cafe', priceFrom: 1, options: [], images: [], variationIds: [] }));

/** The fixtures as the build selects them: the draft is loaded, the published post kept. */
async function selectedFixtures() {
  const entries = await Promise.all(['bai-nhap-kiem-thu', 'bai-mau-kiem-thu'].map(async (slug) => {
    const { frontmatter, body } = readFixture(`${slug}.md`);
    return { id: slug, filePath: `src/content/blog/${slug}.md`, rendered: { html: await renderMarkdown(body) }, data: blogPostSchema.parse(frontmatter) };
  }));
  assert.deepEqual(entries.map((e) => e.data.draft), [true, false], 'positive control: one draft, one published fixture');
  return selectPublishedPosts(entries, { models, matcher: fab }).map(({ entry }) => entry.data);
}

const items = (xml) => [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
const tag = (xml, name) => xml.match(new RegExp(`<${name}(?: [^>]*)?>([\\s\\S]*?)</${name}>`))?.[1];

test('RSS: the published post only, with its canonical link, guid and pubDate from publishedAt', async () => {
  const xml = rssFeed(await selectedFixtures(), SITE);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<rss version="2\.0" xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom">/);
  const [item, ...rest] = items(xml);
  assert.equal(rest.length, 0, 'one item: the draft is not in the feed');
  assert.doesNotMatch(xml, /bai-nhap-kiem-thu|Bài nháp/);
  assert.equal(tag(item, 'title'), 'Bài mẫu kiểm thử: chọn ghế cho quán nhỏ');
  assert.equal(tag(item, 'link'), `${SITE}/blog/bai-mau-kiem-thu/`);
  assert.equal(tag(item, 'guid'), `${SITE}/blog/bai-mau-kiem-thu/`);
  assert.match(item, /<guid isPermaLink="true">/);
  assert.equal(tag(item, 'pubDate'), 'Tue, 01 Dec 2026 00:00:00 GMT');
  assert.equal(new Date(tag(item, 'pubDate')).toISOString(), '2026-12-01T00:00:00.000Z');
});

test('RSS: a valid channel with no item while nothing is published; undated post has no pubDate', () => {
  const empty = rssFeed([], SITE);
  const channel = tag(empty, 'channel');
  assert.ok(channel, 'one channel');
  assert.equal(tag(channel, 'title'), 'Blog | Nội Thất Minh Phúc');
  assert.equal(tag(channel, 'link'), `${SITE}/blog/`);
  assert.equal(tag(channel, 'description'), BLOG_DESCRIPTION);
  assert.equal(tag(channel, 'language'), 'vi');
  assert.match(channel, new RegExp(`<atom:link href="${SITE}/rss.xml" rel="self" type="application/rss\\+xml"/>`));
  assert.deepEqual(items(empty), []);

  const undated = rssFeed([{ title: 'T', description: 'D', slug: 'chua-co-ngay', publishedAt: null }], SITE);
  assert.equal(items(undated).length, 1);
  assert.doesNotMatch(undated, /<pubDate>/);
});

test('RSS: titles and descriptions are escaped, characters XML forbids are dropped', () => {
  assert.equal(escapeXml(`a & b <c> "d" 'e'\u0001￾`), 'a &amp; b &lt;c&gt; &quot;d&quot; &apos;e&apos;');
  const xml = rssFeed([{ title: 'Bàn <b>& ghế</b>', description: 'Ghế "lò xo"', slug: 'ban-ghe', publishedAt: null }], SITE);
  const item = items(xml)[0];
  assert.equal(tag(item, 'title'), 'Bàn &lt;b&gt;&amp; ghế&lt;/b&gt;');
  assert.equal(tag(item, 'description'), 'Ghế &quot;lò xo&quot;');
});

test('llms.txt advice: the shop-type guide always; the blog and each published post, never a draft', async () => {
  const lines = llmsAdviceSection(await selectedFixtures(), url);
  assert.deepEqual(lines, [
    '## Tư vấn',
    '',
    `- [Theo kiểu quán](${SITE}/theo-kieu-quan/)`,
    `- [Blog](${SITE}/blog/): tất cả bài viết`,
    '',
    '## Bài viết',
    '',
    `- [Bài mẫu kiểm thử: chọn ghế cho quán nhỏ](${SITE}/blog/bai-mau-kiem-thu/): Bài mẫu chỉ dùng trong kiểm thử: tiêu đề, mục lục, bảng, liên kết sản phẩm và câu hỏi thường gặp.`,
    '',
  ]);
  assert.doesNotMatch(lines.join('\n'), /bai-nhap-kiem-thu|Bài nháp/);
});

test('llms.txt advice: with no published post, no blog link (/blog/ is noindex then) and no post list', () => {
  assert.deepEqual(llmsAdviceSection([], url), ['## Tư vấn', '', `- [Theo kiểu quán](${SITE}/theo-kieu-quan/)`, '']);
  const [line] = llmsAdviceSection([{ title: 'Hai\ndòng', description: 'Mô tả\n  hai dòng', slug: 'a' }], url).filter((l) => l.includes('/blog/a/'));
  assert.equal(line, `- [Hai dòng](${SITE}/blog/a/): Mô tả hai dòng`);
});

test('sources: the address as label; the site itself is internal, any other host external', () => {
  assert.equal(sourceLabel('https://www.bifma.org/page/standards/'), 'bifma.org/page/standards');
  assert.equal(sourceLabel('https://vi.wikipedia.org/wiki/Th%C3%A9p_kh%C3%B4ng_g%E1%BB%89'), 'vi.wikipedia.org/wiki/Thép_không_gỉ');
  assert.equal(sourceLabel('https://example.com/a?b=1'), 'example.com/a?b=1');
  assert.equal(sourceLabel('https://example.com/%E0%A4%A'), 'example.com/%E0%A4%A', 'a malformed escape stays as written');
  assert.deepEqual(postSourceLinks(['https://www.noithatminhphuc.com/san-pham/', 'http://127.0.0.1:4380/blog/', 'https://noithatminhphuc.vn/'], 'http://127.0.0.1:4380/').map((s) => s.external), [false, false, true]);
});

test('wordCount: words of the rendered body, blocks kept apart, punctuation and hidden text not counted', async () => {
  assert.equal(wordCount(await renderMarkdown('## Đếm chỗ ngồi\n\nĐo mặt bằng, trừ lối đi.\n\n- Ghế\n- Bàn 60 cm\n\n| A | B |\n|---|---|\n| x | — |')), 16, '3 + 6 + 1 + 3 + 3: the dash cell is no word');
  assert.equal(wordCount('<p>một</p><p>hai</p>'), 2, 'two blocks are two words, not one');
  assert.equal(wordCount('<p>a — b · c</p><script>var x = 1</script><style>p{}</style>'), 3);
  assert.equal(wordCount('<p>ghế​ cafe</p>'), 2);
  assert.equal(wordCount(''), 0);
});
