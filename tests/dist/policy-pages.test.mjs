// The two policy pages in the static output say exactly what src/data/shop-policy.json says: the text
// of each <article> is the page title and its claims in order (no hand-written sentence), the meta
// description is derived from the same claims, and every page's footer links both pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimText, policyHref, policyPage, policyTopics } from '../../src/lib/shop-policy/shop-policy.ts';
import { policyArticleReport } from '../helpers/policy-article.mjs';
import { SITE, assertFreshBuild, htmlPages, page, readStatic } from './dist-helpers.mjs';

assertFreshBuild();

const fileOf = (topic) => `${policyHref(topic).slice(1)}index.html`;

test('the built policy pages are exactly the topics of src/data/shop-policy.json', () => {
  const built = htmlPages().filter((f) => /^chinh-sach-[^/]+\/index\.html$/.test(f)).sort();
  assert.deepEqual(built, policyTopics.map(fileOf).sort());
});

for (const topic of policyTopics) {
  test(`${policyHref(topic)}: the article text equals the page's claims in the data`, () => {
    const model = policyPage(topic);
    const report = policyArticleReport(readStatic(fileOf(topic)), model);
    assert.deepEqual(report.problems, [], JSON.stringify({ topic, want: report.want, got: report.got, extra: report.extra, stray: report.stray }));
    assert.ok(report.got.length >= 1, 'positive control: claims were read from the article');
  });

  test(`${policyHref(topic)}: title, meta description and canonical come from the data`, () => {
    const model = policyPage(topic);
    const root = page(fileOf(topic));
    assert.equal(root.querySelector('title')?.text, `${model.title} | Nội Thất Minh Phúc`);
    assert.equal(root.querySelector('meta[name="description"]')?.getAttribute('content'), model.description);
    assert.equal(root.querySelector('link[rel="canonical"]')?.getAttribute('href'), `${SITE}${policyHref(topic)}`);
  });
}

test('/chinh-sach-giao-hang/ shows the nationwide delivery claim as one item, word for word', () => {
  const report = policyArticleReport(readStatic(fileOf('giao-hang')), policyPage('giao-hang'));
  assert.equal(claimText('nationwideDelivery'), 'Giao hàng toàn quốc.');
  assert.deepEqual(report.got.filter((t) => /toàn quốc/u.test(t)), ['Giao hàng toàn quốc.']);
});

test('every page footer links each policy page, labelled with its title', () => {
  const withFooter = htmlPages().filter((f) => page(f).querySelector('footer'));
  assert.ok(withFooter.length >= 30, `pages with a footer: ${withFooter.length}`);
  for (const f of withFooter) {
    const footer = page(f).querySelector('footer');
    for (const topic of policyTopics) {
      const links = footer.querySelectorAll(`a[href="${policyHref(topic)}"]`).map((a) => a.text.trim());
      assert.deepEqual(links, [policyPage(topic).title], `${f}: footer link to ${policyHref(topic)}`);
    }
  }
});
