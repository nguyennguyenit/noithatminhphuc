// Acceptance test for the two static policy pages, run against the built output (pnpm test:dist).
// Run after a build:
//   env -u PANCAKE_POS_SHOP_API_KEY -u VERCEL_ENV -u DEPLOY_ENV pnpm build && pnpm test:dist
//
// Content criteria come from the decision on PR #13 (2026-12-03 10:35, Asia/Saigon): keep only the
// points the owner confirmed. Delivery page: ready-assembled goods ("hàng lắp sẵn"), warehouse hours
// 8h–20h. Warranty page: 1-year warranty. COD, deposits, inspection before acceptance and 7-day
// replacement were never confirmed and must be absent (FORBIDDEN, plus the absence test on the built
// pages and the product one-liner). Each point is matched by meaning (regex), not by exact wording.
// Everything else in <main> must be one of: the page name, one of those points, or a single Zalo
// contact line. The checkers are pure functions over HTML strings, so the mutation tests at the
// bottom prove each check turns red on the defect it guards.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { REPO, SITE, STATIC, assertFreshBuild } from './dist-helpers.mjs';

assertFreshBuild();

const ORIGIN = SITE;
const SUFFIX = ' | Nội Thất Minh Phúc';
const ZALO = '0799169486';
// BaseLayout's default description; a policy page that falls back to it fails D4.
const LAYOUT_FILE = join(REPO, 'src/layouts/BaseLayout.astro');
const LAYOUT_DEFAULT_DESCRIPTION =
  'Bàn ghế cafe Minh Phúc: ghế cafe, bàn cafe, xe quầy cafe và phụ kiện cho quán, giá từng mẫu. Hotline, Zalo 0799 169 486.';

// ---------------------------------------------------------------- syllable-bounded regexes
// \b does not understand Vietnamese letters; bound on any letter/number instead.
const B = '(?<![\\p{L}\\p{N}])';
const A = '(?![\\p{L}\\p{N}])';
const w = (src) => `${B}(?:${src})${A}`;
const has = (text, src) => new RegExp(w(src), 'iu').test(text);
const count = (text, src) => (text.match(new RegExp(w(src), 'giu')) || []).length;
const strip = (text, src) => text.replace(new RegExp(w(src), 'giu'), ' ');
const seq = (text, ...parts) => new RegExp(parts.map(w).join('.*'), 'isu').test(text);

const PHONE = '0799[ .]?169[ .]?486';
// The confirmed warehouse hours, en-dash and all. "giờ" and digits stay forbidden elsewhere, so this
// exact phrase is stripped (in <main> of the delivery page only) before those checks.
const GIO_KHO = 'giờ\\s+kho:?\\s*8h–20h';
// Words that reverse or end a commitment. A point's unit may not contain any of them.
const NEGATORS = 'không|chưa|chẳng|chả|hết|đừng|cấm|ngừng|ngưng';
const NOT = (u) => !has(u, NEGATORS);

const IDEAS = {
  gh: {
    'C-GH1': (u) => NOT(u) && has(u, 'lắp\\s+sẵn') && !has(u, 'lắp\\s+(?:đặt|ráp)'),
    'C-GH2': (u) => NOT(u) && has(u, GIO_KHO),
  },
  bh: {
    // "bảo hành 1 năm" contiguous: "bảo hành sau 1 năm" states when warranty ends, not its length.
    'C-BH1': (u) => NOT(u) && has(u, 'bảo\\s+hành\\s+1\\s+năm'),
  },
};

const FORBIDDEN = [
  // fees / prices
  'miễn\\s+phí', 'phí', 'free\\p{L}*', 'ship\\p{L}*', 'vận\\s+chuyển', 'giá', 'đồng', 'đ', 'vnđ', 'vnd',
  'triệu', 'nghìn', 'ngàn', 'tỷ', 'phần\\s+trăm', 'giảm', 'tặng', 'ưu\\s+đãi', 'khuyến\\s+mãi',
  // time / area
  'giờ', 'phút', 'tiếng', 'tuần', 'tháng', 'km', 'nhanh', 'ngay', 'lập\\s+tức', 'h[oỏ][aả]\\s+tốc',
  'toàn\\s+quốc', 'nội\\s+thành', 'ngoại\\s+thành', 'tỉnh', 'khu\\s+vực', 'hà\\s+nội', 'hcm',
  'hồ\\s+chí\\s+minh', 'sài\\s+gòn',
  // numbers spelled out
  'một', 'hai', 'ba', 'bốn', 'sáu', 'bảy', 'tám', 'chín', 'mười', 'mươi', 'chục', 'trăm', 'nửa', 'rưỡi', 'vài',
  // thresholds
  'tối\\s+thiểu', 'tối\\s+đa', 'trở\\s+lên', 'trở\\s+xuống', 'ít\\s+nhất', 'nhiều\\s+nhất',
  // extra conditions
  'áp\\s+dụng', 'ngoại\\s+trừ', 'ngoại\\s+lệ', 'loại\\s+trừ', 'trừ', 'điều\\s+kiện', 'lỗi', 'nhà\\s+sản\\s+xuất',
  'người\\s+dùng', 'tem', 'h[oó][aá]\\s+đơn', 'phiếu', 'chứng\\s+từ', 'nguyên\\s+vẹn', 'bao\\s+bì', 'qua\\s+sử\\s+dụng',
  // extra commitments
  'cam\\s+kết', 'đảm\\s+bảo', 'bảo\\s+đảm', 'trọn\\s+đời', 'vĩnh\\s+viễn', 'hoàn', 'đổi\\s+trả', 'trả\\s+hàng',
  'trả\\s+lại', 'từ\\s+chối', 'bồi\\s+thường', 'đền', 'tận\\s+nơi', 'tại\\s+nhà', 'lắp\\s+đặt', 'lắp\\s+ráp',
  'bảo\\s+trì', 'bảo\\s+dưỡng', 'chuyển\\s+khoản', 'ngân\\s+hàng', 'tài\\s+khoản', 'stk',
  // no showroom
  'showroom', 'địa\\s+chỉ', 'ghé', 'bản\\s+đồ',
  // not confirmed by the owner (2026-12-03 10:35): payment on delivery, deposits, inspection, exchange
  'cod', 'cọc', 'kiểm', 'thanh\\s+toán', 'trả\\s+tiền', 'đổi', 'đơn\\s+lớn',
  // placeholders
  'lorem', 'todo', 'tbd', 'undefined', 'null', 'nan',
];
const CROSS = {
  gh: ['bảo\\s+hành', 'sửa', 'hỏng', 'hư', 'năm', 'ngày'],
  bh: ['giao', 'lắp', 'kho', 'riêng'],
};
const STRUCTURED_DATA = [
  'MerchantReturnPolicy', 'hasMerchantReturnPolicy', 'OfferShippingDetails', 'shippingDetails',
  'shippingRate', 'deliveryTime', 'WarrantyPromise', 'FAQPage',
];
const ALLOWED_HREFS = new Set(['/', `https://zalo.me/${ZALO}`, `tel:${ZALO}`]);

const PAGES = {
  gh: { slug: 'chinh-sach-giao-hang', name: 'Chính sách giao hàng', topic: 'giao hàng' },
  bh: { slug: 'chinh-sach-bao-hanh', name: 'Chính sách bảo hành', topic: 'bảo hành' },
};
for (const p of Object.values(PAGES)) {
  p.file = join(STATIC, p.slug, 'index.html');
  p.src = join(REPO, 'src/pages', `${p.slug}.astro`);
  p.canonical = `${ORIGIN}/${p.slug}/`;
}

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

/** Text units: lines, further cut after sentence-ending punctuation. */
const toUnits = (text) =>
  text
    .split('\n')
    .flatMap((line) => line.split(/(?<=[.!?])\s+/u))
    .map((u) => u.trim())
    .filter((u) => /[\p{L}\p{N}]/u.test(u));

const metaTags = (head) => [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => parseAttrs(m[0]));
const metaContent = (metas, key) =>
  metas.filter((m) => m.name === key || m.property === key).map((m) => m.content);

const isLabel = (u, page) =>
  u.split(/[›»>/|•·–]/u).map((x) => x.trim()).filter(Boolean)
    .every((x) => ['trang chủ', 'chính sách', 'nội thất minh phúc', lower(page.name)].includes(lower(x)));

// `main`: text of <main>, where the Zalo phone and (delivery page) the warehouse-hours phrase are allowed.
// Descriptions are checked with main: false, so neither may appear there.
const digitsViolation = (text, key, { main }) => {
  let t = main ? strip(text, PHONE) : text;
  if (main && key === 'gh') t = strip(t, GIO_KHO);
  if (key === 'bh') t = strip(t, '1\\s+năm');
  return /\p{N}/u.test(t) || (key === 'bh' && has(t, 'năm'));
};
const forbiddenViolation = (text, { hours = false } = {}) => {
  const t = hours ? strip(text, GIO_KHO) : text;
  return /[%₫]/u.test(t) || FORBIDDEN.some((src) => has(t, src));
};
const crossViolation = (text, key) => CROSS[key].some((src) => has(text, src));

// ---------------------------------------------------------------- page checker
/**
 * Returns the sorted, unique list of criterion codes the built HTML of page `key` violates.
 * Empty list = page passes D1–D8, C, N1–N8.
 */
function checkPage(html, key) {
  const page = PAGES[key];
  const v = new Set();
  const main = mainHtml(html);
  const head = headHtml(html);
  const metas = metaTags(head);
  const titles = [...head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => decode(m[1]).trim());
  const title = titles[0] ?? '';
  const descriptions = metaContent(metas, 'description');
  const description = descriptions[0] ?? '';

  // D1: Vietnamese text intact.
  if (!/<html\b[^>]*\blang="vi"/i.test(html) || !metas.some((m) => lower(m.charset ?? '') === 'utf-8')) v.add('D1');
  const headText = [title, description, ...['og:title', 'og:description', 'twitter:title', 'twitter:description']
    .flatMap((k) => metaContent(metas, k))];
  for (const s of [main ?? '', ...headText]) {
    if (s.includes('\ufffd') || s !== s.normalize('NFC')) v.add('D1');
  }

  // D2: layout skeleton and H1.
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

  // D4: page-specific description that promises nothing extra.
  if (
    descriptions.length !== 1 || description.length < 40 || description.length > 160 ||
    !lower(description).includes(page.topic) || description === LAYOUT_DEFAULT_DESCRIPTION ||
    /miễn\s*phí/iu.test(description) || digitsViolation(description, key, { main: false }) ||
    forbiddenViolation(description) || crossViolation(description, key)
  ) v.add('D4');

  // D5: copies made by the layout were not overridden through the head slot.
  const same = (k, want) => metaContent(metas, k).length === 1 && metaContent(metas, k)[0] === want;
  if (!['title', 'og:title', 'twitter:title'].every((k) => same(k, title)) ||
      !['og:description', 'twitter:description'].every((k) => same(k, description))) v.add('D5');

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

  if (main === null) return [...v, 'N1'].sort();

  const text = toText(main);
  const units = toUnits(text);
  const ideas = IDEAS[key];
  const isIdea = (u) => Object.values(ideas).some((fn) => fn(u));

  // C: each point present in exactly one unit.
  for (const [code, fn] of Object.entries(ideas)) {
    if (units.filter(fn).length !== 1) v.add(code);
  }

  // N1: closed world.
  for (const u of units) {
    if (lower(u) === lower(page.name) || isLabel(u, page) || isIdea(u) || has(u, 'zalo')) continue;
    v.add('N1');
  }
  // N2: digits.
  if (digitsViolation(text, key, { main: true })) v.add('N2');
  // N3: forbidden words (main text, title, description); only main may carry the warehouse hours.
  if (forbiddenViolation(text, { hours: key === 'gh' }) || [title, description].some((s) => forbiddenViolation(s))) v.add('N3');
  // N4: the other page's points do not leak in.
  if ([text, title, description].some((s) => crossViolation(s, key))) v.add('N4');
  // N5: at most one Zalo line; the phone number only appears inside it.
  const zaloUnits = units.filter((u) => has(u, 'zalo'));
  const phoneInZalo = zaloUnits.reduce((n, u) => n + count(u, PHONE), 0);
  if (zaloUnits.length > 1 || count(text, PHONE) !== zaloUnits.length || phoneInZalo !== zaloUnits.length ||
      zaloUnits.some(isIdea)) v.add('N5');
  // N6: links in main.
  for (const m of main.matchAll(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    if (!ALLOWED_HREFS.has(decode(m[1] ?? m[2] ?? m[3]))) v.add('N6');
  }
  // N7: no text outside what toText sees.
  if (/<(?:img|picture|video|iframe|object|embed|canvas|form|input|script|style)[\s>/]/i.test(main)) v.add('N7');
  for (const m of main.matchAll(/\s(alt|title|aria-label|aria-description|placeholder|value|content)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    if ((m[2] ?? m[3] ?? m[4]).trim() !== '') v.add('N7');
  }
  // N8: length ceilings.
  if (units.some((u) => u.length > 120) || units.join('\n').length > 500) v.add('N8');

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
  assert.ok(existsSync(STATIC), `thiếu ${STATIC}: ${BUILD_HINT}`);
  assert.ok(existsSync(p.file), `thiếu ${p.file}: ${BUILD_HINT}`);
  const buf = readFileSync(p.file);
  return { buf, html: new TextDecoder('utf-8', { fatal: true }).decode(buf) };
};
const readSitemaps = () => {
  const index = join(STATIC, 'sitemap-index.xml');
  assert.ok(existsSync(index), `thiếu sitemap-index.xml: ${BUILD_HINT}`);
  return locs(readFileSync(index, 'utf8'), 'sitemap').map((loc) => {
    const file = join(STATIC, new URL(loc).pathname);
    assert.ok(existsSync(file), `sitemap-index trỏ tới file không có: ${loc}`);
    return readFileSync(file, 'utf8');
  });
};

// ---------------------------------------------------------------- tests on the real build
for (const key of Object.keys(PAGES)) {
  const page = PAGES[key];

  test(`${page.slug}: F1–F3 file prerendered from current sources`, () => {
    const { buf, html } = readPage(key);
    assert.ok(buf.length > 0);
    assert.match(html, /^<!DOCTYPE html>/i);
    assert.match(html, /<\/html>\s*$/i);
    const built = statSync(page.file).mtimeMs;
    for (const src of [page.src, LAYOUT_FILE]) {
      assert.ok(built >= statSync(src).mtimeMs, `dist cũ hơn ${src}: ${BUILD_HINT}`);
    }
  });

  test(`${page.slug}: D, C, N criteria`, () => {
    const { html } = readPage(key);
    assert.deepEqual(checkPage(html, key), []);
  });

  test(`${page.slug}: S2 listed once in sitemap, S3 not disallowed`, () => {
    assert.deepEqual(checkSitemap(readSitemaps(), page.canonical), []);
    const robots = join(STATIC, 'robots.txt');
    if (existsSync(robots)) {
      for (const line of readFileSync(robots, 'utf8').split('\n')) {
        const m = line.match(/^\s*Disallow:\s*(\S*)/i);
        if (m && m[1]) assert.ok(!`/${page.slug}/`.startsWith(m[1]), `robots.txt chặn ${page.slug}: ${line}`);
      }
    }
  });

  test(`${page.slug}: O1 note "miễn phí" outside <main>`, (t) => {
    const { html } = readPage(key);
    const outside = html.replace(/<main\b[\s\S]*<\/main>/i, '');
    t.diagnostic(`O1 ${page.slug}: "miễn phí" ngoài <main> = ${(outside.match(/miễn\s*phí/giu) || []).length}`);
  });
}

test('D4: LAYOUT_DEFAULT_DESCRIPTION is still BaseLayout\'s default', () => {
  assert.ok(readFileSync(LAYOUT_FILE, 'utf8').includes(`description = '${LAYOUT_DEFAULT_DESCRIPTION}'`));
});

test('D4(f): the two descriptions differ', () => {
  const desc = (key) => metaContent(metaTags(headHtml(readPage(key).html)), 'description')[0];
  assert.notEqual(desc('gh'), desc('bh'));
});

test('S1: every sitemap in sitemap-index.xml exists', () => {
  assert.ok(readSitemaps().length > 0);
});

// Points that were drafted but never confirmed by the owner: none may reach the built policy pages or
// the product pages' policy one-liner.
const UNCONFIRMED = [
  'cod', 'thanh\\s+toán\\s+khi\\s+nhận', 'cọc', 'kiểm(?:\\s+tra)?\\s+hàng', '7\\s+ngày', 'đổi\\s+(?:sản\\s+phẩm\\s+)?mới', 'đổi\\s+trả',
];
const productFiles = () =>
  readdirSync(join(STATIC, 'san-pham'), { recursive: true })
    .map(String)
    .filter((f) => /^[^/]+\/[^/]+\/index\.html$/.test(f.split(sep).join('/')))
    .map((f) => join(STATIC, 'san-pham', f));

test('unconfirmed points (COD, deposit, inspection, 7-day exchange) are absent from the built pages', () => {
  for (const key of Object.keys(PAGES)) {
    const text = lower(decode(readPage(key).html));
    for (const src of UNCONFIRMED) assert.ok(!has(text, src), `${PAGES[key].slug}: ${src}`);
  }
  const products = productFiles();
  assert.ok(products.length > 0, 'có trang sản phẩm đã build');
  for (const file of products) {
    const html = readFileSync(file, 'utf8');
    const summary = html.match(/<p\b[^>]*data-policy-summary[^>]*>([\s\S]*?)<\/p>/i)?.[1];
    assert.ok(summary, `${file}: thiếu one-liner chính sách`);
    const text = toText(summary).replace(/\s+/g, ' ').trim();
    assert.ok(has(text, 'hàng\\s+lắp\\s+sẵn') && has(text, 'bảo\\s+hành\\s+1\\s+năm'), `${file}: ${text}`);
    assert.ok(summary.includes('href="/chinh-sach-giao-hang/"') && summary.includes('href="/chinh-sach-bao-hanh/"'), file);
    for (const src of UNCONFIRMED) assert.ok(!has(lower(decode(html)), src), `${file}: ${src}`);
  }
});

// ---------------------------------------------------------------- mutation controls
// Each mutation is applied in memory to the real built HTML; the checker must report the listed codes.
const inMain = (html, fn) => html.replace(/(<main\b[^>]*>)([\s\S]*)(<\/main>)/i, (_, o, body, c) => o + fn(body) + c);
const beforeMainClose = (html, snippet) => inMain(html, (b) => b + snippet);
const replaceOnce = (s, from, to) => {
  assert.ok(s.includes(from), `không tìm thấy "${from}" để đột biến`);
  return s.replace(from, to);
};
const unitOf = (html, key, code) => toUnits(toText(mainHtml(html))).find(IDEAS[key][code]);
const zaloElement = (html) => {
  const el = mainHtml(html).match(/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?zalo(?:(?!<\/p>)[\s\S])*?<\/p>/i)?.[0];
  assert.ok(el, 'không tìm thấy <p> chứa câu Zalo để đột biến');
  return el;
};
const expectCodes = (html, key, want, { exact = false } = {}) => {
  const got = checkPage(html, key);
  if (exact) assert.deepEqual(got, want);
  else for (const code of want) assert.ok(got.includes(code), `muốn ${code}, checker báo [${got}]`);
};
const stripMarks = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

test('M: mutations of the built pages are caught', async (t) => {
  const gh = readPage('gh').html;
  const bh = readPage('bh').html;
  assert.deepEqual(checkPage(gh, 'gh'), [], 'bản gốc phải sạch để quy lỗi cho đột biến');
  assert.deepEqual(checkPage(bh, 'bh'), [], 'bản gốc phải sạch để quy lỗi cho đột biến');

  await t.test('M1 free-shipping line', () => expectCodes(beforeMainClose(gh, '<p>Miễn phí giao hàng.</p>'), 'gh', ['N1', 'N3']));
  await t.test('M2 delivery time', () => expectCodes(beforeMainClose(gh, '<p>Giao trong 3 ngày.</p>'), 'gh', ['N1', 'N2', 'N4']));
  await t.test('M3 keyword-free invented line', () =>
    expectCodes(beforeMainClose(gh, '<p>Sản phẩm được đóng gói cẩn thận.</p>'), 'gh', ['N1'], { exact: true }));
  await t.test('M4 warranty 2 years', () => expectCodes(inMain(bh, (b) => replaceOnce(b, '1 năm', '2 năm')), 'bh', ['C-BH1', 'N2']));
  await t.test('M5 one spelled out', () => expectCodes(inMain(bh, (b) => replaceOnce(b, '1 năm', 'một năm')), 'bh', ['C-BH1', 'N3']));
  await t.test('M6 points swapped across pages', () => {
    expectCodes(beforeMainClose(gh, `<p>${unitOf(bh, 'bh', 'C-BH1')}</p>`), 'gh', ['N4']);
    expectCodes(beforeMainClose(bh, `<p>${unitOf(gh, 'gh', 'C-GH1')}</p>`), 'bh', ['N4']);
  });
  await t.test('M7 Zalo line duplicated', () => {
    for (const [html, key] of [[gh, 'gh'], [bh, 'bh']]) expectCodes(beforeMainClose(html, zaloElement(html)), key, ['N5']);
  });
  await t.test('M8 wrong phone number', () => {
    const got = checkPage(inMain(gh, (b) => b.replaceAll(ZALO, '0799169487')), 'gh');
    assert.ok(got.includes('N5') || got.includes('N2'), `checker báo [${got}]`);
  });
  await t.test('M9 ready-assembled point removed', () =>
    expectCodes(inMain(gh, (b) => replaceOnce(b, unitOf(gh, 'gh', 'C-GH1'), '')), 'gh', ['C-GH1'], { exact: true }));
  await t.test('M9b warehouse hours removed', () =>
    expectCodes(inMain(gh, (b) => replaceOnce(b, unitOf(gh, 'gh', 'C-GH2'), '')), 'gh', ['C-GH2'], { exact: true }));
  await t.test('M10 ready-assembled turned into installation', () =>
    expectCodes(inMain(gh, (b) => replaceOnce(b, 'Hàng lắp sẵn.', 'Hàng lắp đặt sẵn.')), 'gh', ['C-GH1', 'N3']));
  await t.test('M10b free installation added', () =>
    expectCodes(beforeMainClose(gh, '<p>Lắp đặt miễn phí.</p>'), 'gh', ['N1', 'N3']));
  await t.test('M10c warehouse hours changed', () => {
    expectCodes(inMain(gh, (b) => replaceOnce(b, '8h–20h', '7h–20h')), 'gh', ['C-GH2', 'N2', 'N3']);
    expectCodes(inMain(gh, (b) => replaceOnce(b, '8h–20h', '8:00–20:00')), 'gh', ['C-GH2', 'N2', 'N3']);
  });
  await t.test('M10d weekdays invented next to the hours', () =>
    expectCodes(inMain(gh, (b) => replaceOnce(b, '8h–20h', '8h–20h (thứ 2 – thứ 7)')), 'gh', ['N2']));
  await t.test('M10e delivery promise in hours', () =>
    expectCodes(beforeMainClose(gh, '<p>Giao trong 2 giờ.</p>'), 'gh', ['N1', 'N2', 'N3']));
  await t.test('M10f warehouse hours leaked into the warranty page', () =>
    expectCodes(beforeMainClose(bh, '<p>Giờ kho: 8h–20h</p>'), 'bh', ['N1', 'N2', 'N3', 'N4']));
  await t.test('M10g showroom invented', () =>
    expectCodes(beforeMainClose(gh, '<p>Mời ghé showroom xem mẫu.</p>'), 'gh', ['N1', 'N3']));
  await t.test('M10h unconfirmed points re-added', () => {
    expectCodes(beforeMainClose(gh, '<p>Thanh toán khi nhận hàng (COD).</p>'), 'gh', ['N1', 'N3']);
    expectCodes(beforeMainClose(gh, '<p>Đơn lớn cần đặt cọc.</p>'), 'gh', ['N1', 'N3']);
    expectCodes(beforeMainClose(gh, '<p>Khách được kiểm hàng rồi mới nhận.</p>'), 'gh', ['N1', 'N3']);
    expectCodes(beforeMainClose(bh, '<p>Hỏng trong 7 ngày thì đổi sản phẩm mới.</p>'), 'bh', ['N1', 'N2', 'N3']);
  });
  await t.test('M10i unconfirmed point in the description', () => {
    const desc = metaContent(metaTags(headHtml(gh)), 'description')[0];
    expectCodes(gh.replaceAll(desc, `${desc.slice(0, -1)}, thanh toán khi nhận hàng.`), 'gh', ['D4', 'N3']);
  });
  await t.test('M11 layout default description', () => {
    const desc = metaContent(metaTags(headHtml(gh)), 'description')[0];
    expectCodes(gh.replace(`name="description" content="${desc}"`, `name="description" content="${LAYOUT_DEFAULT_DESCRIPTION}"`), 'gh', ['D4']);
  });
  await t.test('M12 canonical without trailing slash / other host', () => {
    const tag = `rel="canonical" href="${PAGES.gh.canonical}"`;
    expectCodes(replaceOnce(gh, tag, tag.replace(/\/"$/, '"')), 'gh', ['D6']);
    // The apex host is not canonical: the site is served on www.
    expectCodes(replaceOnce(gh, tag, tag.replace(ORIGIN, 'https://noithatminhphuc.com')), 'gh', ['D6']);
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
  await t.test('M16 header phone leaked into main', () =>
    expectCodes(inMain(gh, (b) => `<a href="tel:${ZALO}">0799 169 486</a>` + b), 'gh', ['N1', 'N5']));
});

// Meaning-reversing rewrites of each approved point (QA review of the first draft). Each one keeps the
// keywords of the point, so the point's pattern must reject it on the negation or the changed anchor.
const NEGATIONS = [
  ['bh', 'Bảo hành 1 năm.', 'Không bảo hành 1 năm.', 'C-BH1'],
  ['bh', 'Bảo hành 1 năm', 'Hết bảo hành sau 1 năm', 'C-BH1'],
  ['gh', 'Hàng lắp sẵn.', 'Hàng chưa lắp sẵn.', 'C-GH1'],
  ['gh', 'Hàng lắp sẵn.', 'Hàng không lắp sẵn.', 'C-GH1'],
  ['gh', 'Giờ kho: 8h–20h', 'Ngừng giờ kho: 8h–20h', 'C-GH2'],
];

test('M17: meaning-reversed points are caught', async (t) => {
  const html = { gh: readPage('gh').html, bh: readPage('bh').html };
  for (const [key, from, to, code] of NEGATIONS) {
    await t.test(`${key}: "${to}"`, () => expectCodes(inMain(html[key], (b) => replaceOnce(b, from, to)), key, [code]));
  }
});
