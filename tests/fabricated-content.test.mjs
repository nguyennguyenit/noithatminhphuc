// Fabricated claims are gone from the page sources (the SSR /lien-he included, which the static
// output scan cannot see). Acceptance: reports/fable-acceptance-dot2.md B10.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findFabricated } from './helpers/fabricated-content.mjs';
import { confirmedClaimTexts } from '../src/lib/shop-policy/shop-policy.ts';

const REPO = fileURLToPath(new URL('..', import.meta.url));

// Sentences that were on the site at a260dd09: every one must be caught.
const CAUGHT = [
  'Gỗ thật 100%, bảo hành 5 năm, giao hàng miễn phí toàn quốc.',
  'Bảo hành 5 năm, hỗ trợ bảo trì trọn đời',
  'Với hơn 10 năm kinh nghiệm, chúng tôi cam kết',
  'Gỗ tự nhiên 100%, không ván công nghiệp',
  'Miễn phí vận chuyển toàn quốc, lắp đặt tận nơi',
  'Tư vấn 24/7',
  'Hàng nghìn khách hàng đã tin tưởng và hài lòng với sản phẩm của chúng tôi',
  'Liên hệ ngay để nhận tư vấn miễn phí!',
  'Nội thất phong cách Bắc Âu - Chất lượng cao, giá tốt. Giao hàng miễn phí toàn quốc.',
  'Đánh giá từ khách hàng',
  'Ghế Eames Classic',
  '69 đường 39 Van Phuc City, Hiệp Bình Phước, Thủ Đức, TP.HCM',
  '8:00 - 21:00 (T2 - CN)',
  'GIAO HÀNG MIỄN PHÍ',
  'Bảo Hành 5 Năm',
  'Giao hàng miễn phí'.normalize('NFD'),
];

// Real copy on the new site: none may be caught.
const CLEAN = [
  'Giá từ 155.000 đ',
  'Liên hệ đặt hàng',
  'Chúng tôi sẵn sàng hỗ trợ bạn',
  'Màu lạ (cam, xanh, trắng, hồng)',
  'Bàn ghế cafe Minh Phúc',
  'class="text-walnut-700 bg-walnut-800"',
  'Bảo hành 1 năm',
  'Tư vấn: 8:00 – 21:00',
  'Kho: 8:00 – 20:00',
];

test('matcher catches every fabricated sentence that was on the site, in any case or normal form', () => {
  for (const sentence of CAUGHT) assert.notDeepEqual(findFabricated(sentence), [], sentence);
});

test('matcher leaves real copy alone', () => {
  for (const sentence of CLEAN) assert.deepEqual(findFabricated(sentence), [], sentence);
});

test('a claim confirmed in src/data/shop-policy.json passes, word for word only', () => {
  const claims = confirmedClaimTexts();
  assert.ok(claims.includes('Bảo hành 1 năm.'), 'positive control: the warranty claim is in the data');
  for (const claim of claims) {
    assert.deepEqual(findFabricated(claim), [], claim);
    assert.deepEqual(findFabricated(`Chính sách của Nội Thất Minh Phúc: ${claim} Liên hệ đặt hàng`), [], claim);
  }
  // Near the confirmed claim, any other wording the #11 matcher still flags is caught.
  // main's pattern is /bảo hành\s*5\s*năm/ (1 năm is a confirmed fact on the site); so
  // "Bảo hành 2 năm." is not a fabricated hit anymore — use 5 năm plus the other deny-list words.
  for (const sentence of ['Bảo hành 5 năm.', 'bảo hành 5 năm.', 'Bảo hành 1 năm, miễn phí.', 'Bảo hành 1 năm trọn đời.', 'Bảo hành 1 năm. Giao hàng toàn quốc.']) {
    assert.notDeepEqual(findFabricated(sentence), [], sentence);
  }
});

// Page sources. src/lib/catalog is excluded on purpose: its normalizer must name the supplier
// tokens ("Sao chép", "caming") it strips.
const SCANNED = ['src/pages', 'src/components', 'src/layouts', 'src/lib/seo', 'src/lib/navigation.ts', 'src/lib/utils.ts'];

function files(rel) {
  const abs = path.join(REPO, rel);
  if (statSync(abs).isFile()) return [rel];
  return readdirSync(abs, { withFileTypes: true }).flatMap((e) => files(path.join(rel, e.name)));
}

test('page sources carry no fabricated claim', () => {
  const scanned = SCANNED.flatMap(files);
  assert.ok(scanned.some((f) => f.endsWith('lien-he.astro')), 'positive control: the SSR contact page is scanned');
  const hits = scanned.flatMap((f) => findFabricated(readFileSync(path.join(REPO, f), 'utf8')).map((m) => `${f}: ${m}`));
  assert.deepEqual(hits, []);
});
