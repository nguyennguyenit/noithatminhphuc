// Keyword headings for the home page, the hub and the categories. The brand is not part of
// the heading: BaseLayout appends " | Nội Thất Minh Phúc" once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEYWORD_TAIL, keywordHeading } from '../src/lib/seo/titles.ts';
import { HUB_NAME, CATEGORIES } from '../src/lib/catalog/taxonomy.ts';

const BRAND = 'Nội Thất Minh Phúc';

test('hub and category headings use the keyword tail and never the brand or a supplier suffix', () => {
  assert.equal(keywordHeading('Bàn ghế cafe'), `Bàn ghế cafe ${KEYWORD_TAIL}`);
  assert.equal(keywordHeading(HUB_NAME), `Bàn ghế cafe ${KEYWORD_TAIL}`);
  assert.equal(keywordHeading('Ghế cafe - BQ'), `Ghế cafe ${KEYWORD_TAIL}`);
  assert.equal(keywordHeading('Ghế cafe-HL'), `Ghế cafe ${KEYWORD_TAIL}`);
  for (const category of Object.values(CATEGORIES)) {
    const heading = keywordHeading(category.name);
    assert.equal(heading, `${category.name} ${KEYWORD_TAIL}`);
    assert.equal(heading.includes(BRAND), false, heading);
    assert.ok(heading.length <= 60, heading);
  }
});
