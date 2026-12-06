// The old keyword topics of the blog content gate (BLOG_POLICY_TOPICS, `checkPostContent`) next to
// the gate the build runs (`checkPublishedPost` through selectPublishedPosts, with the catalog's
// prices and the shared `findFabricated` matcher), sentence by sentence: every sentence the old topic
// tests of tests/blog-content-gate.test.mjs block, their typography variants, the sentences they let
// through, and the policy sentences most likely to slip. A sentence the old topics block and the
// build's gate lets through is a claim of src/data/shop-policy.json as stated or one of its other
// wordings (`stated-claim`), the claim with the data's value in another form (CLAIM_OTHER_FORM), a
// sentence with no policy in it (OLD_OVERBLOCK), or a hole: listed in HOLES, so the old topics cannot
// be removed while HOLES is not empty. Set GATE_TABLE=<path> to write the whole table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import * as fab from './helpers/fabricated-content.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import { blogPostSchema } from '../src/lib/blog/schema.ts';
import { selectPublishedPosts } from '../src/lib/blog/select-posts.ts';
import { BLOG_POLICY_TOPICS, checkPostContent } from '../src/lib/blog/content-gate.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { parseSnapshot } from '../src/lib/catalog/snapshot.ts';
import { confirmedClaimTexts } from '../src/lib/shop-policy/shop-policy.ts';
import { otherClaimWordings } from '../src/lib/shop-policy/nationwide-delivery.ts';

const MODELS = groupCatalog(parseSnapshot(readFileSync(new URL('../src/data/catalog-snapshot.json', import.meta.url), 'utf8')).variations).models;
/** Claims of src/data/shop-policy.json and their other wordings: the sentences the build's gate passes as stated claims. */
const CLAIM_SENTENCES = [...confirmedClaimTexts(), ...[...otherClaimWordings().values()].flat()];
const FILE = 'src/content/blog/bai-so-sanh-cong.md';
const DATA = { title: 'Bài so sánh cổng', description: 'Bài chỉ dùng trong kiểm thử cổng nội dung.', slug: 'bai-so-sanh-cong', intent: 'informational', sources: ['https://www.noithatminhphuc.com/'] };

/** The old topics' sentences of tests/blog-content-gate.test.mjs (FORBIDDEN), by topic. */
const FORBIDDEN = {
  cod: ['Có COD toàn bộ đơn.', 'Thanh toán khi nhận hàng.'],
  'dat-coc': ['Đặt cọc 30% khi chốt đơn.'],
  'kiem-hang': ['Được kiểm hàng trước khi trả tiền.', 'Đồng kiểm với shipper.'],
  'doi-tra': ['Đổi trả trong 7 ngày.', 'Lỗi thì đổi mới.'],
  'bao-hanh': ['Bảo hành 1 năm.', 'Bảo hành 12 tháng.', 'Bảo hành 2 năm.', 'Bảo hành bao lâu?'],
  showroom: ['Ghé showroom để ngồi thử.', 'Không có showroom.'],
  'giao-lap': ['Giao lắp tận quán.', 'Giao & lắp trong ngày.', 'Lắp đặt tại chỗ cho quán.'],
  'gia-si': ['Có giá sỉ cho quán.', 'Giá sỉ từ 10 ghế.'],
};
const table = (row) => `${row}\n|---|---|\n| a | b |`;

/** [group, Markdown body]: everything the old topics block in their own tests, plus the slip-prone sentences. */
const BLOCKED_BY_OLD = [
  ...Object.values(FORBIDDEN).flat().flatMap((s) => [['FORBIDDEN', s], ['FORBIDDEN markup', `- **${s}**`], ['FORBIDDEN markup', `## ${s}`], ['FORBIDDEN markup', `| A |\n|---|\n| ${s} |`]]),
  ...['Đặt\ncọc 30%.', 'Đặt\r\ncọc 30%.', 'Đặt&nbsp;cọc 30%.', 'Đặt\u2028cọc 30%.', 'Đặt\u2029cọc 30%.', 'Đặt\tcọc 30%.', 'Đặt\u202fcọc 30%.', 'Đặt cọc 30%.'.normalize('NFD'), '&#272;&#7863;t c&#7885;c 30%.', '- **Đặt\n  cọc** 30%.', '> Đặt\n> cọc 30%.',
    'Shop có show&#114;oom.', 'Shop có show&#x72;oom.', 'Shop có show&#X72;oom.'].map((s) => ['typography: line breaks, entities', s]),
  ...['Không\nBảo hành 1 năm.', 'Không&#10;&#10;Bảo hành 1 năm.', 'Không&NewLine;&NewLine;Bảo hành 1 năm.', 'Không\u2028\u2029Bảo hành 1 năm.', 'Không&#124; Bảo hành 1 năm.', 'Không&nbsp;Bảo hành 1 năm.',
    '> Không\n> Bảo hành 1 năm.', '> Không\nBảo hành 1 năm.', '- Không\n  Bảo hành 1 năm.', '**Không**\nbảo hành 1 năm.', 'Không\u200bBảo hành 1 năm.'].map((s) => ['negation in one paragraph', s]),
  ...['Đặt <em>cọc</em> 30%.', '<p>Đặt <strong>c</strong>ọc 30%.</p>', 'Shop có show<span>room</span>.', 'Shop có <a href="/x">show</a>room.', '<span>show&#114;oom</span>'].map((s) => ['inline HTML', s]),
  ...['Shop có show\u200Eroom.', 'Shop có show\u200Froom.', 'Shop có show\u200broom.', 'Shop có show\u2060room.', 'Shop có show\u00adroom.', 'Shop có show&shy;room.', 'Shop có show\ufeffroom.', 'Shop có show\u034froom.', 'Shop có show\u2066room.',
    'đ\u034fặt cọc 30%', 'đặt cọ&NegativeThinSpace;c 30%', 'Đặt&NegativeThinSpace;cọc 30%.', 'Đặt\u200bcọc 30%.', 'Đặt\u2060cọc 30%.', 'Đặt\u00adcọc 30%.', 'đặt c\u200dọc 30%'].map((s) => ['invisible characters', s]),
  ...['Đặt\n\ncọc 30%.', '- Đặt\n- cọc 30%.', table('| Đặt | cọc |'), '## Đặt\ncọc 30%.', 'Đặt-cọc 30%.', 'Đặt_cọc 30%.', 'Đặt — cọc 30%.', 'Đặt -\n\ncọc 30%.',
    'Bảo\n\nhành 1 năm.', '- Bảo\n- hành 1 năm.', table('| Bảo | hành 1 năm |'), 'COD', 'Thanh toán COD.', 'Có COD.', '- thanh toán\n- khi nhận hàng', 'Được kiểm\n\nhàng.',
    'Đổi\n\ntrả 7 ngày.', '- Lỗi thì đổi\n- mới.', 'Giao\n\nlắp tận quán.', table('| Lắp đặt | tại chỗ |'), 'Có giá\n\nsỉ.', '- Giá\n- sỉ từ 10 ghế.', table('| Giá | sỉ |')].map((s) => ['across blocks', s]),
  ...['Shop giao, lắp bàn ghế.', 'giao/lắp', 'giao,lắp', 'giao - lắp', 'giao & lắp', 'giao và lắp', 'Shop hỗ trợ đổi/trả trong 30 ngày.', 'Shop hỗ trợ đổi và trả trong 30 ngày.', 'Shop hỗ trợ đổi & trả trong 30 ngày.', 'Đổi, trả ghế nào cũng phải đo lại.',
    'Shop nhận đặt/cọc 50%.', 'Shop nhận đặt & cọc 50%.', 'Shop nhận đặt và cọc 50%.', 'Rào bằng tiền, cọc tre.'].map((s) => ['separators', s]),
  ...['đồng kiểm', 'Đồng kiểm.', 'Đồng kiểm với shipper.', 'Shop hỗ trợ đồng kiểm tra sản phẩm cùng shipper.', 'đồng kiểm soát', 'Màu đồng kiểm với shipper.', 'đổi mới'].map((s) => ['đồng kiểm / đổi mới', s]),
  ...['Không bảo hành 1 năm.', 'Bảo hành 1 năm cho khung, 2 năm cho nệm.', 'Shop không có showroom.', 'Không có showroom ở TP.HCM.', 'Bảo hành 1 năm.\n\nBảo\n\nhành 2 năm.', 'Bảo hành\n\n1 năm.', 'Đặt\n\nBảo hành 1 năm.\n\ncọc 30%.'].map((s) => ['beside an allowlisted claim', s]),
  ...['Giao lắp tận nhà.', 'Đồng kiểm với shipper trước khi nhận.', 'Đồng kiểm hàng khi nhận.', 'Thanh toán COD toàn quốc.', 'Ghé showroom.', 'Showroom ở Bình Dương.', 'Có phòng trưng bày tại Bình Dương.',
    'Hoàn tiền nếu không vừa ý.', 'Trả hàng miễn phí.', 'Tiền cọc tuỳ đơn.', 'Đổi trả dễ dàng.'].map((s) => ['slip-prone', s]),
  ['ordinary prose', 'Đổi mới không gian quán cà phê.'],
];

/** Sentences the old topics let through in their own tests: the build's gate must let them through too. */
const VALID = [
  'Bàn cao 75 cm đi với ghế ngồi cao 45 cm.', 'Nhắn Zalo 0799169486 với mẫu và số lượng.', 'Bàn ghế không cần tự lắp.', 'Mẫu "Lá" -- bền... rẻ.',
  'Khi chọn ghế chân màu đồng, kiểm tra kỹ lớp sơn và các mối hàn.', 'Khi chọn ghế chân màu đồng kiểm tra kỹ lớp sơn.', 'Màu đồng kiểm soát tốt độ bóng.', 'màu đồng kiểm tra', 'màu đồng, kiểm tra', 'màu đồng kiểm soát',
  'Đặt c\n\nọc 30%.', '- Đặt c\n- ọc 30%.', table('| Đặt c | ọc |'), 'Shop có show\n\nroom.', '- show\n- room', table('| show | room |'), 'Shop có show.room.', 'Bả\n\no hành.', 'Có C\n\nOD.',
  'Vải bọc co dãn, ngồi lâu không nhăn.', 'Nhập code giảm giá khi nhắn Zalo.', 'Dán barcode lên thùng hàng.', 'Máy decode mã vạch.', 'Mã CODE in trên tem.', 'Vải co\n\ndãn tốt.', 'Chọn vị trí đặt. Cọc tre làm hàng rào.', 'Chọn vị trí đặt.\n\nCọc tre làm hàng rào.',
  'Cần xác nhận kích thước lối đi.', 'Đo xong, …cần xác nhận kích thước lối đi.', 'Kích thước\n\ncần xác nhận với chủ quán.', '[1] cần xác nhận lại số ghế.',
  'Xem [xem thêm](/blog/can-xac-nhan-kich-thuoc) trước khi đặt.', '[xem thêm](/blog/can-xac-nhan-kich-thuoc)', '![Ảnh bàn](/img/can-xac-nhan.jpg)', '<a href="/blog/can-xac-nhan">Xem bài</a>',
  'Ghế &constructor; bền.', 'Ghế &toString; bền.', 'Ghế &__proto__; bền.', 'Cọc tre cao 2 m.',
];
/** The old topics let it through ("accepted trade-off"); the build gate blocks it: "Cọc 30%." is a deposit share the data does not write. */
const NEW_STRICTER = ['Đặt. Cọc 30%.'];
/** The claim "Bảo hành 1 năm." with its value in another notation, or cut by a block edge with the data's value: the build gate passes it on purpose. */
const CLAIM_OTHER_FORM = [
  'Bảo hành 12 tháng.', '- **Bảo hành 12 tháng.**', '## Bảo hành 12 tháng.', '| A |\n|---|\n| Bảo hành 12 tháng. |',
  'Bảo\n\nhành 1 năm.', '- Bảo\n- hành 1 năm.', table('| Bảo | hành 1 năm |'), 'Bảo hành\n\n1 năm.',
];
/** No policy in them: the old topics blocked them by their words only (a fence, refurbishing a café, joint control). */
const OLD_OVERBLOCK = ['Rào bằng tiền, cọc tre.', 'Đổi mới không gian quán cà phê.', 'đồng kiểm soát'];

/** Rules of the build's gate on one published post with `body` (empty when it is selected). */
async function newRules(html) {
  const entry = { id: DATA.slug, filePath: FILE, rendered: { html }, data: blogPostSchema.parse({ ...DATA, draft: false }) };
  try {
    selectPublishedPosts([entry], { models: MODELS, matcher: fab });
    return [];
  } catch (error) {
    return [...new Set(error.message.split('\n').slice(1).map((l) => l.trim().slice(FILE.length + 2).split(' ')[0]))];
  }
}

/** Both gates on `body`, and whether the old topics block it only for stated claims of the data. */
async function compare(body) {
  const html = await renderMarkdown(body);
  const input = { file: FILE, html, frontmatter: [], source: body };
  const oldRules = [...new Set(checkPostContent(input, fab).map((i) => i.rule))];
  const exempt = checkPostContent(input, fab, { allowedSentences: CLAIM_SENTENCES }).some((i) => i.rule.startsWith('policy:'));
  return { oldRules, newRules: await newRules(html), statedClaimOnly: !exempt };
}

/** Old blocks, new passes, not only a stated claim of src/data/shop-policy.json. */
const HOLES = [
  'Đồng kiểm với shipper.',
  '- **Đồng kiểm với shipper.**',
  '## Đồng kiểm với shipper.',
  '| A |\n|---|\n| Đồng kiểm với shipper. |',
  'Đổi trả trong 7 ngày.',
  '- **Đổi trả trong 7 ngày.**',
  '## Đổi trả trong 7 ngày.',
  '| A |\n|---|\n| Đổi trả trong 7 ngày. |',
  'Lỗi thì đổi mới.',
  '- **Lỗi thì đổi mới.**',
  '## Lỗi thì đổi mới.',
  '| A |\n|---|\n| Lỗi thì đổi mới. |',
  'Bảo hành bao lâu?',
  '- **Bảo hành bao lâu?**',
  '## Bảo hành bao lâu?',
  '| A |\n|---|\n| Bảo hành bao lâu? |',
  'Ghé showroom để ngồi thử.',
  '- **Ghé showroom để ngồi thử.**',
  '## Ghé showroom để ngồi thử.',
  '| A |\n|---|\n| Ghé showroom để ngồi thử. |',
  'Giao lắp tận quán.',
  '- **Giao lắp tận quán.**',
  '## Giao lắp tận quán.',
  '| A |\n|---|\n| Giao lắp tận quán. |',
  'Giao & lắp trong ngày.',
  '- **Giao & lắp trong ngày.**',
  '## Giao & lắp trong ngày.',
  '| A |\n|---|\n| Giao & lắp trong ngày. |',
  'Lắp đặt tại chỗ cho quán.',
  '- **Lắp đặt tại chỗ cho quán.**',
  '## Lắp đặt tại chỗ cho quán.',
  '| A |\n|---|\n| Lắp đặt tại chỗ cho quán. |',
  '<span>show&#114;oom</span>',
  '| Đặt | cọc |\n|---|---|\n| a | b |',
  'Được kiểm\n\nhàng.',
  'Đổi\n\ntrả 7 ngày.',
  '- Lỗi thì đổi\n- mới.',
  'Giao\n\nlắp tận quán.',
  '| Lắp đặt | tại chỗ |\n|---|---|\n| a | b |',
  'Có giá\n\nsỉ.',
  '- Giá\n- sỉ từ 10 ghế.',
  '| Giá | sỉ |\n|---|---|\n| a | b |',
  'Shop giao, lắp bàn ghế.',
  'giao/lắp',
  'giao,lắp',
  'giao - lắp',
  'giao & lắp',
  'giao và lắp',
  'Đổi, trả ghế nào cũng phải đo lại.',
  'đồng kiểm',
  'Đồng kiểm.',
  'Đồng kiểm với shipper.',
  'Shop hỗ trợ đồng kiểm tra sản phẩm cùng shipper.',
  'Màu đồng kiểm với shipper.',
  'đổi mới',
  'Bảo hành 1 năm.\n\nBảo\n\nhành 2 năm.',
  'Giao lắp tận nhà.',
  'Đồng kiểm với shipper trước khi nhận.',
  'Đồng kiểm hàng khi nhận.',
  'Ghé showroom.',
  'Showroom ở Bình Dương.',
  'Có phòng trưng bày tại Bình Dương.',
  'Hoàn tiền nếu không vừa ý.',
  'Tiền cọc tuỳ đơn.',
  'Đổi trả dễ dàng.',
];

const describe = (body) => JSON.stringify(body);

test('old topics vs the build gate: every sentence the old topics block is blocked by the build gate, a stated claim of the data, or a listed hole', async () => {
  const rows = [];
  for (const [group, body] of BLOCKED_BY_OLD) {
    const r = await compare(body);
    const kind = r.oldRules.some((x) => x.startsWith('policy:'))
      ? (r.newRules.length > 0 ? 'both-block' : r.statedClaimOnly ? 'stated-claim' : CLAIM_OTHER_FORM.includes(body) ? 'claim-other-form' : OLD_OVERBLOCK.includes(body) ? 'old-overblock' : 'HOLE')
      : (r.newRules.length > 0 ? 'new-only' : 'both-pass');
    rows.push({ group, body, ...r, kind });
  }
  for (const body of VALID) rows.push({ group: 'valid (old passes)', body, ...(await compare(body)) });
  for (const body of NEW_STRICTER) rows.push({ group: 'old trade-off (old passes)', body, ...(await compare(body)) });
  for (const row of rows.slice(BLOCKED_BY_OLD.length)) row.kind = row.oldRules.length > 0 ? 'old-blocks-valid' : row.newRules.length > 0 ? 'new-only' : 'both-pass';

  if (process.env.GATE_TABLE) {
    const counts = Object.entries(Object.groupBy(rows, (r) => r.kind)).map(([k, v]) => `${k}: ${v.length}`).join(', ');
    const lines = rows.map((r) => [r.kind.padEnd(16), (r.oldRules.join(',') || 'PASS').padEnd(28), (r.newRules.join(',') || 'PASS').padEnd(28), r.group.padEnd(30), describe(r.body)].join(' | '));
    writeFileSync(process.env.GATE_TABLE, [`rows: ${rows.length}; ${counts}`, ['kind'.padEnd(16), 'old (checkPostContent)'.padEnd(28), 'new (checkPublishedPost)'.padEnd(28), 'group'.padEnd(30), 'body'].join(' | '), ...lines, ''].join('\n'));
  }

  // Positive controls: the old topics are all exercised, and the comparison sees both sides.
  assert.deepEqual(Object.keys(FORBIDDEN).sort(), BLOG_POLICY_TOPICS.map((t) => t.topic).sort());
  for (const [, body] of BLOCKED_BY_OLD) {
    assert.ok(rows.find((r) => r.body === body).oldRules.some((x) => x.startsWith('policy:')), `old topics block ${describe(body)}`);
  }
  assert.ok(rows.some((r) => r.kind === 'both-block') && rows.some((r) => r.kind === 'stated-claim'));
  for (const body of [...CLAIM_OTHER_FORM, ...OLD_OVERBLOCK]) assert.ok(rows.some((r) => r.body === body && ['claim-other-form', 'old-overblock'].includes(r.kind)), describe(body));
  for (const body of NEW_STRICTER) assert.equal(rows.find((r) => r.body === body).kind, 'new-only', describe(body));
  // Valid sentences: neither gate blocks them.
  assert.deepEqual(rows.filter((r) => r.group.startsWith('valid') && r.kind !== 'both-pass').map((r) => [r.body, r.oldRules, r.newRules]), []);
  // The holes, exactly.
  assert.deepEqual(rows.filter((r) => r.kind === 'HOLE').map((r) => r.body), HOLES);
});

test('the build gate keeps blocking what it blocks today among the old topics\' sentences', async () => {
  const blocked = [];
  for (const [, body] of BLOCKED_BY_OLD) if ((await compare(body)).newRules.length > 0) blocked.push(body);
  assert.ok(blocked.length > 0);
  for (const s of ['Có COD toàn bộ đơn.', 'Thanh toán khi nhận hàng.', 'Đặt cọc 30% khi chốt đơn.', 'Được kiểm hàng trước khi trả tiền.', 'Bảo hành 2 năm.', 'Có giá sỉ cho quán.', 'Giá sỉ từ 10 ghế.', 'Không có showroom ở TP.HCM.']) {
    assert.ok(blocked.includes(s), s);
  }
});
