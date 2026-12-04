// The product page's description (meta description, og/twitter description, Product JSON-LD) and
// its Product JSON-LD are built in src/lib/seo/json-ld.ts with each catalog value (the model title,
// the "từ" price) marked where it sits, so the visible-copy ledger (tests/helpers/copy-ledger.mjs)
// records the fixed sentence around the values with [catalog] in their place: a price refresh or a
// renamed model never changes the ledger, and a sentence added to the description always does.
// Before, the whole description was marked data-catalog and left out of the ledger, sentence
// included, and the JSON-LD was not read at all.
//
// The test writes the head the way the page does (BaseLayout.astro, [category]/[slug].astro): the
// text, and next to it, in data-copy-template, the template the text was built with.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { jsonLd } from '../../src/lib/seo/json-ld-escape.ts';
import { productJsonLd } from '../../src/lib/seo/json-ld.ts';
import { pageCopyLines } from '../helpers/copy-ledger.mjs';
import { propertyOptions } from '../helpers/fast-check-options.mjs';

const SITE = 'https://www.noithatminhphuc.com';
const CATEGORY = 'Ghế cafe';
const SENTENCE = `[catalog] (${CATEGORY}) giá từ [catalog] tại Nội Thất Minh Phúc. Gọi hoặc nhắn Zalo 0799 169 486 để được báo giá.`;

const model = (title, priceFrom) => ({
  slug: 'ghe-x', title, category: 'ghe-cafe', subgroup: 'x', priceFrom, options: [],
  images: ['https://content.pancake.vn/a.jpg', 'https://content.pancake.vn/b.jpg'], variationIds: ['x'],
});

/** The template a piece of copy was built with, when it was built with one. */
const templateOf = (v) => (v !== null && typeof v === 'object' && typeof v.template === 'string' ? v.template : undefined);
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const templateAttr = (t) => (t === undefined ? '' : ` data-copy-template="${attr(t)}"`);

function productHead(m) {
  const schema = productJsonLd(m, { site: SITE, categoryName: CATEGORY });
  const ldTemplate = JSON.stringify(schema, function (key, value) {
    return templateOf(this[key]) ?? value;
  });
  const description = schema.description;
  return `<!doctype html><html><head><meta name="description" content="${attr(String(description))}"${templateAttr(templateOf(description))}>`
    + `<script type="application/ld+json"${templateAttr(ldTemplate)}>${jsonLd(schema)}</script></head><body></body></html>`;
}

// Titles: any visible text, digits and the shop's phone number included (a value equal to a
// number of the fixed sentence must not hide that number).
const arbTitle = fc.string({ minLength: 1, maxLength: 40, unit: 'grapheme' })
  .map((s) => s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/gu, '').trim())
  .filter((s) => s !== '');
const arbPrice = fc.integer({ min: 1, max: 99_999_999 });

test("a model's title and price never change the product page's copy lines", (t) => {
  fc.assert(fc.property(arbTitle, arbPrice, arbTitle, arbPrice, (t1, p1, t2, p2) => {
    assert.deepEqual(pageCopyLines(productHead(model(t2, p2))), pageCopyLines(productHead(model(t1, p1))));
  }), propertyOptions(t, { examples: [['Ghế Camping', 155000, 'Ghế CNC', 130000], ['0799', 169000, 'Bàn 486', 486]] }));
});

test('the fixed sentence of the product description is in the ledger, with [catalog] where the title and the price are', (t) => {
  fc.assert(fc.property(arbTitle, arbPrice, (title, price) => {
    const lines = pageCopyLines(productHead(model(title, price)));
    assert.ok(lines.includes(`meta description: ${SENTENCE}`), JSON.stringify(lines));
    assert.ok(lines.includes(`jsonld: Product.description: ${SENTENCE}`), JSON.stringify(lines));
  }), propertyOptions(t, { examples: [['Ghế Camping', 155000], ['0799', 169000]] }));
});
