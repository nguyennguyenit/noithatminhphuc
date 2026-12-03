// findFabricated across block boundaries (tests/helpers/fabricated-content.mjs, roles 1 and 2):
// a claim whose words sit in two adjacent blocks is caught (matching runs on every unit joined with
// one space), and an allowlist sentence next to an unfinished fragment of another block is not exempt.
// That the ae75f8a matcher let these through: tests/legacy-leaks.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'node-html-parser';
import { FABRICATED_PATTERNS, PLACEHOLDER, POLICY_ALLOWED_SENTENCES, findFabricated, scannedText } from './helpers/fabricated-content.mjs';
import { POLICY_ROUTES } from './helpers/policy-routes.mjs';
import { checkContent } from './helpers/policy-checker.mjs';
import { readableSources } from './dist/dist-helpers.mjs';
import { BLOCK_PAIRS, BLOCK_SEPARATORS, NON_BLOCK_JOINS, PREFIXES } from './fixtures/sentence-separators.mjs';

const W = 'Bảo hành 1 năm.';
const caughtBy = (input, re) => findFabricated(input).some((m) => re.test(m));
const show = (s) => JSON.stringify(s);
/** The two elements of a BLOCK_PAIRS entry (`</a><b>`), or null for `<hr>`. */
const pairElements = (name) => name.match(/^<\/(\w+)><(\w+)>$/)?.slice(1) ?? null;

// ---------------------------------------------------------------- regressions
// Reported leaks (Tiên) and the same claims cut by other block boundaries.
const SPLIT_CLAIMS = [
  ['<p>Miễn</p><p>phí</p>', ['Miễn phí']],
  ['<td>Miễn</td><td>phí</td>', ['Miễn phí']],
  ['<li>Gỗ</li><li>thật</li>', ['Gỗ thật']],
  ['<p>Hết</p><p>hàng</p>', ['Hết hàng']],
  ['<div>Giao hàng miễn</div><div>phí</div>', ['miễn phí']],
  ['<p>Trọn</p><p>đời</p>', ['Trọn đời']],
  ['<p>Bắc</p><p>Âu</p>', ['Bắc Âu']],
  ['Miễn<br>phí', ['Miễn phí']],
  ['<div>Miễn</div>\n<div>phí</div>', ['Miễn phí']],
  ['<ul><li>Gỗ</li><li>tự nhiên</li></ul>', ['Gỗ tự nhiên']],
  ['<table><tr><td>Còn</td></tr><tr><td>hàng</td></tr></table>', ['Còn hàng']],
  ['<table><tr><th>Tồn</th><td>kho</td></tr></table>', ['Tồn kho']],
  ['<dl><dt>Lắp đặt</dt><dd>tận nơi</dd></dl>', ['Lắp đặt tận nơi']],
  ['<h2>Chuyên</h2><p>gia tư vấn</p>', ['Chuyên gia']],
  ['<section>Giao toàn</section><section>quốc</section>', ['toàn quốc']],
  ['<blockquote>Đánh giá từ</blockquote><p>khách hàng</p>', ['Đánh giá từ khách hàng']],
  ['<figure><figcaption>Phong cách Bắc</figcaption>Âu</figure>', ['Bắc Âu']],
  ['<p>Tư vấn 24</p><hr><p>/ 7</p>', ['24 / 7']],
  ['<p>Mở cửa T2</p><p>- CN</p>', ['T2 - CN']],
  ['<p>10 năm</p><p>kinh nghiệm</p>', ['10 năm kinh nghiệm']],
  ['<article><p>Bảo hành</p><p>5 năm</p></article>', ['Bảo hành 5 năm']],
];

test('a claim cut by a block boundary is caught', () => {
  for (const [html, want] of SPLIT_CLAIMS) assert.deepEqual(findFabricated(html), want, show(html));
});

// The allowlist sentence next to a qualifier in a block of its own, before or after it.
const EXEMPTION_LOST = [
  '<p>Không</p><p>Bảo hành 1 năm.</p>',
  '<li>Không</li><li>Bảo hành 1 năm.</li>',
  '<td>Chưa</td><td>Bảo hành 1 năm.</td>',
  '<p>Hết</p><p>Bảo hành 1 năm.</p>',
  '<div>Không</div>\n<div>Bảo hành 1 năm.</div>',
  '<p>Bảo hành 1 năm.</p><p>không</p>',
  '<li>Bảo hành 1 năm.</li><li>chưa</li>',
  '<td>Bảo hành 1 năm.</td><td>hết</td>',
  'Không<p>Bảo hành 1 năm.</p>',
  '<p>Bảo hành 1 năm.</p>không',
  '<p>Không</p><hr><p>Bảo hành 1 năm.</p>',
  '<article><p>Không</p><p>Bảo hành 1 năm.</p></article>',
  '<p>Không:</p><p>Bảo hành 1 năm.</p>',
  '<p>Không</p><p>Bảo hành 1 năm</p>',
  '<p>Không</p><p>Bảo hành 1 năm. Đổi mới trong 7 ngày.</p>',
  // Headings and header cells are fragments too (no heading pass), before or after the sentence.
  '<h2>Không</h2><p>Bảo hành 1 năm.</p>',
  '<div><h2>Không</h2></div><p>Bảo hành 1 năm.</p>',
  '<table><tr><th>Không</th><td>Bảo hành 1 năm.</td></tr></table>',
  '<dl><dt>Không</dt><dd>Bảo hành 1 năm.</dd></dl>',
  '<details><summary>Không</summary><p>Bảo hành 1 năm.</p></details>',
  '<table><caption>Không</caption><tr><td>Bảo hành 1 năm.</td></tr></table>',
  '<fieldset><legend>Không</legend><p>Bảo hành 1 năm.</p></fieldset>',
  '<figure><figcaption>Không</figcaption><p>Bảo hành 1 năm.</p></figure>',
  '<h2><em>Không</em></h2><p>Bảo hành 1 năm.</p>',
  '<p>Bảo hành 1 năm.</p><h2>không</h2>',
  '<p>Hàng lắp sẵn.</p><h2>Không</h2><p>Bảo hành 1 năm.</p>',
  '<h2>Chính sách</h2><h2>Không</h2><p>Bảo hành 1 năm.</p>',
  '<p><summary>Không</summary></p><p>Bảo hành 1 năm.</p>',
  '<legend>Không</legend><p>Bảo hành 1 năm.</p>',
  '<div><dt>Không</dt></div><p>Bảo hành 1 năm.</p>',
  '<caption>Không</caption><p>Bảo hành 1 năm.</p>',
  '<th>Không</th> Bảo hành 1 năm.',
  // A known structural string is not a pass for a different heading.
  '<h1>Chính sách bảo hành</h1><h2>Không</h2><p>Bảo hành 1 năm.</p>',
];

test('an allowlist sentence next to an unfinished fragment of another block is not exempt', () => {
  for (const html of EXEMPTION_LOST) assert.deepEqual(findFabricated(html), ['Bảo hành 1 năm'], show(html));
});

// Every ordered pair of BLOCK_ELEMENTS (and <hr>), qualifier in one block and the allowlist sentence
// in the other, both orders: caught whatever the elements, headings and header cells included.
test('property: a qualifier and the allowlist sentence in any two adjacent blocks', () => {
  let caught = 0;
  for (const prefix of PREFIXES) {
    for (const [name, join] of Object.entries(BLOCK_SEPARATORS)) {
      assert.deepEqual(findFabricated(join(prefix, W)), ['Bảo hành 1 năm'], `${name} ${prefix}`);
    }
    for (const [name, pair] of Object.entries(BLOCK_PAIRS)) {
      for (const html of [pair(prefix, W), pair(W, prefix.toLowerCase())]) {
        assert.deepEqual(findFabricated(html), ['Bảo hành 1 năm'], show(html));
        caught++;
      }
    }
  }
  assert.ok(caught === PREFIXES.length * Object.keys(BLOCK_PAIRS).length * 2, `positive control: ${caught} pairs caught`);
});

// ---------------------------------------------------------------- property over every pattern
// A text each pattern matches, with at least one space to cut it at. Adding a pattern without a
// sample here turns the coverage test red.
const PATTERN_SAMPLES = new Map([
  [/bảo hành\s*\d+\s*năm/iu.source, 'Bảo hành 5 năm'],
  [/trọn đời/iu.source, 'Bảo trì trọn đời'],
  [/miễn phí/iu.source, 'Giao hàng miễn phí'],
  [/gỗ (thật|tự nhiên)/iu.source, 'Gỗ tự nhiên'],
  [/\d+\s*năm kinh nghiệm/iu.source, '10 năm kinh nghiệm'],
  [/24\s*\/\s*7/iu.source, 'Tư vấn 24 / 7'],
  [/bắc âu|scandinav/iu.source, 'Phong cách Bắc Âu'],
  [/hàng nghìn khách|khách hàng (đã )?(tin tưởng|hài lòng)|đánh giá từ khách hàng/iu.source, 'Khách hàng đã tin tưởng'],
  [/toàn quốc/iu.source, 'Giao toàn quốc'],
  [/lắp đặt tận nơi/iu.source, 'Lắp đặt tận nơi'],
  [/chuyên gia/iu.source, 'Chuyên gia tư vấn'],
  [/Eames|Coffee Oak|Nordic|Walnut(?![-\w])/iu.source, 'Ghế Coffee Oak'],
  [/Van Phuc City|Hiệp Bình Phước|Vĩnh Lộc B|Đông Anh|Bình Chánh/iu.source, 'Kho Hiệp Bình Phước'],
  [/8:00|21:00|T2 - CN/iu.source, 'Mở cửa T2 - CN'],
  [/hết hàng|còn hàng|tồn kho/iu.source, 'Sản phẩm còn hàng'],
  [/Sao chép/iu.source, 'Ghế Sao chép'],
  [/caming/iu.source, 'Ghế caming'],
]);

test('every pattern has a sample that it matches and that has a space to cut at', () => {
  assert.deepEqual([...PATTERN_SAMPLES.keys()].sort(), FABRICATED_PATTERNS.map((re) => re.source).sort());
  for (const re of FABRICATED_PATTERNS) {
    const sample = PATTERN_SAMPLES.get(re.source);
    assert.ok(re.test(sample) && / /.test(sample), `${re}: ${show(sample)}`);
  }
});

/** The sample cut at each of its spaces: [left, right] with the space removed. */
const cuts = (sample) => [...sample.matchAll(/ /g)].map((m) => [sample.slice(0, m.index), sample.slice(m.index + 1)]);

test('property: every pattern is caught across every block pair and every non-block join', () => {
  let checked = 0;
  for (const re of FABRICATED_PATTERNS) {
    for (const [l, r] of cuts(PATTERN_SAMPLES.get(re.source))) {
      for (const [name, pair] of Object.entries(BLOCK_PAIRS)) {
        const html = pair(l, r);
        assert.ok(caughtBy(html, re), `${re} ${name}: ${show(html)}`);
        checked++;
        const [a, b] = pairElements(name) ?? [];
        if (a !== b) continue; // in context: the same-element pairs and <hr>
        for (const ctx of [`<article>${html}</article>`, `<p>${W}</p>${html}`, `${html}<p>${W}</p>`, `<ul><li>Hàng lắp sẵn.</li></ul>${html}<p>Kho mở cửa 8h–20h.</p>`]) {
          assert.ok(caughtBy(ctx, re), `${re} ${name} in context: ${show(ctx)}`);
        }
      }
      for (const [name, join] of Object.entries(NON_BLOCK_JOINS)) {
        const html = join(l, r);
        for (const ctx of [html, `<article><p>${html}</p></article>`, `<p>${W}</p><p>${html}</p>`, `<p>${html}</p><p>${W}</p>`]) {
          assert.ok(caughtBy(ctx, re), `${re} ${name}: ${show(ctx)}`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked > 20000, `positive control: ${checked} cases`);
});

// ---------------------------------------------------------------- no false positive
test('independent adjacent blocks build no claim', () => {
  for (const html of [
    '<p>Hàng lắp sẵn.</p><p>Bảo hành 1 năm.</p>', '<li>Bảo hành 1 năm.</li><li>Đổi mới trong 7 ngày.</li>',
    '<p>Bảo hành 1 năm.</p><p>Cần hỏi thêm, mời liên hệ Zalo 0799169486.</p>', '<td>Bảo hành 1 năm.</td><td>Hàng lắp sẵn.</td>',
    '<p>Bảo hành 1 năm. 2 &lt; 3</p>', '<p>Liên hệ</p><p>Ghế cafe</p><p>Bàn cafe</p>',
  ]) assert.deepEqual(findFabricated(html), [], show(html));
});

test('two allowlist sentences side by side stay exempt, with or without the full stop', () => {
  const forms = POLICY_ALLOWED_SENTENCES.flatMap((s) => [s, s.replace(/\.$/u, '')]);
  for (const x of forms) {
    for (const y of forms) {
      for (const join of [BLOCK_PAIRS['</p><p>'], BLOCK_PAIRS['</li><li>'], BLOCK_PAIRS['</td><td>'], BLOCK_PAIRS['</div><div>']]) {
        assert.deepEqual(findFabricated(join(x, y)), [], show(join(x, y)));
      }
    }
  }
});

// The exempt unit is replaced by PLACEHOLDER, not removed (role 2): its neighbours stay apart.
test('an exempt unit never glues its neighbours into a claim', () => {
  for (const html of [
    '<p>Toàn.</p><p>Bảo hành 1 năm.</p><p>quốc.</p>', '<p>Còn.</p><ul><li>Bảo hành 1 năm.</li></ul><p>hàng.</p>',
    '<img alt="Miễn."><img alt="Bảo hành 1 năm."><img alt="phí.">',
  ]) {
    assert.deepEqual(findFabricated(html), [], show(html));
    assert.ok(scannedText(html).includes(PLACEHOLDER), `positive control: the unit is exempt in ${show(html)}`);
  }
  // Not exempt here (fragments around it), and still not read as "miễn phí".
  for (const html of ['<p>Miễn</p><p>Bảo hành 1 năm.</p><p>phí</p>', '<h2>Miễn</h2><p>Bảo hành 1 năm.</p><h2>phí</h2>']) {
    assert.deepEqual(findFabricated(html), ['Bảo hành 1 năm'], show(html));
  }
});

// U+FFFC written by an author is a blank (a space), not the placeholder; U+0000 in plain text is a
// control character and a space too (in HTML the parser drops it, as a browser does: "Miễnphí").
// Neither can hide a claim or fake an exempt unit.
test('U+FFFC and U+0000 in copy read as a space', () => {
  for (const [s, want] of [
    ['Miễn\uFFFCphí', ['Miễn phí']], ['Bảo hành 5\uFFFC năm', ['Bảo hành 5 năm']], [[{ text: 'Miễn\u0000phí' }], ['Miễn phí']],
    ['<p>Miễn&#xFFFC;phí</p>', ['Miễn phí']], [[{ text: 'Giao hàng miễn\uFFFCphí' }], ['miễn phí']],
    ['<p>Không\uFFFC</p><p>Bảo hành 1 năm.</p>', ['Bảo hành 1 năm']],
  ]) assert.deepEqual(findFabricated(s), want, show(s));
  assert.ok(!scannedText('<p>Miễn\u0000\uFFFC</p><p>phí</p>').includes(PLACEHOLDER));
});

// Attribute values read in place (sentence-units rule 6) join the words around them.
const IN_PLACE = [
  ['<p><input value="Miễn" readonly> phí</p>', ['Miễn phí']],
  ['<p>Giao hàng <button>miễn</button><input type="submit" value="phí"></p>', ['miễn phí']],
  ['<p>Không <input value="Bảo hành 1 năm." readonly></p>', ['Bảo hành 1 năm']],
  ['<p><input value="Không" readonly> Bảo hành 1 năm.</p>', ['Bảo hành 1 năm']],
  ['<p>Không <img src="x.png" alt="Bảo hành 1 năm."></p>', ['Bảo hành 1 năm']],
  ['<p>Giao hàng <input placeholder="miễn"> phí</p>', ['miễn phí']],
  ['<p>Giao hàng <input type="image" src="x.png" alt="miễn"> phí</p>', ['miễn phí']],
  ['<p>Giao <map><area href="/" alt="toàn"></map> quốc</p>', ['toàn quốc']],
  ['<p><img alt="Không"></p><p>Bảo hành 1 năm.</p>', ['Bảo hành 1 năm']],
];

test('rendered attribute values (img/area alt, input value and placeholder) are read in place', () => {
  for (const [html, want] of IN_PLACE) assert.deepEqual(findFabricated(html), want, show(html));
  // Not rendered: a hidden input, the value of a non-input element.
  assert.deepEqual(findFabricated('<p>Giao hàng miễn<input type="hidden" value="x"> phí</p>'), ['miễn phí']);
  assert.deepEqual(findFabricated('<p>Không <input type="HIDDEN" value="Bảo hành 1 năm."></p>'), []);
  assert.deepEqual(findFabricated('<p>Không <button value="Bảo hành 1 năm.">Gửi.</button></p>'), []);
  // Icons next to the allowlist sentence: an empty alt adds nothing.
  for (const html of [`<p><img src="i.svg" alt=""> ${W}</p>`, `<li><img src="i.svg" alt="">${W}</li>`, `<p>${W} <img alt=""></p>`]) {
    assert.deepEqual(findFabricated(html), [], show(html));
  }
});

// A heading is exempt as a neighbour only when it is a known structural string of a policy route
// (its name, title line or the Zalo line); any other heading is a fragment.
test('structural strings next to the allowlist sentence are not fragments of it; other headings are', () => {
  for (const html of [
    ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].flatMap((h) => [`<${h}>Chính sách bảo hành</${h}><p>${W}</p>`, `<p>${W}</p><${h}>Chính sách giao hàng</${h}>`]),
    `<h1>Chính sách bảo hành</h1> <ul> <li>${W}</li> </ul>`,
    `<h1>CHÍNH SÁCH BẢO HÀNH</h1><p>${W}</p>`,
    `<table><tr><th>Chính sách bảo hành</th><td>${W}</td></tr></table>`,
    `<dl><dt>Chính sách bảo hành</dt><dd>${W}</dd></dl>`,
    `<table><caption>Chính sách bảo hành</caption><tr><td>${W}</td></tr></table>`,
    `<fieldset><legend>Chính sách giao hàng</legend><p>${W}</p></fieldset>`,
    `<details><summary>Chính sách bảo hành</summary><p>${W}</p></details>`,
    `<figure><figcaption>Chính sách bảo hành</figcaption><p>${W}</p></figure>`,
    `<h2>Chính <em>sách</em><br>bảo hành</h2><p>${W}</p>`,
    `<p>Chính sách bảo hành | Nội Thất Minh Phúc</p><p>${W}</p>`,
    `<p>${W}</p><p>Cần hỏi thêm, mời liên hệ Zalo <a href="https://zalo.me/0799169486">0799169486</a></p>`,
  ]) assert.deepEqual(findFabricated(html), [], show(html));
  for (const html of [`<h2>Chi tiết</h2><p>${W}</p>`, `<h1>Chính sách</h1><p>${W}</p>`, `<p>${W}</p><h2>Giao hàng</h2>`]) {
    assert.deepEqual(findFabricated(html), ['Bảo hành 1 năm'], show(html));
  }
});

// Measured: the policy fixture pages as the whole-site scan reads them, and as plain HTML.
test('the policy fixture pages carry no fabricated claim', () => {
  for (const route of Object.values(POLICY_ROUTES)) {
    const page = readFileSync(new URL(`./fixtures/policy-pages/${route.file}`, import.meta.url), 'utf8');
    assert.deepEqual(findFabricated(readableSources(parse(page))), [], route.file);
    assert.deepEqual(findFabricated(page), [], route.file);
    if (route.sentences.includes(W)) assert.ok(scannedText(page).includes(PLACEHOLDER), `positive control: "${W}" is exempt on ${route.file}`);
  }
});

// The limits written at the top of tests/helpers/fabricated-content.mjs, with what the policy guard
// says about the same copy on a policy page: a non-structural heading or a fragment list item next to
// the allowlist sentence is reported by both.
test('limits: a non-structural heading or a fragment list item is reported; the guard rejects both', () => {
  const { bh } = POLICY_ROUTES;
  const page = readFileSync(new URL(`./fixtures/policy-pages/${bh.file}`, import.meta.url), 'utf8');
  const plant = (from, to) => {
    assert.ok(page.includes(from), `không tìm thấy ${show(from)} để đột biến`);
    return page.replace(from, to);
  };
  const withHeading = plant('</h1>', '</h1><h2>Không</h2>');
  assert.deepEqual(findFabricated(readableSources(parse(withHeading))), ['Bảo hành 1 năm']);
  assert.deepEqual(checkContent(withHeading, bh), ['đơn vị không có trong allowlist: "Không"']);
  const withItem = plant(`<li>${W}</li>`, `<li>Gỗ cao su</li><li>${W}</li>`);
  assert.deepEqual(findFabricated(readableSources(parse(withItem))), ['Bảo hành 1 năm']);
  assert.deepEqual(checkContent(withItem, bh), ['đơn vị không có trong allowlist: "Gỗ cao su"']);
  // Valid copy reported (fix the copy): a label or a colon intro line right before the sentence.
  for (const html of [`<p>Chính sách của shop:</p><ul><li>${W}</li></ul>`, `<p><strong>Bảo hành</strong></p><p>${W}</p>`]) {
    assert.deepEqual(findFabricated(html), ['Bảo hành 1 năm'], show(html));
  }
  assert.deepEqual(findFabricated(`<p>Chính sách của shop.</p><ul><li>${W}</li></ul>`), []);
});
