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
    const { added } = diffLedger(copyLedger([FOOTER]), copyLedger([FOOTER.replace('</footer>', `${add}</footer>`)]));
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
  const { added } = diffLedger(copyLedger([html('Ghế cafe', '21', 'Bấm')]), copyLedger([html('Ghế cafe', '21', 'Bấm').replace('Bấm</p>', `Bấm. ${SHOWROOM}</p>`)]));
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
  assert.deepEqual(copyLedger([html]), ['TP.HCM', 'alt: Ghế mẫu A', 'aria-label: Đóng', 'title-attr: Thành phố Hồ Chí Minh']);
  // Marked by position: a gallery thumbnail "Ghế CNC - ảnh 2" reads "[catalog] - ảnh [catalog]";
  // an alt that is only a model title says nothing and is left out.
  assert.deepEqual(copyLedger(['<img alt="Ghế CNC - ảnh 2" data-copy-template-alt="[catalog] - ảnh [catalog]"><img alt="Ghế CNC" data-copy-template-alt="[catalog]">']), ['alt: [catalog] - ảnh [catalog]']);
  assert.deepEqual(copyLedger(['<img alt="Ghế CNC. Có show room." data-copy-template-alt="[catalog].">']), ['alt: [catalog].'], 'what a marked value may hold is checked on the build (tests/dist/copy-ledger.test.mjs)');
  // Any attribute text added anywhere, inside a data-catalog element too, is a new line.
  const arbNovel = fc.tuple(arbWords, fc.nat(1e9)).map(([ws, n]) => `${ws.join(' ')} §${n}`);
  fc.assert(fc.property(arbPage, arbNovel, fc.constantFrom(['alt', 'img'], ['aria-label', 'nav'], ['title', 'span']), fc.boolean(), (page, value, [attr, tag], inCatalog) => {
    const before = render(page);
    const el = tag === 'img' ? `<img ${attr}="${value}">` : `<${tag} ${attr}="${value}"></${tag}>`;
    const after = before.replace('<body>', `<body>${inCatalog ? `<span data-catalog>${el}</span>` : el}`);
    const { added } = diffLedger(copyLedger([before]), copyLedger([after]));
    assert.deepEqual(added, [`${attr === 'title' ? 'title-attr' : attr}: ${value.normalize('NFC')}`]);
  }), propertyOptions(t));
});

test('the page title, meta title and description, og:* and twitter:* meta are copy; a value that is one URL is not', () => {
  const meta = (key, value, attr = 'property') => `<meta ${attr}="${key}" content="${value}">`;
  const title = 'Ghế cafe | Nội Thất Minh Phúc';
  const description = 'Ghế cafe Minh Phúc. Hotline 0799 169 486.';
  const html = `<html><head><title>${title}</title>${meta('title', title, 'name')}${meta('description', description, 'name')}${meta('generator', 'Astro v5.16.6', 'name')}${meta('viewport', 'width=device-width', 'name')}`
    + `${meta('og:type', 'website')}${meta('og:url', 'https://www.noithatminhphuc.com/san-pham/')}${meta('og:title', title)}${meta('og:description', description)}${meta('og:image', 'https://www.noithatminhphuc.com/images/logo.png')}${meta('og:locale', 'vi_VN')}`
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
});

test('every value of a JSON-LD block is copy, prefixed with its key path; a value that is one URL is not', () => {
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

test('script, style, noscript, template and svg text is not visible copy', () => {
  const html = '<body><script>var a = "Có show room."</script><style>p{}</style><noscript>x</noscript><template><p>y</p></template><svg><text>z</text></svg><div class="row"><span>noithatminhphuc.com</span></div></body>';
  assert.deepEqual(copyLedger([html]), ['noithatminhphuc.com']);
  assert.deepEqual(pageCopyLines(html), copyLedger([html]));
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
});
