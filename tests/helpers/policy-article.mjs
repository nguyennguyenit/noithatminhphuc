// Compares a built policy page with its data: the text inside <article data-policy="<topic>"> must be
// exactly the page title (h1) and the page's claims, in order, one per <li data-claim>. Any other
// text in the article (a hand-written <li> or <p>) is reported. Used by tests/dist/policy-pages.test.mjs
// on the build and by tests/props/shop-policy.test.mjs on generated pages.
import { parse } from 'node-html-parser';

const clean = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

/**
 * @param {string} html  a whole page
 * @param {{ topic: string, title: string, items: { id: string, text: string }[] }} model  policyPage(topic)
 * @returns {{ want: string[], got: string[], extra: string[], missing: string[], stray: string, problems: string[] }}
 */
export function policyArticleReport(html, model) {
  // Both sides go through clean(): the parser decodes entities and the browser collapses whitespace.
  const want = model.items.map((i) => clean(i.text));
  const root = parse(html);
  const problems = [];
  // Without the marker, the first <article> is still compared, so the report shows which text differs.
  let article = root.querySelector(`article[data-policy="${model.topic}"]`);
  if (!article) {
    problems.push(`no <article data-policy="${model.topic}">`);
    article = root.querySelector('article');
    if (!article) return { want, got: [], extra: [], missing: want, stray: '', problems: [...problems, 'no <article>'] };
  }

  const lis = article.querySelectorAll('li');
  const got = lis.map((li) => clean(li.text));
  const gotIds = lis.map((li) => li.getAttribute('data-claim') ?? null);
  const title = clean(article.querySelector('h1')?.text ?? '');
  const rest = parse(article.toString());
  for (const el of rest.querySelectorAll('h1, li')) el.remove();
  const stray = clean(rest.text);

  const extra = got.filter((t) => !want.includes(t));
  const missing = want.filter((t) => !got.includes(t));
  if (title !== clean(model.title)) problems.push(`h1 ${JSON.stringify(title)} != title ${JSON.stringify(model.title)}`);
  if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`claims ${JSON.stringify(got)} != data ${JSON.stringify(want)}`);
  if (JSON.stringify(gotIds) !== JSON.stringify(model.items.map((i) => i.id))) problems.push(`data-claim ids ${JSON.stringify(gotIds)} != data ${JSON.stringify(model.items.map((i) => i.id))}`);
  if (stray) problems.push(`text outside the title and claims: ${JSON.stringify(stray)}`);
  return { want, got, extra, missing, stray, problems };
}
