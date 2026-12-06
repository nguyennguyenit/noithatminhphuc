// The old keyword topics of the blog content gate (BLOG_POLICY_TOPICS, `checkPostContent`) next to
// the gate the build runs (`checkPublishedPost` through selectPublishedPosts, with the catalog's
// prices and the shared `findFabricated` matcher), sentence by sentence: every sentence the old topic
// tests of tests/blog-content-gate.test.mjs block, their typography variants, the sentences they let
// through, and the policy sentences most likely to slip. Every sentence the old topics block is, for
// the build's gate, one of:
// - blocked too: listed in BLOCKED_BY_NEW, exactly;
// - a claim of src/data/shop-policy.json as stated or one of its other wordings (`stated-claim`), the
//   claim with the data's value in another form (CLAIM_OTHER_FORM), or a sentence with no policy in
//   it (OLD_OVERBLOCK);
// - a leftover: listed in LEFTOVERS, exactly, with the reason it passes. `needs-service-list`: a
//   service the shop does not offer, blocked once the owner lists it in `notOffered` of the data
//   (NOT_OFFERED_FIXTURE shows it); `cut-block`: a policy phrase cut between two blocks;
//   `needs-decision`: a policy sentence without a number that only the owner can rule on.
//   A block (paragraph, list item, quote, heading, table cell) is a hard sentence boundary, so a
//   phrase cut between two blocks is never read as one sentence: the cut-block rows are known holes
//   (the old topics block them, the build's gate does not), pinned until a later PR detects a cut
//   phrase when both blocks are a single word (or by the column header of a table). Where a
//   sentence ends is src/lib/blog/sentence-boundary.ts, tested on its own generated table in
//   tests/blog-gate-sentence-boundary.test.mjs.
// A leftover patched, or a new one, fails until both lists are updated; the old topics stay until
// LEFTOVERS is empty. Set GATE_TABLE=<path> to write the whole table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import * as fab from './helpers/fabricated-content.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import { blogPostSchema } from '../src/lib/blog/schema.ts';
import { selectPublishedPosts } from '../src/lib/blog/select-posts.ts';
import { BLOG_POLICY_TOPICS, checkPostContent, checkPublishedPost } from '../src/lib/blog/content-gate.ts';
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
  ...['Bảo hành bao lâu … ?', 'Bảo hành bao lâu ... ?', 'Bảo hành bao lâu …?', 'Bảo hành bao lâu … ？', 'Bảo hành bao lâu …？', 'Bảo hành bao lâu ! ?', 'Bảo hành bao lâu !?']
    .map((s) => ['punctuation before a question mark', s]),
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

/**
 * A list of services the shop does not offer, for the mechanism only: src/data/shop-policy.json has
 * no `notOffered` until the owner writes one, so the build's gate blocks none of these phrases.
 */
const NOT_OFFERED_FIXTURE = [
  { id: 'showroom', phrases: ['showroom', 'phòng trưng bày'] },
  { id: 'giao-lap', phrases: ['giao lắp', 'giao và lắp', 'lắp đặt'] },
  { id: 'dong-kiem', phrases: ['đồng kiểm'] },
  { id: 'hoan-tien', phrases: ['hoàn tiền', 'đổi trả'] },
];
/** Every catalog price, as selectPublishedPosts passes them. */
const PRICES = [...new Set(MODELS.flatMap((m) => [m.priceFrom, ...m.options.map((o) => o.priceFrom)]))];

/** Rules of checkPublishedPost on `body` with NOT_OFFERED_FIXTURE as the list, the frontmatter as the build passes it. */
async function fixtureRules(body) {
  const html = await renderMarkdown(body);
  const issues = checkPublishedPost({ file: FILE, html, frontmatter: [DATA.title, '', DATA.description] }, fab, { prices: PRICES, notOffered: NOT_OFFERED_FIXTURE });
  return [...new Set(issues.map((i) => i.rule))];
}

/** Why a leftover passes the build's gate (see the header). */
const REASONS = ['needs-service-list', 'cut-block', 'needs-decision'];

/** Old blocks, new passes, not a stated claim, the claim in another form or a sentence without policy: [body, reason]. */
const LEFTOVERS = [
  ['Đồng kiểm với shipper.', 'needs-service-list'],
  ['- **Đồng kiểm với shipper.**', 'needs-service-list'],
  ['## Đồng kiểm với shipper.', 'needs-service-list'],
  ['| A |\n|---|\n| Đồng kiểm với shipper. |', 'needs-service-list'],
  ['Lỗi thì đổi mới.', 'needs-decision'],
  ['- **Lỗi thì đổi mới.**', 'needs-decision'],
  ['## Lỗi thì đổi mới.', 'needs-decision'],
  ['| A |\n|---|\n| Lỗi thì đổi mới. |', 'needs-decision'],
  ['Ghé showroom để ngồi thử.', 'needs-service-list'],
  ['- **Ghé showroom để ngồi thử.**', 'needs-service-list'],
  ['## Ghé showroom để ngồi thử.', 'needs-service-list'],
  ['| A |\n|---|\n| Ghé showroom để ngồi thử. |', 'needs-service-list'],
  ['Giao lắp tận quán.', 'needs-service-list'],
  ['- **Giao lắp tận quán.**', 'needs-service-list'],
  ['## Giao lắp tận quán.', 'needs-service-list'],
  ['| A |\n|---|\n| Giao lắp tận quán. |', 'needs-service-list'],
  ['Giao & lắp trong ngày.', 'needs-service-list'],
  ['- **Giao & lắp trong ngày.**', 'needs-service-list'],
  ['## Giao & lắp trong ngày.', 'needs-service-list'],
  ['| A |\n|---|\n| Giao & lắp trong ngày. |', 'needs-service-list'],
  ['Lắp đặt tại chỗ cho quán.', 'needs-service-list'],
  ['- **Lắp đặt tại chỗ cho quán.**', 'needs-service-list'],
  ['## Lắp đặt tại chỗ cho quán.', 'needs-service-list'],
  ['| A |\n|---|\n| Lắp đặt tại chỗ cho quán. |', 'needs-service-list'],
  ['<span>show&#114;oom</span>', 'needs-service-list'],
  ['| Đặt | cọc |\n|---|---|\n| a | b |', 'cut-block'],
  ['Được kiểm\n\nhàng.', 'cut-block'],
  ['- Lỗi thì đổi\n- mới.', 'cut-block'],
  ['Giao\n\nlắp tận quán.', 'cut-block'],
  ['| Lắp đặt | tại chỗ |\n|---|---|\n| a | b |', 'needs-service-list'],
  ['Có giá\n\nsỉ.', 'cut-block'],
  ['- Giá\n- sỉ từ 10 ghế.', 'cut-block'],
  ['| Giá | sỉ |\n|---|---|\n| a | b |', 'cut-block'],
  ['Shop giao, lắp bàn ghế.', 'needs-service-list'],
  ['giao/lắp', 'needs-service-list'],
  ['giao,lắp', 'needs-service-list'],
  ['giao - lắp', 'needs-service-list'],
  ['giao & lắp', 'needs-service-list'],
  ['giao và lắp', 'needs-service-list'],
  ['Đổi, trả ghế nào cũng phải đo lại.', 'needs-service-list'],
  ['đồng kiểm', 'needs-service-list'],
  ['Đồng kiểm.', 'needs-service-list'],
  ['Shop hỗ trợ đồng kiểm tra sản phẩm cùng shipper.', 'needs-service-list'],
  ['Màu đồng kiểm với shipper.', 'needs-service-list'],
  ['đổi mới', 'needs-decision'],
  ['Bảo hành 1 năm.\n\nBảo\n\nhành 2 năm.', 'cut-block'],
  ['Giao lắp tận nhà.', 'needs-service-list'],
  ['Đồng kiểm với shipper trước khi nhận.', 'needs-service-list'],
  ['Đồng kiểm hàng khi nhận.', 'needs-service-list'],
  ['Ghé showroom.', 'needs-service-list'],
  ['Showroom ở Bình Dương.', 'needs-service-list'],
  ['Có phòng trưng bày tại Bình Dương.', 'needs-service-list'],
  ['Hoàn tiền nếu không vừa ý.', 'needs-service-list'],
  ['Tiền cọc tuỳ đơn.', 'needs-decision'],
  ['Đổi trả dễ dàng.', 'needs-service-list'],
];

/** Old blocks, new blocks too. */
const BLOCKED_BY_NEW = [
  'Có COD toàn bộ đơn.',
  '- **Có COD toàn bộ đơn.**',
  '## Có COD toàn bộ đơn.',
  '| A |\n|---|\n| Có COD toàn bộ đơn. |',
  'Thanh toán khi nhận hàng.',
  '- **Thanh toán khi nhận hàng.**',
  '## Thanh toán khi nhận hàng.',
  '| A |\n|---|\n| Thanh toán khi nhận hàng. |',
  'Đặt cọc 30% khi chốt đơn.',
  '- **Đặt cọc 30% khi chốt đơn.**',
  '## Đặt cọc 30% khi chốt đơn.',
  '| A |\n|---|\n| Đặt cọc 30% khi chốt đơn. |',
  'Được kiểm hàng trước khi trả tiền.',
  '- **Được kiểm hàng trước khi trả tiền.**',
  '## Được kiểm hàng trước khi trả tiền.',
  '| A |\n|---|\n| Được kiểm hàng trước khi trả tiền. |',
  'Đổi trả trong 7 ngày.',
  '- **Đổi trả trong 7 ngày.**',
  '## Đổi trả trong 7 ngày.',
  '| A |\n|---|\n| Đổi trả trong 7 ngày. |',
  'Bảo hành 2 năm.',
  '- **Bảo hành 2 năm.**',
  '## Bảo hành 2 năm.',
  '| A |\n|---|\n| Bảo hành 2 năm. |',
  'Bảo hành bao lâu?',
  '- **Bảo hành bao lâu?**',
  '## Bảo hành bao lâu?',
  '| A |\n|---|\n| Bảo hành bao lâu? |',
  'Có giá sỉ cho quán.',
  '- **Có giá sỉ cho quán.**',
  '## Có giá sỉ cho quán.',
  '| A |\n|---|\n| Có giá sỉ cho quán. |',
  'Giá sỉ từ 10 ghế.',
  '- **Giá sỉ từ 10 ghế.**',
  '## Giá sỉ từ 10 ghế.',
  '| A |\n|---|\n| Giá sỉ từ 10 ghế. |',
  'Đặt\ncọc 30%.',
  'Đặt\r\ncọc 30%.',
  'Đặt&nbsp;cọc 30%.',
  'Đặt cọc 30%.',
  'Đặt cọc 30%.',
  'Đặt\tcọc 30%.',
  'Đặt cọc 30%.',
  'Đặt cọc 30%.',
  '&#272;&#7863;t c&#7885;c 30%.',
  '- **Đặt\n  cọc** 30%.',
  '> Đặt\n> cọc 30%.',
  'Shop có show&#114;oom.',
  'Shop có show&#x72;oom.',
  'Shop có show&#X72;oom.',
  'Không\nBảo hành 1 năm.',
  'Không&#10;&#10;Bảo hành 1 năm.',
  'Không&NewLine;&NewLine;Bảo hành 1 năm.',
  'Không  Bảo hành 1 năm.',
  'Không&#124; Bảo hành 1 năm.',
  'Không&nbsp;Bảo hành 1 năm.',
  '> Không\n> Bảo hành 1 năm.',
  '> Không\nBảo hành 1 năm.',
  '- Không\n  Bảo hành 1 năm.',
  '**Không**\nbảo hành 1 năm.',
  'Không​Bảo hành 1 năm.',
  'Đặt <em>cọc</em> 30%.',
  '<p>Đặt <strong>c</strong>ọc 30%.</p>',
  'Shop có show<span>room</span>.',
  'Shop có <a href="/x">show</a>room.',
  'Shop có show‎room.',
  'Shop có show‏room.',
  'Shop có show​room.',
  'Shop có show⁠room.',
  'Shop có show­room.',
  'Shop có show&shy;room.',
  'Shop có show﻿room.',
  'Shop có show͏room.',
  'Shop có show⁦room.',
  'đ͏ặt cọc 30%',
  'đặt cọ&NegativeThinSpace;c 30%',
  'Đặt&NegativeThinSpace;cọc 30%.',
  'Đặt​cọc 30%.',
  'Đặt⁠cọc 30%.',
  'Đặt­cọc 30%.',
  'đặt c‍ọc 30%',
  'Đặt\n\ncọc 30%.',
  '- Đặt\n- cọc 30%.',
  '## Đặt\ncọc 30%.',
  'Đặt-cọc 30%.',
  'Đặt_cọc 30%.',
  'Đặt — cọc 30%.',
  'Đặt -\n\ncọc 30%.',
  'COD',
  'Thanh toán COD.',
  'Có COD.',
  '- thanh toán\n- khi nhận hàng',
  'Đổi\n\ntrả 7 ngày.',
  'Shop hỗ trợ đổi/trả trong 30 ngày.',
  'Shop hỗ trợ đổi và trả trong 30 ngày.',
  'Shop hỗ trợ đổi & trả trong 30 ngày.',
  'Shop nhận đặt/cọc 50%.',
  'Shop nhận đặt & cọc 50%.',
  'Shop nhận đặt và cọc 50%.',
  'Không bảo hành 1 năm.',
  'Bảo hành 1 năm cho khung, 2 năm cho nệm.',
  'Shop không có showroom.',
  'Không có showroom ở TP.HCM.',
  'Đặt\n\nBảo hành 1 năm.\n\ncọc 30%.',
  'Thanh toán COD toàn quốc.',
  'Trả hàng miễn phí.',
  'Bảo hành bao lâu … ?',
  'Bảo hành bao lâu ... ?',
  'Bảo hành bao lâu …?',
  'Bảo hành bao lâu … ？',
  'Bảo hành bao lâu …？',
  'Bảo hành bao lâu ! ?',
  'Bảo hành bao lâu !?',
];

const describe = (body) => JSON.stringify(body);
const unique = (bodies) => [...new Set(bodies)].sort();

/** Every row of the comparison, with its kind. */
const ROWS = await (async () => {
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
  return rows;
})();
const bodiesOf = (kind) => unique(ROWS.filter((r) => r.kind === kind).map((r) => r.body));

test('old topics vs the build gate: every sentence the old topics block is blocked, a stated claim, the claim in another form, no policy, or a leftover', () => {
  if (process.env.GATE_TABLE) {
    const reason = new Map(LEFTOVERS);
    const counts = Object.entries(Object.groupBy(ROWS, (r) => r.kind)).map(([k, v]) => `${k}: ${v.length}`).join(', ');
    const lines = ROWS.map((r) => [r.kind.padEnd(16), (r.oldRules.join(',') || 'PASS').padEnd(28), (r.newRules.join(',') || 'PASS').padEnd(28), (reason.get(r.body) ?? '').padEnd(18), r.group.padEnd(30), describe(r.body)].join(' | '));
    writeFileSync(process.env.GATE_TABLE, [`rows: ${ROWS.length}; ${counts}`, ['kind'.padEnd(16), 'old (checkPostContent)'.padEnd(28), 'new (checkPublishedPost)'.padEnd(28), 'reason'.padEnd(18), 'group'.padEnd(30), 'body'].join(' | '), ...lines, ''].join('\n'));
  }
  // Positive controls: the old topics are all exercised, and the comparison sees both sides.
  assert.deepEqual(Object.keys(FORBIDDEN).sort(), BLOG_POLICY_TOPICS.map((t) => t.topic).sort());
  for (const [, body] of BLOCKED_BY_OLD) {
    assert.ok(ROWS.find((r) => r.body === body).oldRules.some((x) => x.startsWith('policy:')), `old topics block ${describe(body)}`);
  }
  assert.ok(ROWS.some((r) => r.kind === 'both-block') && ROWS.some((r) => r.kind === 'stated-claim'));
  for (const body of [...CLAIM_OTHER_FORM, ...OLD_OVERBLOCK]) assert.ok(ROWS.some((r) => r.body === body && ['claim-other-form', 'old-overblock'].includes(r.kind)), describe(body));
  for (const body of NEW_STRICTER) assert.equal(ROWS.find((r) => r.body === body).kind, 'new-only', describe(body));
  // Valid sentences: neither gate blocks them.
  assert.deepEqual(ROWS.filter((r) => r.group.startsWith('valid') && r.kind !== 'both-pass').map((r) => [r.body, r.oldRules, r.newRules]), []);
});

test('blocked by the build gate: exactly the listed sentences of the old topics, markup, typography and block cuts included', () => {
  assert.deepEqual(bodiesOf('both-block'), unique(BLOCKED_BY_NEW));
});

test('leftovers: exactly the listed sentences, each with a known reason', () => {
  for (const [body, reason] of LEFTOVERS) assert.ok(REASONS.includes(reason), `${describe(body)}: ${reason}`);
  assert.equal(new Set(LEFTOVERS.map(([body]) => body)).size, LEFTOVERS.length, 'each leftover listed once');
  assert.deepEqual(bodiesOf('HOLE'), unique(LEFTOVERS.map(([body]) => body)));
});

test('leftovers by reason', () => {
  const counts = Object.fromEntries(REASONS.map((r) => [r, LEFTOVERS.filter(([, reason]) => reason === r).length]));
  assert.deepEqual(counts, { 'needs-service-list': 41, 'cut-block': 8, 'needs-decision': 6 });
});

test('a list of services the shop does not offer blocks exactly the leftovers waiting for it: needs-service-list and nothing else', async () => {
  for (const [body, reason] of LEFTOVERS) {
    const rules = await fixtureRules(body);
    if (reason === 'needs-service-list') assert.ok(rules.includes('policy-not-offered'), `${describe(body)} → ${JSON.stringify(rules)}`);
    else assert.deepEqual(rules, [], `${describe(body)} (${reason})`);
  }
});

/**
 * Outside the table: the claim asked back with end punctuation before its "?" is a question, not
 * the stated claim, so the build's gate blocks it like the old topics. (With the claims allowlisted
 * the old topics read it as the stated claim; the table would count it `stated-claim`.)
 */
const CLAIM_ASKED_AFTER_PUNCTUATION = ['Bảo hành 1 năm … ?', 'Bảo hành 1 năm ... ?', 'Bảo hành 1 năm …?', 'Bảo hành 1 năm … ？'];

test('the claim asked back after end punctuation is blocked by both gates', async () => {
  for (const body of CLAIM_ASKED_AFTER_PUNCTUATION) {
    const r = await compare(body);
    assert.ok(r.newRules.includes('policy-claim'), `${describe(body)} is blocked by the build gate: ${JSON.stringify(r.newRules)}`);
    assert.ok(r.oldRules.includes('policy:bao-hanh'), `${describe(body)} is blocked by the old topics`);
  }
});

/** Punctuation right after a "?" ends the question; the claim after it is still a stated claim. */
const AFTER_QUESTION_MARK = [
  ['Bảo hành bao lâu? …Xem chi tiết.', 'block'],
  ['Bảo hành bao lâu? !Xem chi tiết.', 'block'],
  ['Bảo hành bao lâu? …Bảo hành 1 năm.', 'pass'],
];

test('punctuation right after a question mark: the question stays a policy question, the claim after it stays a stated claim', async () => {
  for (const [body, expected] of AFTER_QUESTION_MARK) {
    const { newRules: rules } = await compare(body);
    assert.equal(rules.length > 0 ? 'block' : 'pass', expected, `${describe(body)} → ${JSON.stringify(rules)}`);
  }
});

/**
 * Known leftovers, kept on Trà's decisions (07/12 00:27 for the table cells, 07/12 02:08 for every
 * block): a block is a hard sentence boundary, so a policy phrase cut between two blocks is not read
 * as the uncut sentence. Joining blocks blocked valid posts (a list of claims with no full stop, then
 * a price sentence or a policy question and its answer), so the cut forms pass the build's gate; the
 * old topics still block them, and stay until LEFTOVERS is empty. A later PR should detect a cut
 * phrase only when both blocks are a single word (or by the column header of a table), never by
 * joining every block. The first four are in LEFTOVERS as `cut-block`; the others are outside the
 * table (a question cut in two, a phrase cut in three, the claim cut by its value).
 */
const CUT_BY_BLOCKS = [
  ['| Đặt | cọc |\n|---|---|\n| a | b |', 'policy:dat-coc'],
  ['| Giá | sỉ |\n|---|---|\n| a | b |', 'policy:gia-si'],
  ['Được kiểm\n\nhàng.', 'policy:kiem-hang'],
  ['- Giá\n- sỉ từ 10 ghế.', 'policy:gia-si'],
  ['Bảo\n\nhành bao lâu?', 'policy:bao-hanh'],
  ['- Bảo\n- hành bao lâu?', 'policy:bao-hanh'],
  ['Bảo\n\nhành\n\n2 năm.', 'policy:bao-hanh'],
  ['- Bảo\n- hành\n- 2 năm.', 'policy:bao-hanh'],
  ['Bảo hành\n\n1 năm.', 'policy:bao-hanh'],
];

test('known, waiting for a later PR: a policy phrase or question cut between blocks still passes the build gate; the old topics still block it', async () => {
  for (const [body, topic] of CUT_BY_BLOCKS) {
    const r = await compare(body);
    assert.deepEqual(r.newRules, [], `${describe(body)} passes the build gate`);
    assert.ok(r.oldRules.includes(topic), `${describe(body)} is blocked by the old topics: ${JSON.stringify(r.oldRules)}`);
  }
});

/**
 * A question whose answer is cut between two blocks is not answered: the next block alone is not the
 * claim, so the build's gate blocks it (stricter than a post that writes the answer in one block).
 */
test('a policy question answered by a claim cut between two blocks is blocked: the answer must be one block', async () => {
  for (const body of ['Bảo hành bao lâu?\n\nBảo hành\n\n1 năm.', '- Bảo hành bao lâu?\n- Bảo hành\n- 1 năm.']) {
    assert.ok((await compare(body)).newRules.includes('policy-claim'), describe(body));
  }
});
