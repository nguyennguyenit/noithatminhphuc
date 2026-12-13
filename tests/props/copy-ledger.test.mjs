// Properties of the visible-copy ledger (tests/helpers/copy-ledger.mjs), the check that replaced the
// fabricated-claim deny-list: every line of text a built page shows is listed in
// tests/copy-ledger.txt, so a new sentence anywhere ("Có show room.") is a diff a reviewer sees,
// whatever its wording. Text marked data-catalog (model names, prices, counts) is left out, so a
// catalog refresh never changes the ledger.
//
// Each property runs its historical counterexamples first (`examples`), then generated pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import * as copyLedgerModule from '../helpers/copy-ledger.mjs';
import { BUILD_YEAR_PLACEHOLDER, CATALOG_PLACEHOLDER, compareCodePoints, copyLedger, diffLedger, formatLedger, pageCopyLines, parseLedger, templateCaptures } from '../helpers/copy-ledger.mjs';
import { propertyOptions } from '../helpers/fast-check-options.mjs';
import * as copyTextModule from '../../src/lib/copy-text.ts';

// ---- generated pages ---------------------------------------------------------------------------
// Words never contain markup characters or whitespace; whitespace between them is generated apart.
const arbWord = fc.string({ minLength: 1, maxLength: 8, unit: 'grapheme' })
  .map((s) => s.replace(/[\s<>&"'\u0000-\u001f\u007f-\u009f\u2028\u2029\u200b\ufeff]/gu, ''))
  .filter((s) => s.length > 0 && s !== CATALOG_PLACEHOLDER);
const arbSpace = fc.constantFrom(' ', '  ', '\n', '\n    ', '\t', ' \n ');
const arbWords = fc.array(arbWord, { minLength: 1, maxLength: 5 });

/** A run of inline content: plain words, words in an inline tag, or catalog text. */
const arbInline = fc.oneof(
  { weight: 3, arbitrary: arbWords.map((words) => ({ kind: 'text', words })) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('inline'), tag: fc.constantFrom('a', 'span', 'strong', 'em'), words: arbWords }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('catalog'), tag: fc.constantFrom('span', 'strong'), words: arbWords }) },
);
const arbBlock = fc.letrec((tie) => ({
  block: fc.record({
    tag: fc.constantFrom('p', 'li', 'h2', 'div', 'button', 'td'),
    catalog: fc.integer({ min: 0, max: 4 }).map((n) => n === 0),
    runs: fc.array(arbInline, { minLength: 1, maxLength: 4 }),
    children: fc.oneof({ depthSize: 'small', withCrossShrink: true }, fc.constant([]), fc.array(tie('block'), { maxLength: 3 })),
  }),
})).block;
const arbPage = fc.array(arbBlock, { minLength: 1, maxLength: 6 });

/** HTML of a page; `space` is the whitespace written between words and tags. */
function render(page, { space = () => ' ', catalogText } = {}) {
  const words = (ws, catalog) => (catalog && catalogText ? catalogText(ws) : ws.join(space()));
  const run = (r) => {
    if (r.kind === 'text') return `${space()}${words(r.words)}${space()}`;
    if (r.kind === 'inline') return `<${r.tag}>${words(r.words)}</${r.tag}>`;
    return `<${r.tag} data-catalog>${words(r.words, true)}</${r.tag}>`;
  };
  const block = (b) => {
    const attrs = b.catalog ? ' data-catalog' : '';
    const runs = b.catalog && catalogText ? catalogText(b.runs.flatMap((r) => r.words)) : b.runs.map(run).join(space());
    return `<${b.tag}${attrs}>${runs}${b.children.map(block).join(space())}</${b.tag}>`;
  };
  return `<!doctype html><html><head><title>t</title></head><body>${page.map(block).join(space())}</body></html>`;
}

const shuffled = (xs, seed) => {
  const out = [...xs];
  let s = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// ---- historical counterexamples ----------------------------------------------------------------
// C1: a hand-written sentence the deny-list (FABRICATED_PATTERNS) let through (plan M3, P4).
const SHOWROOM = 'Có show room.';
// The prototype read leaf elements only: a sentence beside a link inside one <p> was never read.
const FOOTER = '<footer><p class="leading-relaxed">Bàn ghế quán cafe cho chủ quán cafe, trà sữa và quán vỉa hè.</p><div><h2>Liên hệ</h2><a href="tel:0799169486">0799 169 486</a></div></footer>';

test('ledger lines are unique, trimmed, single-spaced and sorted by code point', (t) => {
  fc.assert(fc.property(fc.array(arbPage, { minLength: 1, maxLength: 3 }), (pages) => {
    const lines = copyLedger(pages.map((p) => render(p)));
    assert.equal(new Set(lines).size, lines.length);
    for (const l of lines) assert.match(l, /^\S(.*\S)?$/u, JSON.stringify(l));
    for (const l of lines) assert.doesNotMatch(l, /\s{2}|[\t\n]/u, JSON.stringify(l));
    for (let i = 1; i < lines.length; i++) assert.ok(compareCodePoints(lines[i - 1], lines[i]) < 0);
    assert.deepEqual(parseLedger(formatLedger(lines)), lines);
  }), propertyOptions(t));
  // UTF-16 order would put the astral emoji (D83D...) before U+FF5E; code point order does not.
  assert.deepEqual(copyLedger(['<p>\u{1F600}</p><p>\uFF5E</p>']), ['\uFF5E', '\u{1F600}']);
});

test('stable: page order and the order of sibling blocks do not change the ledger', (t) => {
  fc.assert(fc.property(fc.array(arbPage, { minLength: 1, maxLength: 4 }), fc.integer(), (pages, seed) => {
    const want = copyLedger(pages.map((p) => render(p)));
    assert.deepEqual(copyLedger(shuffled(pages, seed).map((p) => render(p))), want);
    assert.deepEqual(copyLedger(pages.map((p) => render(shuffled(p, seed ^ 0x5bd1e995)))), want);
    assert.equal(formatLedger(copyLedger(pages.map((p) => render(p)))), formatLedger(want), 'byte-identical');
  }), propertyOptions(t));
});

test('any new text outside data-catalog changes the ledger and shows up in its diff', (t) => {
  // Where the sentence goes: its own block, a sibling of an inline link inside a block, or inline.
  const placements = [
    (s) => `<p>${s}</p>`,
    (s) => `<p>${s} <a href="/lien-he">Liên hệ</a></p>`,
    (s) => `<span>${s}</span>`,
  ];
  const arbNovel = fc.tuple(arbWords, fc.nat(1e9)).map(([ws, n]) => `${ws.join(' ')} §${n}`);
  fc.assert(fc.property(arbPage, arbNovel, fc.nat(), fc.nat(placements.length - 1), (page, sentence, at, how) => {
    const before = render(page);
    const blocks = page.map((b) => render([b]).replace(/^.*<body>|<\/body>.*$/gs, ''));
    const i = at % (blocks.length + 1);
    const after = `<!doctype html><html><head><title>t</title></head><body>${[...blocks.slice(0, i), placements[how](sentence), ...blocks.slice(i)].join(' ')}</body></html>`;
    const { added } = diffLedger(copyLedger([before]), copyLedger([after]));
    assert.ok(added.some((l) => l.includes(sentence.normalize('NFC'))), `${sentence} not in added ${JSON.stringify(added)}`);
  }), propertyOptions(t, {
    examples: [
      [[{ tag: 'p', catalog: false, runs: [{ kind: 'text', words: ['Bàn', 'ghế'] }], children: [] }], SHOWROOM, 0, 0],
      [[{ tag: 'div', catalog: false, runs: [{ kind: 'text', words: ['Liên', 'hệ'] }], children: [] }], SHOWROOM, 1, 1],
    ],
  }));
  // The two shapes the C1 bug took: a new sentence in the Footer, alone or beside a link.
  for (const add of [`<p>${SHOWROOM}</p>`, `<p>${SHOWROOM} <a href="/lien-he">Liên hệ</a></p>`]) {
    const { added } = diffLedger(copyLedger([FOOTER]), copyLedger([FOOTER.replace('</footer>', () => `${add}</footer>`)]));
    assert.ok(added.some((l) => l.includes(SHOWROOM)), add);
  }
});

test('text inside data-catalog (and its children) never changes the ledger', (t) => {
  // Inline content only: a <p> inside <p data-catalog> closes it (HTML parsing, browsers alike).
  const arbCatalogText = fc.array(fc.oneof(arbWord, fc.constantFrom('<b>Ghế CNC</b>', '<span><i>155.000 đ</i></span>', '<span>Có show room.</span>', '29')), { minLength: 1, maxLength: 4 });
  fc.assert(fc.property(arbPage, arbCatalogText, (page, replacement) => {
    const want = copyLedger([render(page)]);
    assert.deepEqual(copyLedger([render(page, { catalogText: () => replacement.join(' ') })]), want);
  }), propertyOptions(t, {
    examples: [[[{ tag: 'p', catalog: false, runs: [{ kind: 'text', words: ['Hiển', 'thị'] }, { kind: 'catalog', tag: 'strong', words: ['29'] }, { kind: 'text', words: ['mẫu'] }], children: [] }], ['30']]],
  }));
  assert.deepEqual(copyLedger(['<p>Hiển thị <strong data-catalog>29</strong> mẫu</p>']), [`Hiển thị ${CATALOG_PLACEHOLDER} mẫu`]);
  assert.deepEqual(copyLedger(['<a href="/x"><h3 data-catalog>Ghế CNC</h3><span data-catalog>Từ 130.000 đ</span></a>']), []);
  // data-catalog marks body text only: on the head's title or meta it hides nothing.
  const head = (attr) => `<html><head><title${attr}>Ghế CNC | Nội Thất Minh Phúc</title><meta name="description"${attr} content="Ghế CNC giá từ 130.000 đ"></head><body></body></html>`;
  assert.deepEqual(copyLedger([head(' data-catalog')]), ['meta description: Ghế CNC giá từ 130.000 đ', 'title: Ghế CNC | Nội Thất Minh Phúc']);
  assert.deepEqual(copyLedger([head('')]), copyLedger([head(' data-catalog')]));
  // ... and never an attribute of an element inside it.
  assert.deepEqual(copyLedger(['<span data-catalog><img alt="Có show room."></span>']), [`alt: ${SHOWROOM}`]);
});

// A catalog value inside running text is marked by position where the copy is built
// (src/lib/copy-text.ts): the element shows the text and carries, in data-copy-template, the same
// text with [catalog] where each value sits (no wrapping <span>: it would split the text run and
// move glyphs). The category intro "Ghế cafe cho quán …: 21 mẫu, giá từ 95.000 đ. Bấm …".
test('a value marked in data-copy-template never changes the ledger; the fixed text around it, digits included, does', (t) => {
  const arbProse = fc.array(arbWord, { minLength: 1, maxLength: 5 }).map((ws) => ws.join(' '));
  const arbValue = fc.oneof(
    fc.integer({ min: 0, max: 999 }).map(String),
    fc.integer({ min: 1, max: 9999 }).map((k) => `${new Intl.NumberFormat('vi-VN').format(k * 1000)} đ`),
  );
  const html = (before, value, after) => `<p class="x" data-copy-template="${before}: [catalog] mẫu. ${after}">${before}: ${value} mẫu. ${after}</p>`;
  fc.assert(fc.property(arbProse, arbProse, arbValue, arbValue, (before, after, v1, v2) => {
    const lines = copyLedger([html(before, v1, after)]);
    assert.deepEqual(copyLedger([html(before, v2, after)]), lines);
    assert.deepEqual(lines, [`${before}: ${CATALOG_PLACEHOLDER} mẫu. ${after}`.normalize('NFC')]);
  }), propertyOptions(t, { examples: [['Ghế cafe cho quán', 'Bấm “Nhận báo giá”', '21', '22'], ['Giao trong 21 ngày', 'Còn 21 chỗ', '21', '22']] }));
  // Only the marked position becomes [catalog]: the same number elsewhere in the text stays.
  assert.deepEqual(copyLedger(['<p data-copy-template="[catalog] mẫu, giao trong 21 ngày, năm 2026">21 mẫu, giao trong 21 ngày, năm 2026</p>']), ['[catalog] mẫu, giao trong 21 ngày, năm 2026']);
  assert.deepEqual(copyLedger(['<span data-copy-template="© [năm build] Nội Thất Minh Phúc">© 2026 Nội Thất Minh Phúc</span>']), [`© ${BUILD_YEAR_PLACEHOLDER} Nội Thất Minh Phúc`]);
  // Text that does not fit its template is read as it is: a sentence added beside the value shows.
  const { added } = diffLedger(copyLedger([html('Ghế cafe', '21', 'Bấm')]), copyLedger([html('Ghế cafe', '21', 'Bấm').replace('Bấm</p>', () => `Bấm. ${SHOWROOM}</p>`)]));
  assert.ok(added.some((l) => l.includes(SHOWROOM)), 'a sentence beside the value is still read');
});

test('templateCaptures gives the value at each marked position, or null when the text does not fit', () => {
  assert.deepEqual(templateCaptures('[catalog] mẫu, giá từ [catalog]. Gọi 0799', '21 mẫu, giá từ 95.000 đ. Gọi 0799'), [
    { placeholder: CATALOG_PLACEHOLDER, value: '21' },
    { placeholder: CATALOG_PLACEHOLDER, value: '95.000 đ' },
  ]);
  assert.deepEqual(templateCaptures('© [năm build] X', '©  2026\nX'), [{ placeholder: BUILD_YEAR_PLACEHOLDER, value: '2026' }]);
  assert.deepEqual(templateCaptures('Không có giá trị', 'Không có giá trị'), []);
  assert.equal(templateCaptures('[catalog] mẫu. Gọi 0799', '21 mẫu. Gọi 0799. Có show room.'), null);
  assert.equal(templateCaptures('a [catalog] b', 'a  b'), null, 'a marked value is never empty');
});

// Attribute text is read too: a visitor with a screen reader hears it, a crawler indexes it.
test('alt, aria-label and title attributes are copy, each line prefixed with its attribute', (t) => {
  const html = '<body><img src="a.jpg" alt="Ghế mẫu A"><button aria-label="Đóng"><svg aria-hidden="true"><title>x</title></svg></button>'
    + '<abbr title="Thành phố Hồ Chí Minh">TP.HCM</abbr><img src="b.jpg" alt=""><script>var t = "<img alt=no>"</script></body>';
  // The svg's <title> is a tooltip, the script's string may be shown: both are read too (below).
  assert.deepEqual(copyLedger([html]), ['TP.HCM', 'alt: Ghế mẫu A', 'aria-label: Đóng', 'script: <img alt=no>', 'title-attr: Thành phố Hồ Chí Minh', 'x']);
  // Marked by position: a gallery thumbnail "Ghế CNC - ảnh 2" reads "[catalog] - ảnh [catalog]";
  // an alt that is only a model title says nothing and is left out.
  assert.deepEqual(copyLedger(['<img alt="Ghế CNC - ảnh 2" data-copy-template-alt="[catalog] - ảnh [catalog]"><img alt="Ghế CNC" data-copy-template-alt="[catalog]">']), ['alt: [catalog] - ảnh [catalog]']);
  assert.deepEqual(copyLedger(['<img alt="Ghế CNC. Có show room." data-copy-template-alt="[catalog].">']), ['alt: [catalog].'], 'what a marked value may hold is checked on the build (tests/dist/copy-ledger.test.mjs)');
  // Any attribute text added anywhere, inside a data-catalog element too, is a new line.
  const arbNovel = fc.tuple(arbWords, fc.nat(1e9)).map(([ws, n]) => `${ws.join(' ')} §${n}`);
  fc.assert(fc.property(arbPage, arbNovel, fc.constantFrom(['alt', 'img'], ['aria-label', 'nav'], ['title', 'span']), fc.boolean(), (page, value, [attr, tag], inCatalog) => {
    const before = render(page);
    const el = tag === 'img' ? `<img ${attr}="${value}">` : `<${tag} ${attr}="${value}"></${tag}>`;
    const after = before.replace('<body>', () => `<body>${inCatalog ? `<span data-catalog>${el}</span>` : el}`);
    const { added } = diffLedger(copyLedger([before]), copyLedger([after]));
    assert.deepEqual(added, [`${attr === 'title' ? 'title-attr' : attr}: ${value.normalize('NFC')}`]);
  // `$$ §0`: a value with `$` patterns ($$, $&) written through String#replace (CI seed -319371846).
  }), propertyOptions(t, { examples: [[[{ tag: 'p', catalog: false, runs: [{ kind: 'text', words: ['Bàn'] }], children: [] }], '$$ $& §0', ['alt', 'img'], false]] }));
});

test('the page title, meta title and description, og:* and twitter:* meta are copy; only a URL under a URL key is not', () => {
  const meta = (key, value, attr = 'property') => `<meta ${attr}="${key}" content="${value}">`;
  const title = 'Ghế cafe | Nội Thất Minh Phúc';
  const description = 'Ghế cafe Minh Phúc. Hotline 0799 169 486.';
  const html = `<html><head><title>${title}</title>${meta('title', title, 'name')}${meta('description', description, 'name')}${meta('generator', 'Astro v5.16.6', 'name')}${meta('viewport', 'width=device-width', 'name')}`
    + `${meta('og:type', 'website')}${meta('og:url', 'https://www.noithatminhphuc.com/san-pham/')}${meta('og:title', title)}${meta('og:description', description)}${meta('og:image', 'https://www.noithatminhphuc.com/images/og-noi-that-minh-phuc.jpg')}${meta('og:locale', 'vi_VN')}`
    + `${meta('twitter:card', 'summary_large_image')}${meta('twitter:title', title)}${meta('twitter:description', description, 'name')}${meta('twitter:image', 'https://content.pancake.vn/a.jpg')}</head><body></body></html>`;
  assert.deepEqual(copyLedger([html]), [
    `meta description: ${description}`, `meta title: ${title}`, `og:description: ${description}`, 'og:locale: vi_VN', `og:title: ${title}`, 'og:type: website',
    `title: ${title}`, 'twitter:card: summary_large_image', `twitter:description: ${description}`, `twitter:title: ${title}`,
  ].sort(compareCodePoints));
  // A sentence added to one of them is a new line.
  const { added } = diffLedger(copyLedger([html]), copyLedger([html.replace(`${meta('og:locale', 'vi_VN')}`, `${meta('og:locale', 'vi_VN')}${meta('og:description', `${description} ${SHOWROOM}`)}`)]));
  assert.deepEqual(added, [`og:description: ${description} ${SHOWROOM}`]);
  // Marked by position on the meta itself (data-copy-template holds the content's template).
  const product = (name, price) => `<head><title data-copy-template="[catalog] | Nội Thất Minh Phúc">${name} | Nội Thất Minh Phúc</title><meta property="og:description" content="${name} giá từ ${price}. Gọi 0799 169 486." data-copy-template="[catalog] giá từ [catalog]. Gọi 0799 169 486."></head>`;
  assert.deepEqual(copyLedger([product('Ghế CNC', '130.000 đ')]), ['og:description: [catalog] giá từ [catalog]. Gọi 0799 169 486.', 'title: [catalog] | Nội Thất Minh Phúc']);
  assert.deepEqual(copyLedger([product('Ghế 0799', '169.000 đ')]), copyLedger([product('Ghế CNC', '130.000 đ')]));
  // A URL is left out by its key only (og:url, og:image, twitter:image): under another key it is
  // read, and under a URL key anything but a URL is read.
  const one = (key, value) => copyLedger([`<head>${meta(key, value)}</head>`]);
  assert.deepEqual(one('og:description', 'https://khuyen-mai.example/mien-phi'), ['og:description: https://khuyen-mai.example/mien-phi']);
  assert.deepEqual(one('og:image', SHOWROOM), [`og:image: ${SHOWROOM}`]);
  assert.deepEqual(one('og:image:secure_url', 'https://content.pancake.vn/a.jpg'), []);
  assert.deepEqual(one('twitter:image', 'https://content.pancake.vn/a.jpg'), []);
});

test('every value of a JSON-LD block is copy, prefixed with its key path; only a URL under a URL key is not', () => {
  const block = (data, template) => `<script type="application/ld+json"${template ? ` data-copy-template='${JSON.stringify(template)}'` : ''}>${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
  const product = (name, price) => ({
    '@context': 'https://schema.org', '@type': 'Product', name, image: ['https://content.pancake.vn/a.jpg'], description: `${name} giá từ ${price} đ. Gọi 0799 169 486.`,
    offers: { '@type': 'Offer', price: Number(price.replace(/\./g, '')), priceCurrency: 'VND', url: 'https://www.noithatminhphuc.com/san-pham/ghe-cafe/ghe-cnc/' },
  });
  assert.deepEqual(copyLedger([block(product('Ghế <CNC>', '130.000'))]), [
    'jsonld: Product.description: Ghế <CNC> giá từ 130.000 đ. Gọi 0799 169 486.', 'jsonld: Product.name: Ghế <CNC>', 'jsonld: Product.offers.@type: Offer', 'jsonld: Product.offers.price: 130000', 'jsonld: Product.offers.priceCurrency: VND',
  ]);
  const template = { ...product('[catalog]', '0'), description: '[catalog] giá từ [catalog] đ. Gọi 0799 169 486.', offers: { ...product('x', '0').offers, price: '[catalog]' } };
  const want = ['jsonld: Product.description: [catalog] giá từ [catalog] đ. Gọi 0799 169 486.', 'jsonld: Product.offers.@type: Offer', 'jsonld: Product.offers.priceCurrency: VND'];
  assert.deepEqual(copyLedger([block(product('Ghế CNC', '130.000'), template)]), want);
  assert.deepEqual(copyLedger([block(product('Ghế 0799', '169.000'), template)]), want);
  // A key added to the block (a made-up rating) is a new line, whatever the template says.
  const rated = { ...product('Ghế CNC', '130.000'), aggregateRating: { '@type': 'AggregateRating', ratingValue: 5, reviewCount: 120 } };
  assert.deepEqual(diffLedger(want, copyLedger([block(rated, template)])).added, ['jsonld: Product.aggregateRating.@type: AggregateRating', 'jsonld: Product.aggregateRating.ratingValue: 5', 'jsonld: Product.aggregateRating.reviewCount: 120']);
  // A sentence added to a templated value does not fit the template: the value is read as it is.
  const extended = { ...product('Ghế CNC', '130.000'), description: `Ghế CNC giá từ 130.000 đ. Gọi 0799 169 486. ${SHOWROOM}` };
  assert.ok(copyLedger([block(extended, template)]).includes(`jsonld: Product.description: ${extended.description}`));
  // Arrays add [] to the path; @graph members keep their own @type out of the path.
  const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Trang chủ', item: 'https://www.noithatminhphuc.com/' }] };
  assert.deepEqual(copyLedger([block(crumbs)]), ['jsonld: BreadcrumbList.itemListElement[].@type: ListItem', 'jsonld: BreadcrumbList.itemListElement[].name: Trang chủ', 'jsonld: BreadcrumbList.itemListElement[].position: 1']);
  assert.deepEqual(copyLedger([block({ '@context': 'https://schema.org', '@graph': [{ '@type': 'Organization', telephone: '+84799169486' }] })]), ['jsonld: @graph[].@type: Organization', 'jsonld: @graph[].telephone: +84799169486']);
  // A URL is left out by its key only (url, image, logo, item, @id, sameAs, ...).
  const org = (extra) => copyLedger([block({ '@context': 'https://schema.org', '@type': 'Organization', ...extra })]);
  assert.deepEqual(org({ url: 'https://www.noithatminhphuc.com/', logo: { '@type': 'ImageObject', url: 'https://x.example/l.png' }, sameAs: ['https://zalo.me/0799169486'] }), ['jsonld: Organization.logo.@type: ImageObject']);
  assert.deepEqual(org({ slogan: 'https://khuyen-mai.example/mien-phi' }), ['jsonld: Organization.slogan: https://khuyen-mai.example/mien-phi']);
  assert.deepEqual(org({ url: SHOWROOM }), [`jsonld: Organization.url: ${SHOWROOM}`]);
});

test('whitespace and inline nesting never make two ledger lines for the same text', (t) => {
  fc.assert(fc.property(arbPage, fc.array(arbSpace, { minLength: 1, maxLength: 8 }), (page, spaces) => {
    let k = 0;
    const space = () => spaces[k++ % spaces.length];
    assert.deepEqual(copyLedger([render(page, { space })]), copyLedger([render(page)]));
  }), propertyOptions(t));
  fc.assert(fc.property(arbWords, fc.nat(), fc.constantFrom('span', 'strong', 'em', 'a'), (words, cut, tag) => {
    const i = cut % (words.length + 1);
    const plain = `<p>${words.join(' ')}</p>`;
    const nested = `<p>${words.slice(0, i).join(' ')} <${tag}><span>${words.slice(i).join(' ')}</span></${tag}></p>`;
    assert.deepEqual(copyLedger([nested]), copyLedger([plain]));
  }), propertyOptions(t));
  assert.deepEqual(copyLedger(['<p>Bàn  ghế&nbsp;cafe</p>', '<p>\n  Bàn ghế\tcafe </p>', '<p>Ba\u0300n gh\u00ea\u0301 cafe</p>']), ['Bàn ghế cafe']);
});

// Every attribute of every element in the body is copy unless it is one of the technical ones
// (TECHNICAL_ATTRIBUTES: a URL, a keyword, a number, a style or script hook): its line is
// `<name>: <value>` (`title-attr: ` for title). A form placeholder, the product the quote dialog
// shows (data-quote-product, put in the dialog by its script), any data-* the scripts may show.
test('every attribute is copy unless it is a technical one: placeholder, data-*, the label of an input button', (t) => {
  const CLAIM = 'Giao hàng miễn phí toàn quốc.';
  const { TECHNICAL_ATTRIBUTES } = copyLedgerModule;
  assert.deepEqual(copyLedger([`<form><label>Họ và tên <input type="text" name="name" placeholder="${CLAIM}"></label><textarea placeholder="Màu, kiểu quán"></textarea></form>`]), ['Họ và tên', `placeholder: ${CLAIM}`, 'placeholder: Màu, kiểu quán']);
  assert.deepEqual(copyLedger([`<button type="button" class="btn" data-quote-open data-quote-product="${CLAIM}">Nhận báo giá</button>`]), ['Nhận báo giá', `data-quote-product: ${CLAIM}`]);
  // A catalog value in an attribute is marked like alt: data-copy-template-<name>.
  assert.deepEqual(copyLedger(['<button data-quote-product="Ghế CNC" data-copy-template-data-quote-product="[catalog]">Nhận báo giá</button><div data-price="130000" data-copy-template-data-price="[catalog]"></div>']), ['Nhận báo giá']);
  // value: the label of an input button and the text of a text field are shown; a hidden field is
  // sent with the form, a checkbox or radio value is the key the form sends (its label is shown).
  const inputs = ['submit', 'button', 'reset', 'text'].map((type) => `<input type="${type}" value="${type} ${CLAIM}">`).join('') + `<input value="untyped ${CLAIM}">`
    + ['hidden', 'checkbox', 'radio'].map((type) => `<input type="${type}" value="${CLAIM}">`).join('') + `<select><option value="${CLAIM}">TP. Hồ Chí Minh</option></select><button value="${CLAIM}">Gửi</button>`;
  assert.deepEqual(copyLedger([inputs]), ['Gửi', 'TP. Hồ Chí Minh', ...['button', 'reset', 'submit', 'text', 'untyped'].map((v) => `value: ${v} ${CLAIM}`)]);
  // Technical attributes say nothing, whatever they hold; the text beside them is read. A flag
  // (data-astro-cid-*, data-catalog, data-option-label) holds nothing.
  const technical = `<a href="https://x.example/${CLAIM}" class="${CLAIM}" id="a" rel="noopener" target="_blank" aria-hidden="true" data-astro-cid-x>Liên hệ</a>`
    + `<img src="https://x.example/a.jpg" srcset="a.jpg 1x" width="10" height="10" loading="lazy" alt="Logo"><svg viewBox="0 0 24 24" fill="none"><path d="M4 12h16"></path></svg>`
    + `<button data-gallery-thumb="https://content.pancake.vn/a.jpg" aria-pressed="false" aria-controls="m" tabindex="-1">Ảnh</button><p data-catalog="true">x</p><td data-catalog data-option-label>y</td>`;
  assert.deepEqual(copyLedger([technical]), ['alt: Logo', 'Liên hệ', 'Ảnh'].sort(compareCodePoints));
  // A key left out by its value only says what it holds when it holds something else.
  assert.deepEqual(copyLedger([`<a data-astro-cid-x="${CLAIM}" data-catalog="${CLAIM} 1" data-gallery-thumb="${CLAIM} 2">x</a>`]), [`data-astro-cid-x: ${CLAIM}`, `data-catalog: ${CLAIM} 1`, `data-gallery-thumb: ${CLAIM} 2`]);
  assert.ok(TECHNICAL_ATTRIBUTES.has('class') && !TECHNICAL_ATTRIBUTES.has('placeholder') && !TECHNICAL_ATTRIBUTES.has('data-quote-product'));
  // Any attribute that is not technical, with any name, on any element (a script, a stylesheet, a
  // meta and a link too), inside data-catalog too: a new line.
  const arbName = fc.oneof(fc.constantFrom('placeholder', 'label', 'aria-description', 'aria-valuetext', 'data-quote-product', 'data-tooltip', 'data-message'),
    fc.stringMatching(/^[a-z][a-z0-9]{0,8}(-[a-z0-9]{1,6}){0,2}$/u).map((s) => `data-${s}`)).filter((n) => !n.startsWith('data-copy-template') && !TECHNICAL_ATTRIBUTES.has(n));
  const arbNovel = fc.tuple(arbWords, fc.nat(1e9)).map(([ws, n]) => `${ws.join(' ')} §${n}`);
  const VOID = new Set(['input', 'meta', 'link']);
  fc.assert(fc.property(arbPage, arbNovel, arbName, fc.constantFrom('div', 'button', 'span', 'input', 'li', 'script', 'style', 'meta', 'link'), fc.boolean(), (page, value, name, tag, inCatalog) => {
    const before = render(page);
    const el = VOID.has(tag) ? `<${tag} ${name}="${value}">` : `<${tag} ${name}="${value}"></${tag}>`;
    const after = before.replace('<body>', () => `<body>${inCatalog ? `<span data-catalog>${el}</span>` : el}`);
    assert.deepEqual(diffLedger(copyLedger([before]), copyLedger([after])).added, [`${name}: ${value.normalize('NFC')}`]);
  }), propertyOptions(t, { examples: [
    [[{ tag: 'p', catalog: false, runs: [{ kind: 'text', words: ['Bàn'] }], children: [] }], CLAIM, 'data-quote-product', 'button', false],
    [[{ tag: 'p', catalog: false, runs: [{ kind: 'text', words: ['Bàn'] }], children: [] }], '$$ $& §0', 'placeholder', 'div', false],
    [[{ tag: 'p', catalog: false, runs: [{ kind: 'text', words: ['Bàn'] }], children: [] }], CLAIM, 'data-message', 'script', false],
    [[{ tag: 'p', catalog: false, runs: [{ kind: 'text', words: ['Bàn'] }], children: [] }], CLAIM, 'data-x', 'style', false],
    [[{ tag: 'p', catalog: false, runs: [{ kind: 'text', words: ['Bàn'] }], children: [] }], CLAIM, 'data-x', 'meta', false],
  ] }));
});

// No element and no attribute is left out whole: a style attribute is CSS, read like a stylesheet;
// a script, a stylesheet and a meta have their attributes read like any other element (only their
// technical keys aside, and a meta's content, read as `meta <name>: `).
test('the strings of a style attribute are copy, as in a stylesheet', () => {
  const CLAIM = 'Giao hàng miễn phí toàn quốc.';
  // A custom property in a style attribute, shown by content: var(--m).
  assert.deepEqual(copyLedger([`<p style="--m:'${CLAIM}';color:red">Liên hệ</p><style>p:after{content:var(--m)}</style>`]), ['Liên hệ', `style: ${CLAIM}`]);
  assert.deepEqual(copyLedger([`<p style='content:"${CLAIM}"'>x</p>`]), [`style: ${CLAIM}`, 'x']);
  // Its code, a font name and a url() say nothing.
  assert.deepEqual(copyLedger([`<p style="font-family:'Be Vietnam Pro',sans-serif;background:url('a b.png');aspect-ratio:4/3">x</p>`]), ['x']);
});

test('the attributes of a script, a stylesheet and a meta are copy but their technical keys', () => {
  const CLAIM = 'Giao hàng miễn phí toàn quốc.';
  // A script passes copy to its code through data-*: <script data-message> ... dataset.message.
  assert.deepEqual(copyLedger([`<script data-message="${CLAIM}">document.currentScript && alert(document.currentScript.dataset.message)</script>`]), [`data-message: ${CLAIM}`]);
  assert.deepEqual(copyLedger([`<style data-x="${CLAIM}">p{}</style><meta data-x="${CLAIM} 2">`]), [`data-x: ${CLAIM}`, `data-x: ${CLAIM} 2`]);
  // Their technical keys say nothing; a meta's content is read once, under its name (an http-equiv
  // meta is a pragma to the browser, never shown).
  const head = '<head><meta charset="utf-8"><meta http-equiv="x-ua-compatible" content="ie=edge"><meta name="description" content="Mô tả"><meta property="og:title" content="Tiêu đề">'
    + '<script type="module" src="/_astro/a.js" async crossorigin nonce="n" integrity="sha384-x"></script><style media="print" nonce="n">p{}</style></head>';
  assert.deepEqual(pageCopyLines(head, { asset: () => '' }), ['meta description: Mô tả', 'og:title: Tiêu đề']);
});

test('the value of a datalist option is shown, that of a select option is not', () => {
  const CLAIM = 'Giao hàng miễn phí toàn quốc.';
  // The browser lists a datalist's option values under the input; a select sends its value.
  assert.deepEqual(copyLedger([`<input list="x"><datalist id="x"><option value="${CLAIM}"></option></datalist><select><option value="k">TP. Hồ Chí Minh</option></select>`]), ['TP. Hồ Chí Minh', `value: ${CLAIM}`]);
});

test('a CSS string that looks like a comment is a string; a comment that holds quotes is a comment', () => {
  const CLAIM = 'Giao hàng miễn phí toàn quốc.';
  assert.deepEqual(copyLedger([`<style>p:after{content:'/* ${CLAIM} */'}</style>`]), [`css: /* ${CLAIM} */`]);
  assert.deepEqual(copyLedger([`<style>/* it's a "comment" */ p:after{content:"A"} /* "B" */</style>`]), ['css: A']);
  assert.deepEqual(copyLedger([`<p style="/* 'x' */ --m:'A'">y</p>`]), ['style: A', 'y']);
});

test('a script or a stylesheet of the page\'s own origin is read whatever its URL form', () => {
  const assets = { '/san-pham/a.js': 'f("Gọi ngay")', '/_astro/b.css': 'p:after{content:"Có show room."}', '/c.js': 'f("C")' };
  const page = '<head><script src="./a.js"></script><link rel="stylesheet" href="https://www.noithatminhphuc.com/_astro/b.css"><script src="../c.js?v=1"></script>'
    + '<script src="https://cdn.example/x.js"></script><script src="//cdn.example/y.js"></script></head>';
  const asked = [];
  const asset = (href) => (asked.push(href), assets[href.split('?')[0]]);
  assert.deepEqual(pageCopyLines(page, { asset, url: 'https://www.noithatminhphuc.com/san-pham/' }), ['css: Có show room.', 'script: C', 'script: Gọi ngay']);
  assert.deepEqual(asked.sort(), ['/_astro/b.css', '/c.js?v=1', '/san-pham/a.js']);
  // A relative URL without the page's URL cannot be resolved: the read fails.
  assert.throws(() => pageCopyLines('<script src="a.js"></script>', { asset }), /pass \{ url \}/u);
});

// What a script may show (textContent, a validation message) is in its strings; what a style may
// show is in its strings (content: "…"). Their code is not copy. noscript, template and svg text
// is shown (without JavaScript, when a script clones the template, as a drawing or a tooltip).
test('noscript, template and svg text are copy; of a script or a style only the strings are', () => {
  const html = '<body><script>var a = "Có show room."; el.textContent = `Gọi ${n} ngay`; if (/x"y/.test(s)) f(\'click\')</script><style>p{}</style><noscript>x</noscript><template><p>y</p></template><svg><text>z</text></svg><div class="row"><span>noithatminhphuc.com</span></div></body>';
  assert.deepEqual(copyLedger([html]), ['noithatminhphuc.com', 'script: Có show room.', 'script: Gọi', 'script: click', 'script: ngay', 'x', 'y', 'z'].sort(compareCodePoints));
  assert.deepEqual(pageCopyLines(html), copyLedger([html]));
  // A JSON-LD block is read as JSON-LD, not as a script.
  assert.deepEqual(copyLedger(['<script type="application/ld+json">{"@type":"Thing","name":"A"}</script>']), ['jsonld: Thing.name: A']);
  // CSS: the strings of a declaration are copy (content, quotes, a custom property a content may
  // use), except those that name a font or a @property syntax; selectors, url() and comments are not.
  const css = '/* "Có show room." */ @charset "UTF-8"; [data-x="y"]::before{content:"Giao hàng miễn phí";--tw-content:\'Hỗ trợ 24/7\'} .q{quotes:"«" "»"} body{font-family:"Be Vietnam Pro",sans-serif;background:url("a b.png")} @property --x{syntax:"*";inherits:false} :root{--font-sans:"Be Vietnam Pro"}';
  assert.deepEqual(copyLedger([`<head><style>${css}</style></head>`]), ['css: Giao hàng miễn phí', 'css: Hỗ trợ 24/7', 'css: «', 'css: »']);
  // A script or a stylesheet the page loads from its own origin is read through `asset`; one from
  // another origin is not ours; a same-origin one that cannot be read fails the read.
  const page = '<head><link rel="stylesheet" href="/_astro/a.css"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=X"><script type="module" src="/_astro/a.js"></script></head><body></body>';
  const assets = { '/_astro/a.css': '.a::after{content:"Có show room."}', '/_astro/a.js': 'document.title="Gọi ngay"' };
  assert.deepEqual(pageCopyLines(page, { asset: (href) => assets[href] }), ['css: Có show room.', 'script: Gọi ngay']);
  assert.throws(() => pageCopyLines(page, { asset: () => undefined }), /\/_astro\/a\.(css|js) from its own origin/u);
  assert.throws(() => pageCopyLines(page), /pass \{ asset \}/u);
});

// The page side (src/lib/copy-text.ts) writes the templates this module reads.
test('copyText, copyAttribute and jsonLdTemplate write templates the ledger reads', (t) => {
  assert.equal(copyTextModule.CATALOG_PLACEHOLDER, CATALOG_PLACEHOLDER);
  assert.equal(copyTextModule.BUILD_YEAR_PLACEHOLDER, BUILD_YEAR_PLACEHOLDER);
  const { catalog, copyAttribute, copyText, jsonLdTemplate, templateOf } = copyTextModule;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const attrs = (record) => Object.entries(record).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
  const page = (title, count, price) => {
    const intro = copyText`Ghế cafe: ${catalog(count)} mẫu, giá từ ${catalog(price)}. Gọi 0799 169 486.`;
    const ld = { '@context': 'https://schema.org', '@type': 'Product', name: catalog(title), description: intro, offers: { '@type': 'Offer', price: catalog(count * 1000) } };
    return `<html><head><script type="application/ld+json" data-copy-template="${esc(jsonLdTemplate(ld))}">${JSON.stringify(ld)}</script></head>`
      + `<body><p data-copy-template="${esc(templateOf(intro))}">${esc(String(intro))}</p><img${attrs(copyAttribute('alt', copyText`${catalog(title)} - ảnh ${catalog(2)}`))}></body></html>`;
  };
  const want = ['Ghế cafe: [catalog] mẫu, giá từ [catalog]. Gọi 0799 169 486.', 'alt: [catalog] - ảnh [catalog]', 'jsonld: Product.description: Ghế cafe: [catalog] mẫu, giá từ [catalog]. Gọi 0799 169 486.', 'jsonld: Product.offers.@type: Offer'];
  fc.assert(fc.property(arbWords, fc.integer({ min: 0, max: 9999 }), arbWords, (title, count, price) => {
    assert.deepEqual(copyLedger([page(title.join(' '), count, `${price.join(' ')} đ`)]), want);
  }), propertyOptions(t, { examples: [[['Ghế', '0799'], 169, ['486']]] }));
  // JSON keeps the values: a marked price stays a number.
  assert.equal(JSON.stringify({ price: catalog(130000) }), '{"price":130000}');
  assert.equal(templateOf('Không có giá trị'), undefined);
  assert.deepEqual(copyAttribute('alt', 'Logo'), { alt: 'Logo' });
  // Any attribute: a catalog value a script shows (the quote dialog's product) is marked the same way.
  assert.deepEqual(copyAttribute('data-quote-product', catalog('Ghế CNC')), { 'data-quote-product': 'Ghế CNC', 'data-copy-template-data-quote-product': '[catalog]' });
  assert.deepEqual(copyLedger([`<button${attrs(copyAttribute('data-quote-product', catalog('Ghế CNC')))}>Nhận báo giá</button>`]), ['Nhận báo giá']);
});
