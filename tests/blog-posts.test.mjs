// Blog collection schema (src/lib/blog/schema.ts) and the choice of built posts
// (src/lib/blog/select-posts.ts): drafts skipped, slug = file name, unknown related models fail,
// newest first. Entries carry `rendered.html` from the build's Markdown pipeline, as the glob
// loader's do. The real build of a fixture post is tests/build/blog-build.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as fab from './helpers/fabricated-content.mjs';
import { parsePost, readFixture } from './helpers/blog-fixtures.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import { blogPostSchema } from '../src/lib/blog/schema.ts';
import { selectPublishedPosts } from '../src/lib/blog/select-posts.ts';
import { claimText } from '../src/lib/shop-policy/shop-policy.ts';

const models = ['ghe-camping', 'ban-tra-chanh', 'ghe-la'].map((slug) => ({ slug, title: slug, category: 'ghe-cafe', priceFrom: 1, options: [], images: [], variationIds: [] }));
const entry = async (name, data, body = '') => ({ id: data.slug, filePath: `src/content/blog/${name}.md`, rendered: { html: await renderMarkdown(body) }, data: blogPostSchema.parse(data) });
const select = async (entries) => selectPublishedPosts(await Promise.all(entries), { models, matcher: fab });

// Frontmatter shape of the five draft posts of the first blog batch (branch mh/blog-cafe-1):
// keys, value kinds, empty publishedAt and draft: true as written there; texts shortened.
const BATCH_SHAPES = [
  ['ban-ghe-cafe-via-he', 'commercial', ['https://www.noithatminhphuc.com/san-pham/ban-cafe/', 'https://www.noithatminhphuc.com/san-pham/ghe-cafe/'], ['ban-tra-chanh', 'ghe-lo-xo-thap', 'ghe-inox-lung-thap-vai', 'ghe-la']],
  ['ghe-nhua-cafe', 'commercial', ['https://www.noithatminhphuc.com/san-pham/ghe-cafe/'], ['ghe-la', 'ghe-cnc', 'ghe-cnc-lo-oval', 'ghe-kim-cuong', 'ghe-1-manh', 'ghe-3-manh', 'ghe-3-manh-ong-vuong', 'ghe-sport']],
  ['gia-ban-ghe-cafe', 'informational', ['https://www.noithatminhphuc.com/san-pham/ghe-cafe/', 'https://www.noithatminhphuc.com/san-pham/ban-cafe/'], ['ban-tra-chanh', 'ghe-inox-lung-thap-vai', 'ghe-la', 'ghe-lo-xo-thap', 'ghe-bar-90cm']],
  ['huong-dan-chon-mua-ban-ghe-cafe', 'informational', ['https://www.noithatminhphuc.com/san-pham/ghe-cafe/', 'https://www.noithatminhphuc.com/san-pham/ban-cafe/'], ['ghe-inox-lung-thap-vai', 'ghe-lo-xo-cao-co-tay-tua', 'ghe-camping', 'ghe-bar-90cm', 'ban-tra-chanh', 'ban-cnc-canh-vuong']],
  ['kich-thuoc-ban-ghe-cafe-chuan', 'informational', ['https://tablebasedepot.com/blogs/news/commercial-cafe-table-heights', 'https://elara.vn/kich-thuoc-ghe-bar/', 'https://5edesign.vn/khoang-cach-ban-ghe-trong-thiet-ke-quan-cafe/', 'https://noithatsonkim.vn/ky-thuat-ban-ghe-cafe/khoang-cach-ban-cafe.html'], ['ban-cnc-canh-vuong', 'ghe-bar-90cm']],
].map(([slug, intent, sources, related]) => `---
title: "Tiêu đề: ${slug}"
seoTitle: "Tiêu đề SEO: ${slug}, giá từ 88.000 đồng"
description: "Mô tả của ${slug}, có dấu phẩy, dấu hai chấm: và số 1 năm."
slug: ${slug}
publishedAt:
intent: ${intent}
sources:
${sources.map((s) => `  - ${s}`).join('\n')}
relatedProducts:
${related.map((s) => `  - ${s}`).join('\n')}
draft: true
---

Thân bài [CẦN XÁC NHẬN: phí giao hàng].

Phí lắp [CẦN XÁ

C NHẬN: phí].

Đặt

cọc 30%, có giá

sỉ.
`);

test('schema accepts the five batch shapes unchanged: empty publishedAt is null, draft true', () => {
  for (const source of BATCH_SHAPES) {
    const { frontmatter } = parsePost(source);
    const parsed = blogPostSchema.safeParse(frontmatter);
    assert.ok(parsed.success, `${frontmatter.slug}: ${JSON.stringify(parsed.error?.issues)}`);
    assert.equal(parsed.data.publishedAt, null);
    assert.equal(parsed.data.updatedAt, null);
    assert.equal(parsed.data.draft, true);
    assert.equal(parsed.data.faq, undefined);
  }
});

test('schema accepts the published fixture with dates, FAQ and related models', () => {
  const { frontmatter } = readFixture('bai-mau-kiem-thu.md');
  const data = blogPostSchema.parse(frontmatter);
  assert.equal(data.draft, false);
  assert.equal(data.publishedAt.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(data.updatedAt.toISOString(), '2026-12-02T00:00:00.000Z');
  assert.deepEqual(data.relatedProducts, ['ghe-camping', 'ban-tra-chanh']);
  assert.equal(data.faq.length, 1);
});

test('schema: draft defaults to true; bad intent, slug, source URL or image fail', () => {
  const base = { title: 'T', description: 'D', slug: 'bai-a', intent: 'commercial', sources: ['https://example.com/'] };
  assert.equal(blogPostSchema.parse(base).draft, true);
  assert.equal(blogPostSchema.parse({ ...base, publishedAt: '' }).publishedAt, null);
  for (const bad of [{ intent: 'news' }, { slug: 'Bai A' }, { sources: ['not a url'] }, { sources: [] }, { image: 'blog/a.jpg' }, { publishedAt: 'hôm qua' }]) {
    assert.equal(blogPostSchema.safeParse({ ...base, ...bad }).success, false, JSON.stringify(bad));
  }
});

test('schema: cited sources and price-survey sources are separate lists; one URL in either is enough', () => {
  const base = { title: 'T', description: 'D', slug: 'bai-a', intent: 'commercial' };
  const cited = blogPostSchema.parse({ ...base, sources: ['https://example.com/a'] });
  assert.deepEqual(cited.priceSurveySources, [], 'a post written before the split has no price-survey source');
  const survey = blogPostSchema.parse({ ...base, priceSurveySources: ['https://shop-khac.vn/ghe/'] });
  assert.deepEqual(survey.sources, []);
  assert.deepEqual(survey.priceSurveySources, ['https://shop-khac.vn/ghe/']);
  const both = blogPostSchema.parse({ ...base, sources: ['https://example.com/a'], priceSurveySources: ['https://shop-khac.vn/ghe/'] });
  assert.deepEqual([both.sources, both.priceSurveySources], [['https://example.com/a'], ['https://shop-khac.vn/ghe/']]);
  for (const bad of [{}, { sources: [], priceSurveySources: [] }, { priceSurveySources: ['not a url'] }, { sources: ['https://example.com/'], priceSurveySources: 'https://shop-khac.vn/' }]) {
    assert.equal(blogPostSchema.safeParse({ ...base, ...bad }).success, false, JSON.stringify(bad));
  }
});

test('drafts are never selected, and skip the gate and the catalog check', async () => {
  const draft = readFixture('bai-nhap-kiem-thu.md');
  const published = readFixture('bai-mau-kiem-thu.md');
  const posts = await select([entry('bai-nhap-kiem-thu', draft.frontmatter, draft.body), entry('bai-mau-kiem-thu', published.frontmatter, published.body)]);
  assert.deepEqual(posts.map((p) => p.entry.data.slug), ['bai-mau-kiem-thu']);
  assert.deepEqual(posts[0].related.map((m) => m.slug), ['ghe-camping', 'ban-tra-chanh']);
  const batch = BATCH_SHAPES.map(parsePost).map(({ frontmatter, body }) => entry(frontmatter.slug, frontmatter, body));
  assert.deepEqual(await select(batch), []);
});

test('published posts: newest first, undated last', async () => {
  const base = { description: 'D', intent: 'informational', sources: ['https://example.com/'], draft: false };
  const posts = await select([
    entry('cu', { ...base, title: 'Cũ', slug: 'cu', publishedAt: '2026-01-01' }),
    entry('chua-co-ngay', { ...base, title: 'Chưa có ngày', slug: 'chua-co-ngay' }),
    entry('moi', { ...base, title: 'Mới', slug: 'moi', publishedAt: '2026-12-01' }),
  ]);
  assert.deepEqual(posts.map((p) => p.entry.data.slug), ['moi', 'cu', 'chua-co-ngay']);
});

test('an unknown related model or a slug unlike the file name fails with the file named', async () => {
  const base = { title: 'T', description: 'D', intent: 'informational', sources: ['https://example.com/'], draft: false };
  await assert.rejects(select([entry('bai-a', { ...base, slug: 'bai-a', relatedProducts: ['ghe-khong-co'] })]),
    /src\/content\/blog\/bai-a\.md: relatedProducts "ghe-khong-co" is not a catalog model/);
  await assert.rejects(select([entry('ten-file', { ...base, slug: 'slug-khac', draft: true })]),
    /src\/content\/blog\/ten-file\.md: slug "slug-khac" differs from the file name/);
});

test('a published post failing the gate stops the selection with file, rule and sentence', async () => {
  const draft = readFixture('bai-nhap-kiem-thu.md');
  const published = { ...draft.frontmatter, draft: false, relatedProducts: [] };
  await assert.rejects(select([entry('bai-nhap-kiem-thu', published, draft.body)]), (err) => {
    assert.match(err.message, /src\/content\/blog\/bai-nhap-kiem-thu\.md: placeholder "\[CẦN XÁC NHẬN: phí giao hàng\]"/);
    const line = `src/content/blog/bai-nhap-kiem-thu.md: policy-claim "có showroom" in: Phí giao hàng: [CẦN XÁC NHẬN: phí giao hàng]. Shop có showroom ở Hà Nội. (src/data/shop-policy.json: "${claimText('noShowroom')}")`;
    assert.ok(err.message.includes(line), err.message);
    return true;
  });
});

test('the gate reads the post file at filePath: a placeholder only the Markdown source holds fails', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blog-posts-'));
  try {
    const file = path.join(dir, 'bai-a.md');
    const body = 'Ảnh quán.\n\n<!-- [CẦN XÁC\n\nNHẬN: ảnh] -->\n';
    writeFileSync(file, `---\ntitle: T\n---\n\n${body}`);
    const data = blogPostSchema.parse({ title: 'T', description: 'D', slug: 'bai-a', intent: 'informational', sources: ['https://example.com/'], draft: false });
    const post = async () => ({ id: 'bai-a', filePath: file, rendered: { html: await renderMarkdown(body) }, data });
    await assert.rejects(select([post()]), /bai-a\.md: placeholder "\[cầnxácnhận" in: Markdown source:/);
    rmSync(file);
    assert.equal((await select([post()])).length, 1, 'no file on disk: the rendered text alone is clean');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
