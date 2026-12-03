// Acceptance test for the two static policy pages, run against the built output (dist/).
// Not part of `pnpm test` (glob tests/*.test.mjs). Run after a build:
//   env -u PANCAKE_POS_SHOP_API_KEY -u VERCEL_ENV -u DEPLOY_ENV pnpm build && node --test tests/dist/dist-policy.test.mjs
//
// Content: a closed allowlist. Every text unit a visitor or crawler reads on these pages (the
// <article>, the title/description metas incl. og/twitter, every JSON-LD string) must equal, after
// normalization, either an allowlist sentence of tests/fixtures/policy-allowed-sentences.txt placed
// on that page (PAGES[].sentences, facts the owner confirmed), or one of the page's structural
// strings (structural(): its name, "<name> | <site name>", the Zalo line). Any other unit fails,
// whatever its topic: nothing reads meaning, looks for keywords or detects negation. Structure
// (layout, title, canonical, indexing, sitemap, Zalo link) is checked separately. The checkers are
// pure functions over HTML strings; the mutation tests at the bottom run them on the real built
// HTML, changed in memory.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLICY_ALLOWED_SENTENCES, normalizeSentence } from '../helpers/fabricated-content.mjs';
import { SITE, assertFreshBuild, existsInOutput, readStatic } from './dist-helpers.mjs';

assertFreshBuild();

const SUFFIX = ' | Nội Thất Minh Phúc';
const ZALO = '0799169486';
const LAYOUT_DEFAULT_DESCRIPTION =
  'Nội thất phong cách Bắc Âu - Chất lượng cao, giá tốt. Giao hàng miễn phí toàn quốc.';

/**
 * Structural strings allowed besides the allowlist, matched exactly (after normalization). They are
 * NOT business facts: the page name (H1), "<name> | <site name>" (<title>, og/twitter title, a
 * JSON-LD breadcrumb name), and the one existing Zalo contact line. This is not a way around the
 * allowlist: a new statement goes to tests/fixtures/policy-allowed-sentences.txt with the owner's
 * sign-off.
 */
const ZALO_LINE = `Cần hỏi thêm, mời liên hệ Zalo ${ZALO}.`;
const structural = (name) => [name, name + SUFFIX, ZALO_LINE];

/** Each page and the allowlist sentences it carries (and the only page each one may appear on). */
const PAGES = {
  gh: {
    slug: 'chinh-sach-giao-hang',
    name: 'Chính sách giao hàng',
    sentences: ['Hàng lắp sẵn.', 'Không có showroom.', 'Kho mở cửa 8h–20h.', 'Tư vấn 8h–21h.'],
  },
  bh: { slug: 'chinh-sach-bao-hanh', name: 'Chính sách bảo hành', sentences: ['Bảo hành 1 năm.'] },
};
for (const p of Object.values(PAGES)) {
  p.file = `${p.slug}/index.html`;
  p.canonical = `${SITE}/${p.slug}/`;
  p.placed = new Set(p.sentences.map(normalizeSentence));
  p.structural = new Set(structural(p.name).map(normalizeSentence));
}
const ALLOWED = new Set(POLICY_ALLOWED_SENTENCES.map(normalizeSentence));

const STRUCTURED_DATA = [
  'MerchantReturnPolicy', 'hasMerchantReturnPolicy', 'OfferShippingDetails', 'shippingDetails',
  'shippingRate', 'deliveryTime', 'WarrantyPromise', 'FAQPage',
];
const ALLOWED_HREFS = new Set(['/', `https://zalo.me/${ZALO}`, `tel:${ZALO}`]);
const PHONE = /(?<![\p{L}\p{N}])0799[ .]?169[ .]?486(?![\p{L}\p{N}])/gu;
const countPhone = (s) => (s.match(PHONE) || []).length;

// ---------------------------------------------------------------- HTML helpers
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1));
    return ENTITIES[e.toLowerCase()] ?? m;
  });
const lower = (s) => s.toLocaleLowerCase('vi');

const parseAttrs = (tag) => {
  const attrs = {};
  for (const m of tag.matchAll(/([^\s=<>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
};

/** Inner HTML of the single <main>, or null when there is not exactly one. */
const mainHtml = (html) => {
  const m = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i);
  return m ? m[1] : null;
};
const headHtml = (html) => html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
const ARTICLE = /<article\b[^>]*>([\s\S]*)<\/article>/i;

/** Visible text of an HTML fragment: inline tags vanish, other tags become line breaks. */
const toText = (fragment) => {
  let s = fragment
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|svg|template)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(?:a|span|strong|b|em|i|u|small|mark|abbr)\b[^>]*>/gi, '')
    .replace(/<[^>]*>/g, '\n');
  s = decode(s).normalize('NFC').replace(/[\u200b-\u200d\ufeff\u00ad]/g, '');
  return s
    .split('\n')
    .map((line) => line.replace(/[\s\u00a0]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
};

/** Text units: lines, further cut after . ! ? (never at a dash or a colon). */
const toUnits = (text) =>
  text
    .split('\n')
    .flatMap((line) => line.split(/(?<=[.!?])\s+/u))
    .map((u) => u.trim())
    .filter((u) => /[\p{L}\p{N}]/u.test(u));

const metaTags = (head) => [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => parseAttrs(m[0]));
const metaContent = (metas, key) =>
  metas.filter((m) => m.name === key || m.property === key).map((m) => m.content);
const titleTags = (head) => [...head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => decode(m[1]).trim());

const LD_JSON = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi;
// JSON-LD keywords (@context, @type, @id) hold vocabulary terms and addresses, not copy.
const LD_KEYWORDS = new Set(['@context', '@type', '@id']);
const jsonStrings = (v) =>
  typeof v === 'string' ? [v]
    : Array.isArray(v) ? v.flatMap(jsonStrings)
      : v && typeof v === 'object' ? Object.entries(v).filter(([k]) => !LD_KEYWORDS.has(k)).flatMap(([, x]) => jsonStrings(x))
        : [];

// ---------------------------------------------------------------- content checker
/**
 * Text units of a page: the <article> (cut at block tags and <br>, so at li, p, h1–h6; then at
 * . ! ?; source line breaks are plain whitespace), and the title/description metas and every
 * JSON-LD string (cut at line breaks and . ! ?). JSON-LD strings that are a bare URL are
 * addresses, not copy (a breadcrumb item URL holds "chinh-sach-giao-hang").
 */
function contentUnits(html) {
  const article = (mainHtml(html) ?? '').match(ARTICLE)?.[1] ?? '';
  const head = headHtml(html);
  const metas = metaTags(head);
  const headTexts = [
    ...titleTags(head),
    ...['title', 'description', 'og:title', 'og:description', 'twitter:title', 'twitter:description'].flatMap((k) => metaContent(metas, k)),
  ];
  const ld = [...html.matchAll(LD_JSON)].flatMap((m) => jsonStrings(JSON.parse(m[1]))).filter((s) => !/^https?:\/\/\S+$/.test(s.trim()));
  return {
    article: toUnits(toText(article.replace(/\s+/g, ' '))),
    other: [...headTexts, ...ld].flatMap((s) => toUnits(s.normalize('NFC'))),
  };
}

/**
 * Problems in the copy of page `key` (empty = passes). With `enforce: false` the allowlist
 * mechanism is switched off (only the presence of the page's sentences is checked): the mutation
 * tests use it to show that the allowlist, not something else, turns each mutation red.
 */
function checkContent(html, key, { enforce = true } = {}) {
  const page = PAGES[key];
  const { article, other } = contentUnits(html);
  const problems = [];
  if (enforce) {
    for (const unit of [...article, ...other]) {
      const n = normalizeSentence(unit);
      if (page.placed.has(n) || page.structural.has(n)) continue;
      problems.push(ALLOWED.has(n) ? `câu allowlist nằm sai trang: "${unit}"` : `đơn vị không có trong allowlist: "${unit}"`);
    }
  }
  const articleNorm = new Set(article.map(normalizeSentence));
  for (const s of page.sentences) if (!articleNorm.has(normalizeSentence(s))) problems.push(`thiếu câu "${s}" trong <article>`);
  return problems;
}

// ---------------------------------------------------------------- structure checker
/** Sorted, unique list of structural criterion codes the built HTML of page `key` violates. */
function checkStructure(html, key) {
  const page = PAGES[key];
  const v = new Set();
  const main = mainHtml(html);
  const head = headHtml(html);
  const metas = metaTags(head);
  const titles = titleTags(head);
  const title = titles[0] ?? '';
  const descriptions = metaContent(metas, 'description');
  const same = (k, want) => metaContent(metas, k).length === 1 && metaContent(metas, k)[0] === want;

  // D1: Vietnamese text intact.
  if (!/<html\b[^>]*\blang="vi"/i.test(html) || !metas.some((m) => lower(m.charset ?? '') === 'utf-8')) v.add('D1');
  const headText = [title, ...['description', 'og:title', 'og:description', 'twitter:title', 'twitter:description']
    .flatMap((k) => metaContent(metas, k))];
  for (const s of [main ?? '', ...headText]) {
    if (s.includes('\ufffd') || s !== s.normalize('NFC')) v.add('D1');
  }

  // D2: layout skeleton (Header before <main>, Footer after) and H1.
  const mains = html.match(/<main[\s>]/gi) || [];
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
  const headers = [...html.matchAll(/<header[\s>]/gi)];
  const footers = [...html.matchAll(/<footer[\s>]/gi)];
  const mainOpen = html.search(/<main[\s>]/i);
  const mainClose = html.search(/<\/main>/i);
  if (
    mains.length !== 1 || h1s.length !== 1 ||
    !(h1s[0].index > mainOpen && h1s[0].index < mainClose) ||
    lower(toText(h1s[0][1])) !== lower(page.name) ||
    headers.length !== 1 || headers[0].index > mainOpen ||
    footers.length !== 1 || footers[0].index < mainClose
  ) v.add('D2');

  // D3: title formula from BaseLayout.
  if (titles.length !== 1 || lower(title) !== lower(page.name + SUFFIX)) v.add('D3');

  // D4: one page-specific description (its wording: checkContent).
  if (descriptions.length !== 1 || descriptions[0].trim() === '' || descriptions[0] === LAYOUT_DEFAULT_DESCRIPTION) v.add('D4');

  // D6: canonical.
  const canon = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => parseAttrs(m[0]))
    .filter((l) => lower(l.rel ?? '') === 'canonical');
  if (canon.length !== 1 || canon[0].href !== page.canonical ||
      !same('og:url', page.canonical) || !same('twitter:url', page.canonical)) v.add('D6');

  // D7: indexable.
  if (metas.some((m) => ['robots', 'googlebot', 'bingbot'].includes(lower(m.name ?? '')) && /noindex|none/i.test(m.content ?? '')) ||
      metas.some((m) => lower(m['http-equiv'] ?? '') === 'refresh')) v.add('D7');

  // D8: no structured data that could carry invented terms.
  if (STRUCTURED_DATA.some((s) => html.includes(s))) v.add('D8');

  if (main === null) return [...v, 'A1'].sort();

  // A1: <main> holds one <article> and no text outside it (the copy is read from the article).
  if ((main.match(/<article[\s>]/gi) || []).length !== 1 || /[\p{L}\p{N}]/u.test(toText(main.replace(ARTICLE, '')))) v.add('A1');

  const text = toText(main);
  const units = toUnits(text);
  // N5: one Zalo line linking the Zalo number; the phone number appears only inside it.
  const zaloUnits = units.filter((u) => /zalo/iu.test(u));
  if (zaloUnits.length !== 1 || countPhone(text) !== 1 || countPhone(zaloUnits[0]) !== 1 ||
      !main.includes(`href="https://zalo.me/${ZALO}"`)) v.add('N5');
  // N6: links in main.
  for (const m of main.matchAll(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    if (!ALLOWED_HREFS.has(decode(m[1] ?? m[2] ?? m[3]))) v.add('N6');
  }
  // N7: no text outside what toText sees.
  if (/<(?:img|picture|video|iframe|object|embed|canvas|form|input|script|style)[\s>/]/i.test(main)) v.add('N7');
  for (const m of main.matchAll(/\s(alt|title|aria-label|aria-description|placeholder|value|content)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    if ((m[2] ?? m[3] ?? m[4]).trim() !== '') v.add('N7');
  }

  return [...v].sort();
}

// ---------------------------------------------------------------- sitemap checker
const locs = (xml, parent) =>
  [...xml.matchAll(new RegExp(`<${parent}>[\\s\\S]*?<loc>([\\s\\S]*?)</loc>`, 'g'))].map((m) => decode(m[1].trim()));

/** S2: the canonical appears exactly once among the <url><loc> entries of the given sitemap files. */
const checkSitemap = (urlsetXmls, canonical) =>
  urlsetXmls.flatMap((xml) => locs(xml, 'url')).filter((l) => l === canonical).length === 1 ? [] : ['S2'];

// ---------------------------------------------------------------- loading dist
const BUILD_HINT = 'chạy `env -u PANCAKE_POS_SHOP_API_KEY -u VERCEL_ENV -u DEPLOY_ENV pnpm build` trước';
const readPage = (key) => {
  const p = PAGES[key];
  assert.ok(existsInOutput(`/${p.slug}/`), `thiếu dist/${p.file}: ${BUILD_HINT}`);
  return { html: readStatic(p.file) };
};
const readSitemaps = () => {
  assert.ok(existsInOutput('/sitemap-index.xml'), `thiếu dist/sitemap-index.xml: ${BUILD_HINT}`);
  return locs(readStatic('sitemap-index.xml'), 'sitemap').map((loc) => {
    const url = new URL(loc);
    assert.equal(url.origin, SITE, `sitemap-index trỏ ra ngoài ${SITE}: ${loc}`);
    assert.ok(existsInOutput(url.pathname), `sitemap-index trỏ tới file không có: ${loc}`);
    return readStatic(url.pathname.slice(1));
  });
};

// ---------------------------------------------------------------- tests on the real build
test('the allowlist file is exactly the sentences placed on the two pages, each once', () => {
  const placed = Object.values(PAGES).flatMap((p) => p.sentences);
  assert.deepEqual([...POLICY_ALLOWED_SENTENCES].sort(), [...placed].sort());
  assert.equal(ALLOWED.size, POLICY_ALLOWED_SENTENCES.length, 'allowlist trùng câu sau chuẩn hoá');
});

for (const key of Object.keys(PAGES)) {
  const page = PAGES[key];

  // Freshness of the build against the sources: assertFreshBuild() at the top of this file.
  test(`${page.slug}: F1–F2 complete HTML file prerendered`, () => {
    const { html } = readPage(key);
    assert.ok(html.length > 0);
    assert.match(html, /^<!DOCTYPE html>/i);
    assert.match(html, /<\/html>\s*$/i);
  });

  test(`${page.slug}: structure (layout, H1, title, description, canonical, indexable, Zalo link)`, () => {
    assert.deepEqual(checkStructure(readPage(key).html, key), []);
  });

  test(`${page.slug}: every text unit is an allowlist sentence of this page or a structural string; all its sentences present`, () => {
    assert.deepEqual(checkContent(readPage(key).html, key), []);
  });

  test(`${page.slug}: S2 listed once in sitemap, S3 not disallowed`, () => {
    assert.deepEqual(checkSitemap(readSitemaps(), page.canonical), []);
    if (existsInOutput('/robots.txt')) {
      for (const line of readStatic('robots.txt').split('\n')) {
        const m = line.match(/^\s*Disallow:\s*(\S*)/i);
        if (m && m[1]) assert.ok(!`/${page.slug}/`.startsWith(m[1]), `robots.txt chặn ${page.slug}: ${line}`);
      }
    }
  });
}

test('D4(f): the two descriptions differ', () => {
  const desc = (key) => metaContent(metaTags(headHtml(readPage(key).html)), 'description')[0];
  assert.notEqual(desc('gh'), desc('bh'));
});

test('S1: every sitemap in sitemap-index.xml exists', () => {
  assert.ok(readSitemaps().length > 0);
});

// ---------------------------------------------------------------- mutation controls
// Each mutation is applied in memory to the real built HTML; the checker must report it.
const inMain = (html, fn) => html.replace(/(<main\b[^>]*>)([\s\S]*)(<\/main>)/i, (_, o, body, c) => o + fn(body) + c);
const replaceOnce = (s, from, to) => {
  assert.ok(s.includes(from), `không tìm thấy "${from}" để đột biến`);
  return s.replace(from, to);
};
const zaloElement = (html) => {
  const el = mainHtml(html).match(/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?zalo(?:(?!<\/p>)[\s\S])*?<\/p>/i)?.[0];
  assert.ok(el, 'không tìm thấy <p> chứa câu Zalo để đột biến');
  return el;
};
const expectCodes = (html, key, want) => {
  const got = checkStructure(html, key);
  for (const code of want) assert.ok(got.includes(code), `muốn ${code}, checker báo [${got}]`);
};
const stripMarks = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

// Where a sentence can be planted: a list item of the article, the meta description, a JSON-LD string.
const PLACES = {
  'article <li>': (html, s) => replaceOnce(html, '</ul>', `<li>${s}</li></ul>`),
  'meta description': (html, s) => html.replace(/(<meta name="description" content=")([^"]*)(")/, (_, o, d, c) => `${o}${d} ${s}${c}`),
  'JSON-LD': (html, s) => replaceOnce(html, '</head>', `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', description: s })}</script></head>`),
};

// Sentences outside the allowlist: each must be reported on both pages and in every place, whatever
// its topic (no keyword list decides what is checked).
const OUTSIDE = [
  'Thanh toán khi nhận hàng (COD).',
  'Thanh toán trước 100%.',
  'Được hoàn tiền nếu không hài lòng.',
  'Trả lại hàng trong 30 ngày.',
  'Ship nhanh trong ngày.',
  'Sản phẩm lỗi được sửa không mất tiền.',
  'Tư vấn cả ngày lẫn đêm.',
  'Đơn lớn hoặc đặt mẫu, màu riêng được miễn đặt cọc.',
  'Khách bị buộc kiểm hàng rồi mới nhận.',
  'Khách được kiểm tra hàng rồi mới nhận.',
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
  ...OUTSIDE.flatMap((s) => [['gh', s], ['bh', s]]),
  // An allowlist sentence, or the other page's name, on the page it does not belong to.
  ['gh', 'Bảo hành 1 năm.'],
  ['bh', 'Kho mở cửa 8h–20h.'],
  ['bh', 'Chính sách giao hàng'],
  // The Zalo line, reworded.
  ['gh', `Cần hỏi thêm, mời liên hệ Zalo ${ZALO}, hỗ trợ 24/7.`],
];
const MUST_PASS = [
  ['gh', 'Tư vấn 8h–21h.'],
  ['bh', 'Bảo hành 1 năm.'],
  ['gh', ZALO_LINE],
  ['bh', ZALO_LINE],
  ['bh', 'Chính sách bảo hành | Nội Thất Minh Phúc'],
];

const plantedUnit = (html, sentence) => {
  const { article, other } = contentUnits(html);
  return [...article, ...other].some((u) => normalizeSentence(u) === normalizeSentence(sentence));
};

test('M: content mutations of the built pages', async (t) => {
  const html = { gh: readPage('gh').html, bh: readPage('bh').html };
  for (const key of ['gh', 'bh']) assert.deepEqual(checkContent(html[key], key), [], 'bản gốc phải sạch để quy lỗi cho đột biến');

  for (const [key, sentence] of MUST_FAIL) {
    for (const [where, plant] of Object.entries(PLACES)) {
      await t.test(`FAIL ${key} ${where}: "${sentence}"`, () => {
        const mutated = plant(html[key], sentence);
        assert.ok(plantedUnit(mutated, sentence), 'đột biến phải thành một đơn vị văn bản được đọc');
        const problems = checkContent(mutated, key);
        assert.ok(problems.some((p) => p.includes(sentence)), `checker phải báo câu đột biến, báo [${problems}]`);
        // Red comes from the allowlist mechanism: without it the same page passes.
        assert.deepEqual(checkContent(mutated, key, { enforce: false }), []);
      });
    }
  }
  for (const [key, sentence] of MUST_PASS) {
    for (const [where, plant] of Object.entries(PLACES)) {
      await t.test(`PASS ${key} ${where}: "${sentence}"`, () => {
        const mutated = plant(html[key], sentence);
        assert.ok(plantedUnit(mutated, sentence), 'câu phải thành một đơn vị văn bản được đọc');
        assert.deepEqual(checkContent(mutated, key), []);
      });
    }
  }
  await t.test('an allowlist sentence removed from its page is reported missing', () => {
    const mutated = replaceOnce(html.gh, '<li>Không có showroom.</li>', '');
    assert.deepEqual(checkContent(mutated, 'gh'), ['thiếu câu "Không có showroom." trong <article>']);
  });
});

test('M: structural mutations of the built pages', async (t) => {
  const gh = readPage('gh').html;
  const bh = readPage('bh').html;
  assert.deepEqual(checkStructure(gh, 'gh'), [], 'bản gốc phải sạch để quy lỗi cho đột biến');
  assert.deepEqual(checkStructure(bh, 'bh'), [], 'bản gốc phải sạch để quy lỗi cho đột biến');

  await t.test('M7 Zalo line duplicated', () => {
    for (const [html, key] of [[gh, 'gh'], [bh, 'bh']]) expectCodes(inMain(html, (b) => b.replace('</article>', `${zaloElement(html)}</article>`)), key, ['N5']);
  });
  await t.test('M8 wrong phone number', () => {
    const got = checkStructure(inMain(gh, (b) => b.replaceAll(ZALO, '0799169487')), 'gh');
    assert.ok(got.includes('N5'), `checker báo [${got}]`);
  });
  await t.test('M11 layout default description', () => {
    const desc = metaContent(metaTags(headHtml(gh)), 'description')[0];
    expectCodes(gh.replace(`name="description" content="${desc}"`, `name="description" content="${LAYOUT_DEFAULT_DESCRIPTION}"`), 'gh', ['D4']);
  });
  await t.test('M12 canonical without trailing slash / other host', () => {
    const tag = `rel="canonical" href="${PAGES.gh.canonical}"`;
    expectCodes(replaceOnce(gh, tag, tag.replace(/\/"$/, '"')), 'gh', ['D6']);
    expectCodes(replaceOnce(gh, tag, tag.replace(SITE, 'https://noithatminhphuc.com')), 'gh', ['D6']);
  });
  await t.test('M13 noindex', () => expectCodes(replaceOnce(gh, '</head>', '<meta name="robots" content="noindex"></head>'), 'gh', ['D7']));
  await t.test('M14 page missing from sitemap', () => {
    const xmls = readSitemaps();
    const loc = `<loc>${PAGES.gh.canonical}</loc>`;
    assert.ok(xmls.some((x) => x.includes(loc)), 'sitemap gốc phải có trang');
    assert.deepEqual(checkSitemap(xmls.map((x) => x.replace(loc, '<loc></loc>')), PAGES.gh.canonical), ['S2']);
  });
  await t.test('M15 H1 without diacritics', () =>
    expectCodes(inMain(gh, (b) => b.replace(/(<h1\b[^>]*>)([\s\S]*?)(<\/h1>)/i, (_, o, x, c) => o + stripMarks(x) + c)), 'gh', ['D2']));
  await t.test('M16 header phone leaked into main, outside the article', () =>
    expectCodes(inMain(gh, (b) => `<a href="tel:${ZALO}">0799 169 486</a>` + b), 'gh', ['A1', 'N5']));
});
