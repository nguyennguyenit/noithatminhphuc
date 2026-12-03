// Mutation controls for the policy-page guard (tests/helpers/policy-checker.mjs), run on fixture
// pages (tests/fixtures/policy-pages/<route.file>, built HTML of the policy routes) changed in
// memory. Independent of dist/: the guard is proven red on every mutation, and green on the
// unchanged pages, whether or not a policy page is built. tests/dist/dist-policy.test.mjs runs the
// same checkers on the pages actually present in dist/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POLICY_ALLOWED_SENTENCES, normalizeSentence } from './helpers/fabricated-content.mjs';
import { POLICY_ROUTES, SHARED_POLICY_SENTENCES, SITE_NAME_SUFFIX, ZALO, ZALO_LINE } from './helpers/policy-routes.mjs';
import {
  ALLOWED, LAYOUT_DEFAULT_DESCRIPTION, canonicalOf, checkContent, checkSitemap, checkStructure,
  contentUnits, descriptionOf, mainHtml, robotsBlocking,
} from './helpers/policy-checker.mjs';

const { gh, bh } = POLICY_ROUTES;
const fixture = (route) => readFileSync(new URL(`./fixtures/policy-pages/${route.file}`, import.meta.url), 'utf8');
const html = { gh: fixture(gh), bh: fixture(bh) };

test('the allowlist file is exactly the sentences allowed on the policy routes, each once', () => {
  const allowed = new Set(Object.values(POLICY_ROUTES).flatMap((r) => r.allowed));
  assert.deepEqual([...POLICY_ALLOWED_SENTENCES].sort(), [...allowed].sort());
  assert.equal(ALLOWED.size, POLICY_ALLOWED_SENTENCES.length, 'allowlist trùng câu sau chuẩn hoá');
  // Required sentences stay those of each route; the shared ones are allowed on every route, required on none.
  assert.deepEqual(gh.sentences, ['Hàng lắp sẵn.', 'Không có showroom.', 'Kho mở cửa 8h–20h.', 'Tư vấn 8h–21h.']);
  assert.deepEqual(bh.sentences, ['Bảo hành 1 năm.']);
  for (const route of [gh, bh]) assert.deepEqual(route.allowed, [...route.sentences, ...SHARED_POLICY_SENTENCES], route.key);
});

test('the fixture pages pass every check (so each mutation below is what turns them red)', () => {
  for (const route of [gh, bh]) {
    assert.deepEqual(checkContent(html[route.key], route), [], route.key);
    assert.deepEqual(checkStructure(html[route.key], route), [], route.key);
  }
  assert.notEqual(descriptionOf(html.gh), descriptionOf(html.bh));
});

// ---------------------------------------------------------------- content mutations
const inMain = (page, fn) => page.replace(/(<main\b[^>]*>)([\s\S]*)(<\/main>)/i, (_, o, body, c) => o + fn(body) + c);
const replaceOnce = (s, from, to) => {
  assert.ok(s.includes(from), `không tìm thấy "${from}" để đột biến`);
  return s.replace(from, to);
};

// Where a sentence can be planted: a list item of the article, the meta description, a JSON-LD string.
const PLACES = {
  'article <li>': (page, s) => replaceOnce(page, '</ul>', `<li>${s}</li></ul>`),
  'meta description': (page, s) => page.replace(/(<meta name="description" content=")([^"]*)(")/, (_, o, d, c) => `${o}${d} ${s}${c}`),
  'JSON-LD': (page, s) => replaceOnce(page, '</head>', `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', description: s })}</script></head>`),
};

// Sentences outside the allowlist: each must be reported on both routes and in every place, whatever
// its topic (no keyword list decides what is checked). Reversals, negations and near misses of the
// confirmed sentences are outside too: only the exact sentence (after normalization) passes.
const OUTSIDE = [
  'Thanh toán trước 100%.',
  'Được hoàn tiền nếu không hài lòng.',
  'Trả lại hàng trong 30 ngày.',
  'Ship nhanh trong ngày.',
  'Sản phẩm lỗi được sửa không mất tiền.',
  'Tư vấn cả ngày lẫn đêm.',
  'Đơn lớn hoặc đặt mẫu, màu riêng được miễn đặt cọc.',
  'Khách bị buộc kiểm hàng rồi mới nhận.',
  'Khách được kiểm tra hàng rồi mới nhận.',
  'Khách được kiểm hàng rồi mới nhận.',
  'Không được kiểm hàng.',
  'Được miễn đặt cọc.',
  'Đơn lớn không cần đặt cọc.',
  'Mọi đơn đều cần đặt cọc.',
  'Đơn thường không cần đặt cọc.',
  'Đơn lớn thì có đặt cọc.',
  'Đổi mới trong 30 ngày.',
  'Có giá sỉ.',
  'Không bảo hành 1 năm.',
  'Nhận hàng sau ba ngày.',
  'Sản phẩm hỏng thì sửa.',
  'Bảo hành 5 năm.',
  'Bảo hành 1 năm, hỏng thì đổi mới trong 7 ngày.',
  'Kho mở cửa 8h–22h.',
  'Tư vấn 8h–23h.',
  'Giao hàng miễn phí.',
  'Có showroom.',
  'Hàng giao lắp tận nơi.',
];
const MUST_FAIL = [
  ...OUTSIDE.flatMap((s) => [[gh, s], [bh, s]]),
  // A required sentence of one route, or the other route's name, on the route it does not belong to.
  [gh, 'Bảo hành 1 năm.'],
  ...gh.sentences.map((s) => [bh, s]),
  [bh, gh.name],
  // The Zalo line, reworded.
  [gh, `Cần hỏi thêm, mời liên hệ Zalo ${ZALO}, hỗ trợ 24/7.`],
];
const MUST_PASS = [
  [gh, 'Tư vấn 8h–21h.'],
  [bh, 'Bảo hành 1 năm.'],
  // The owner-confirmed sentences shared by every policy route, verbatim, on both routes.
  ...SHARED_POLICY_SENTENCES.flatMap((s) => [[gh, s], [bh, s]]),
  [gh, ZALO_LINE],
  [bh, ZALO_LINE],
  [bh, bh.name + SITE_NAME_SUFFIX],
];

const plantedUnit = (page, sentence) => {
  const { article, other } = contentUnits(page);
  return [...article, ...other].some((u) => normalizeSentence(u) === normalizeSentence(sentence));
};

test('M: content mutations of the fixture pages', async (t) => {
  for (const [route, sentence] of MUST_FAIL) {
    for (const [where, plant] of Object.entries(PLACES)) {
      await t.test(`FAIL ${route.key} ${where}: "${sentence}"`, () => {
        const mutated = plant(html[route.key], sentence);
        assert.ok(plantedUnit(mutated, sentence), 'đột biến phải thành một đơn vị văn bản được đọc');
        const problems = checkContent(mutated, route);
        assert.ok(problems.some((p) => p.includes(sentence)), `checker phải báo câu đột biến, báo [${problems}]`);
        // Red comes from the allowlist mechanism: without it the same page passes.
        assert.deepEqual(checkContent(mutated, route, { enforce: false }), []);
      });
    }
  }
  for (const [route, sentence] of MUST_PASS) {
    for (const [where, plant] of Object.entries(PLACES)) {
      await t.test(`PASS ${route.key} ${where}: "${sentence}"`, () => {
        const mutated = plant(html[route.key], sentence);
        assert.ok(plantedUnit(mutated, sentence), 'câu phải thành một đơn vị văn bản được đọc');
        assert.deepEqual(checkContent(mutated, route), []);
      });
    }
  }
  await t.test('an allowlist sentence removed from its page is reported missing', () => {
    const mutated = replaceOnce(html.gh, '<li>Không có showroom.</li>', '');
    assert.deepEqual(checkContent(mutated, gh), ['thiếu câu "Không có showroom." trong <article>']);
  });
});

// The same sentences planted in an article list item with markup or layout inside them: an inline
// tag (also nested), a line break, a no-break space as entity, <br>. contentUnits cuts the article
// with sentenceUnits, so each is read as the one unit it is: the negation is reported whole, the
// allowlist sentence passes.
const SPLIT_NEGATION = 'Không bảo hành 1 năm.';
const SPLIT_NEGATION_FORMS = [
  'Không bảo hành <strong>1 năm.</strong>', 'Không bảo hành <strong><em>1 năm.</em></strong>', 'Không <span>bảo hành 1 năm.</span>',
  'Không\nbảo hành 1 năm.', 'Không\r\n  bảo hành 1 năm.', 'Không bảo hành&nbsp;1 năm.', 'Không bảo hành 1&#160;năm.',
  'Không<br>bảo hành 1 năm.', 'Không<br />bảo hành 1 năm.',
];
const SPLIT_ALLOWED_FORMS = [
  'Bảo hành <strong>1 năm.</strong>', '<b><i>Bảo hành</i></b> 1 năm.', 'Bảo hành\n1 năm.', 'Bảo hành\r\n  1 năm.',
  'Bảo hành&nbsp;1 năm.', 'Bảo hành 1&#xA0;năm.', 'Bảo hành<br>1 năm.',
];

test('M: sentences split by a tag, a line break, &nbsp; or <br> in the article', async (t) => {
  for (const route of [gh, bh]) {
    for (const form of SPLIT_NEGATION_FORMS) {
      await t.test(`FAIL ${route.key}: ${JSON.stringify(form)}`, () => {
        assert.notEqual(form, SPLIT_NEGATION, 'đột biến phải đổi câu');
        const mutated = replaceOnce(html[route.key], '</ul>', `<li>${form}</li></ul>`);
        assert.ok(contentUnits(mutated).article.includes(SPLIT_NEGATION), 'câu phải được đọc thành một đơn vị');
        const problems = checkContent(mutated, route);
        assert.ok(problems.some((p) => p.includes(`"${SPLIT_NEGATION}"`)), `checker phải báo cả câu, báo [${problems}]`);
        assert.deepEqual(checkContent(mutated, route, { enforce: false }), []);
      });
    }
  }
  for (const form of SPLIT_ALLOWED_FORMS) {
    await t.test(`PASS bh: ${JSON.stringify(form)}`, () => {
      const mutated = replaceOnce(html.bh, '</ul>', `<li>${form}</li></ul>`);
      assert.ok(contentUnits(mutated).article.filter((u) => u === 'Bảo hành 1 năm.').length >= 2, 'câu đột biến phải thành đúng câu allowlist');
      assert.deepEqual(checkContent(mutated, bh), []);
    });
  }
});

// ---------------------------------------------------------------- structural mutations
const zaloElement = (page) => {
  const el = mainHtml(page).match(/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?zalo(?:(?!<\/p>)[\s\S])*?<\/p>/i)?.[0];
  assert.ok(el, 'không tìm thấy <p> chứa câu Zalo để đột biến');
  return el;
};
const expectCodes = (page, route, want) => {
  const got = checkStructure(page, route);
  for (const code of want) assert.ok(got.includes(code), `muốn ${code}, checker báo [${got}]`);
};
const stripMarks = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const SITE = new URL(canonicalOf(gh)).origin;

test('M: structural mutations of the fixture pages', async (t) => {
  await t.test('M7 Zalo line duplicated', () => {
    for (const route of [gh, bh]) {
      const page = html[route.key];
      expectCodes(inMain(page, (b) => b.replace('</article>', `${zaloElement(page)}</article>`)), route, ['N5']);
    }
  });
  await t.test('M8 wrong phone number', () => expectCodes(inMain(html.gh, (b) => b.replaceAll(ZALO, '0799169487')), gh, ['N5']));
  await t.test('M11 layout default description', () => {
    const desc = descriptionOf(html.gh);
    expectCodes(replaceOnce(html.gh, `name="description" content="${desc}"`, `name="description" content="${LAYOUT_DEFAULT_DESCRIPTION}"`), gh, ['D4']);
  });
  await t.test('M12 canonical without trailing slash / other host', () => {
    const tag = `rel="canonical" href="${canonicalOf(gh)}"`;
    expectCodes(replaceOnce(html.gh, tag, tag.replace(/\/"$/, '"')), gh, ['D6']);
    expectCodes(replaceOnce(html.gh, tag, tag.replace(SITE, 'https://noithatminhphuc.com')), gh, ['D6']);
  });
  await t.test('M13 noindex', () => expectCodes(replaceOnce(html.gh, '</head>', '<meta name="robots" content="noindex"></head>'), gh, ['D7']));
  await t.test('M15 H1 without diacritics', () =>
    expectCodes(inMain(html.gh, (b) => b.replace(/(<h1\b[^>]*>)([\s\S]*?)(<\/h1>)/i, (_, o, x, c) => o + stripMarks(x) + c)), gh, ['D2']));
  await t.test('M16 header phone leaked into main, outside the article', () =>
    expectCodes(inMain(html.gh, (b) => `<a href="tel:${ZALO}">0799 169 486</a>` + b), gh, ['A1', 'N5']));
  await t.test('D8 structured data that could carry terms', () =>
    expectCodes(replaceOnce(html.bh, '</head>', '<script type="application/ld+json">{"@type":"WarrantyPromise"}</script></head>'), bh, ['D8']));
});

test('M14/S3: sitemap and robots checks', () => {
  const urlset = (...routes) => `<urlset>${routes.map((r) => `<url><loc>${canonicalOf(r)}</loc></url>`).join('')}</urlset>`;
  assert.deepEqual(checkSitemap([urlset(gh, bh)], gh), []);
  assert.deepEqual(checkSitemap([urlset(bh)], gh), ['S2'], 'missing');
  assert.deepEqual(checkSitemap([urlset(gh), urlset(gh)], gh), ['S2'], 'listed twice');
  assert.deepEqual(robotsBlocking('User-agent: *\nAllow: /\nDisallow: /blog/', gh), []);
  assert.equal(robotsBlocking(`User-agent: *\nDisallow: ${gh.path}`, gh).length, 1);
  assert.equal(robotsBlocking('User-agent: *\nDisallow: /', gh).length, 1);
});
