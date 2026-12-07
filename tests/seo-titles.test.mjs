// Headings of the pages that target a search query (src/lib/seo/titles.ts), one intent per URL as
// docs/seo-keyword-map.md sets it. The brand is not part of a heading: BaseLayout appends
// " | Nội Thất Minh Phúc" once. tests/dist/dist-titles.test.mjs checks the built pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORY_SEO, PAGE_HEADINGS, categoryHeading } from '../src/lib/seo/titles.ts';
import { CATEGORIES, CATEGORY_ORDER } from '../src/lib/catalog/taxonomy.ts';
import { POLICY_DESCRIPTION_MAX, policyPage, policyTopics } from '../src/lib/shop-policy/shop-policy.ts';

const BRAND = 'Nội Thất Minh Phúc';
const lower = (s) => s.toLocaleLowerCase('vi');

const headings = () => [...Object.values(PAGE_HEADINGS), ...CATEGORY_ORDER.map(categoryHeading)];

test('no two pages share a heading, and none carries the brand or the "giá rẻ" claim', () => {
  const all = headings();
  assert.equal(new Set(all.map(lower)).size, all.length, all.join(' / '));
  for (const heading of all) {
    assert.equal(heading.includes(BRAND), false, heading);
    assert.equal(lower(heading).includes('giá rẻ'), false, heading);
    assert.equal(heading, heading.trim(), heading);
    assert.ok(heading.length <= 60, heading);
  }
});

test('the home page is the shop at workshop prices, the hub is the models with their prices', () => {
  assert.match(lower(PAGE_HEADINGS.home), /^bàn ghế cafe giá xưởng/u);
  assert.match(lower(PAGE_HEADINGS.hub), /^mẫu bàn ghế cafe /u);
  assert.notEqual(lower(PAGE_HEADINGS.home), lower(PAGE_HEADINGS.hub));
  assert.match(lower(PAGE_HEADINGS.shopTypes), /bàn ghế cafe/u);
  assert.match(lower(PAGE_HEADINGS.blog), /bàn ghế cafe/u);
  assert.match(lower(PAGE_HEADINGS.foldingChairs), /^ghế xếp cafe/u);
});

test('every category heading and description lead names the category, and the accessories page names lưới ghế', () => {
  assert.deepEqual(Object.keys(CATEGORY_SEO).sort(), [...CATEGORY_ORDER].sort());
  for (const slug of CATEGORY_ORDER) {
    const name = lower(CATEGORIES[slug].name);
    assert.ok(lower(categoryHeading(slug)).includes(name), `${slug}: ${categoryHeading(slug)}`);
    assert.ok(lower(CATEGORY_SEO[slug].lead).startsWith(name), `${slug}: ${CATEGORY_SEO[slug].lead}`);
  }
  assert.match(lower(categoryHeading('phu-kien')), /lưới ghế/u);
  assert.match(lower(CATEGORY_SEO['phu-kien'].lead), /lưới ghế/u);
});

test('each policy page description fits the suggested length and starts with the page title', () => {
  for (const topic of policyTopics) {
    const page = policyPage(topic);
    assert.ok(page.description.startsWith(`${page.title} của ${BRAND}: `), page.description);
    assert.ok(page.description.length <= POLICY_DESCRIPTION_MAX, `${topic}: ${page.description.length} characters`);
    assert.ok(page.description.includes(page.items[0].text), topic);
  }
});
