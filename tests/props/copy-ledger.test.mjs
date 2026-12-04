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
import { CATALOG_PLACEHOLDER, compareCodePoints, copyLedger, diffLedger, formatLedger, pageCopyLines, parseLedger } from '../helpers/copy-ledger.mjs';
import { propertyOptions } from '../helpers/fast-check-options.mjs';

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
  const head = (attr) => `<html><head><title${attr}>Ghế CNC | Nội Thất Minh Phúc</title><meta name="description"${attr} content="Ghế CNC giá từ 130.000 đ"></head><body></body></html>`;
  assert.deepEqual(copyLedger([head(' data-catalog')]), []);
  assert.deepEqual(copyLedger([head('')]), ['meta description: Ghế CNC giá từ 130.000 đ', 'title: Ghế CNC | Nội Thất Minh Phúc']);
});

// A catalog value inside running text is marked on the element (data-catalog-value), not wrapped
// in a span: the category intro "Ghế cafe cho quán …: 21 mẫu, giá từ 95.000 đ. Bấm …".
test('a value marked data-catalog-value never changes the ledger; the text around it does', (t) => {
  const arbProse = fc.array(arbWord.filter((w) => !/\d/u.test(w)), { minLength: 1, maxLength: 5 }).map((ws) => ws.join(' '));
  const arbValue = fc.oneof(
    fc.integer({ min: 0, max: 999 }).map(String),
    fc.tuple(fc.integer({ min: 1, max: 99 }), fc.integer({ min: 1, max: 9999 })).map(([n, k]) => `${n} mẫu, giá từ ${new Intl.NumberFormat('vi-VN').format(k * 1000)} đ`),
  );
  const html = (before, value, after) => `<p class="x" data-catalog-value="${value}">${before}: ${value}. ${after}</p>`;
  fc.assert(fc.property(arbProse, arbProse, arbValue, arbValue, (before, after, v1, v2) => {
    const lines = copyLedger([html(before, v1, after)]);
    assert.deepEqual(copyLedger([html(before, v2, after)]), lines);
    assert.deepEqual(lines, [`${before}: ${CATALOG_PLACEHOLDER}. ${after}`.normalize('NFC')]);
  }), propertyOptions(t, { examples: [['Ghế cafe cho quán cafe, trà sữa, quán vỉa hè', 'Bấm “Nhận báo giá”', '21 mẫu, giá từ 95.000 đ', '22 mẫu, giá từ 90.000 đ']] }));
  const { added } = diffLedger(copyLedger([html('Ghế cafe', '21', 'Bấm')]), copyLedger([html('Ghế cafe', '21', `Bấm. ${SHOWROOM}`)]));
  assert.ok(added.some((l) => l.includes(SHOWROOM)), 'a sentence beside the value is still read');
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

test('script, style, noscript, template and svg are not visible copy; the build year is a placeholder', () => {
  const html = (year) => `<body><script>var a = "Có show room."</script><style>p{}</style><noscript>x</noscript><template><p>y</p></template><svg><text>z</text></svg><div class="row"><span data-build-year="${year}">© ${year} Nội Thất Minh Phúc</span> <span>noithatminhphuc.com</span></div></body>`;
  assert.deepEqual(copyLedger([html(2026)]), ['noithatminhphuc.com', '© [năm build] Nội Thất Minh Phúc']);
  assert.deepEqual(copyLedger([html(2027)]), copyLedger([html(2026)]));
  assert.deepEqual(pageCopyLines(html(2026)), copyLedger([html(2026)]));
});
