// Content gate of published blog posts (src/lib/blog/content-gate.ts): placeholders, the shared
// findFabricated matcher and the blog policy topics; exemptions only from the shared allowlist
// (POLICY_ALLOWED_SENTENCES of tests/helpers/fabricated-content.mjs, added by PR #4), whole
// sentence units only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fab from './helpers/fabricated-content.mjs';
import { readFixture } from './helpers/blog-fixtures.mjs';
import { BLOG_POLICY_TOPICS, checkPostContent, sentenceUnits } from '../src/lib/blog/content-gate.ts';

const gate = (body, options) => checkPostContent({ file: 'src/content/blog/x.md', body, frontmatter: [] }, fab, options);
const rules = (body, options) => gate(body, options).map((i) => i.rule);

test('a placeholder fails in any case or spacing, in the body or the frontmatter', () => {
  for (const body of ['Phí giao: [CẦN XÁC NHẬN: phí].', 'Phí [cần xác nhận] nhé.', 'Giá [ Cần  Xác Nhận ].', '[CAN XAC NHAN: ảnh]', 'Hai chỗ [CẦN XÁC NHẬN: a] và [CẦN XÁC NHẬN: b].']) {
    assert.ok(rules(body).includes('placeholder'), body);
  }
  assert.equal(rules('Hai chỗ [CẦN XÁC NHẬN: a] và [CẦN XÁC NHẬN: b].').filter((r) => r === 'placeholder').length, 2);
  const issues = checkPostContent({ file: 'f.md', body: 'Sạch.', frontmatter: ['Tiêu đề [CẦN XÁC NHẬN: tên]'] }, fab);
  assert.deepEqual(issues.map((i) => [i.file, i.rule, i.match]), [['f.md', 'placeholder', '[CẦN XÁC NHẬN: tên]']]);
});

const FORBIDDEN = {
  cod: ['Có COD toàn bộ đơn.', 'Thanh toán khi nhận hàng.'],
  'dat-coc': ['Đặt cọc 30% khi chốt đơn.'],
  'kiem-hang': ['Được kiểm hàng trước khi trả tiền.', 'Đồng kiểm với shipper.'],
  'doi-tra': ['Đổi trả trong 7 ngày.', 'Lỗi thì đổi mới.'],
  'bao-hanh': ['Bảo hành 1 năm.', 'Bảo hành 12 tháng.', 'Bảo hành 2 năm.', 'Bảo hành bao lâu?'],
  showroom: ['Ghé showroom để ngồi thử.', 'Không có showroom.'],
  'giao-lap': ['Giao lắp tận quán.', 'Giao & lắp trong ngày.', 'Lắp đặt tại chỗ cho quán.'],
};

test('every blog policy topic fails on this base, in the body or inside Markdown markup', () => {
  assert.deepEqual(Object.keys(FORBIDDEN).sort(), BLOG_POLICY_TOPICS.map((t) => t.topic).sort());
  for (const [topic, sentences] of Object.entries(FORBIDDEN)) {
    for (const s of sentences) {
      const exempt = (fab.POLICY_ALLOWED_SENTENCES ?? []).some((a) => fab.normalizeSentence(a) === fab.normalizeSentence(s));
      if (exempt) continue; // an allowlisted sentence (from PR #4 on) is the one way through
      assert.ok(rules(s).includes(`policy:${topic}`), s);
      assert.ok(rules(`- **${s}**`).includes(`policy:${topic}`), `list item: ${s}`);
    }
  }
});

test('claims of the shared matcher fail too (no forked pattern list)', () => {
  for (const s of ['Tư vấn miễn phí cho mọi quán.', 'Giao hàng toàn quốc.', 'Mở cửa T2 - CN.']) {
    assert.ok(fab.findFabricated(s).length > 0, `positive control: ${s}`);
    assert.ok(rules(s).includes('fabricated'), s);
  }
});

test('the shared allowlist decides confirmed facts: empty before PR #4, so "Bảo hành 1 năm." fails; listed sentences pass after', () => {
  if (fab.POLICY_ALLOWED_SENTENCES === undefined) {
    // The shared matcher accepts the confirmed "1 năm" on pages; the blog topic still blocks it.
    assert.ok(rules('Bảo hành 1 năm.').includes('policy:bao-hanh'));
    assert.ok(rules('Không có showroom.').includes('policy:showroom'));
  } else {
    for (const s of fab.POLICY_ALLOWED_SENTENCES) assert.deepEqual(gate(s), [], s);
  }
});

test('an injected allowlist exempts the exact sentence only, never a negated or extended one', () => {
  const allowedSentences = ['Bảo hành 1 năm.', 'Không có showroom.', 'Hàng lắp sẵn.'];
  for (const s of ['Bảo hành 1 năm.', 'bảo hành  1 năm', '- **Bảo hành 1 năm.**', 'Không có showroom.', 'Hàng lắp sẵn.']) {
    assert.deepEqual(gate(s, { allowedSentences }), [], s);
  }
  for (const s of ['Không bảo hành 1 năm.', 'Bảo hành 1 năm cho khung, 2 năm cho nệm.', 'Shop không có showroom.', 'Không có showroom ở TP.HCM.']) {
    assert.notDeepEqual(gate(s, { allowedSentences }), [], s);
  }
  assert.deepEqual(gate('Hàng lắp sẵn. Bảo hành 1 năm. Nhắn Zalo 0799169486.', { allowedSentences }), [], 'each sentence unit is checked on its own');
});

test('ordinary advice passes; the published fixture passes', () => {
  for (const s of ['Bàn cao 75 cm đi với ghế ngồi cao 45 cm.', 'Nhắn Zalo 0799169486 với mẫu và số lượng.', 'Bàn ghế không cần tự lắp.']) assert.deepEqual(gate(s), [], s);
  const { frontmatter, body } = readFixture('bai-mau-kiem-thu.md');
  const issues = checkPostContent({ file: 'f.md', body, frontmatter: [frontmatter.title, frontmatter.seoTitle, frontmatter.description, ...frontmatter.faq.flatMap((f) => [f.q, f.a])] }, fab);
  assert.deepEqual(issues, []);
});

test('sentence units: Markdown markers, links and table cells are stripped before comparing', () => {
  assert.deepEqual(sentenceUnits('## Tiêu đề\n\n- **Hàng lắp sẵn.** Xem [ghế](/san-pham/ghe-cafe/).\n| Mẫu | Giá |\n|---|---|\n| [Bàn](/x/) | 88.000 |'), [
    'Tiêu đề', 'Hàng lắp sẵn.', 'Xem ghế.', 'Mẫu', 'Giá', 'Bàn', '88.000',
  ]);
});
