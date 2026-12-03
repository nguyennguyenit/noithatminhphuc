// "Fix switched off -> red": every leak reported against the copy gate, run on the frozen leaky
// reference (tests/fixtures/legacy-sentence-units.mjs, the gate at 1e14716e) and on the current gate.
// Each must pass the reference (the leak is real) and be caught now (the parse5 rewrite closes it).
//   round 1: leaked through the cut before sentenceUnits (legacyFindFabricated `normalize: false`);
//   round 2: leaked through the hand-written sentenceUnits of 1e14716e (regex tags, entity table,
//            U+E000 sentinel, BLOCK_TAGS with form controls and <title>).
//   round 4: leaked through the findFabricated of ae75f8a (legacyNewlineFindFabricated): units joined
//            with "\n", so a claim cut by a block boundary did not match, and an allowlist sentence
//            next to a qualifier in its own block was left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findFabricated } from './helpers/fabricated-content.mjs';
import { POLICY_ROUTES } from './helpers/policy-routes.mjs';
import { checkContent, contentUnits } from './helpers/policy-checker.mjs';
import { htmlUnits } from './helpers/sentence-units.mjs';
import { legacyCopyUnits, legacyFindFabricated, legacyNewlineFindFabricated, legacySentenceUnits } from './fixtures/legacy-sentence-units.mjs';

const ROUND_1 = [
  'Không bảo hành <strong>1 năm.</strong>', 'Không <span>bảo hành 1 năm.</span>', 'Không bảo hành <strong><em>1 năm.</em></strong>',
  'Không bảo hành <STRONG><Em class="x">1 năm.</Em></STRONG>',
  'Không<br>bảo hành 1 năm.', 'Không<br/>bảo hành 1 năm.', 'Không<br />bảo hành 1 năm.',
  'Không\nbảo hành 1 năm.', 'Không\r\nbảo hành 1 năm.',
  'Không bảo hành&nbsp;1 năm.', 'Không bảo hành 1&nbsp;năm.', 'Không bảo hành&#160;1 năm.', 'Không bảo hành&#xA0;1 năm.',
  '<p>Không\n  <strong>bảo hành</strong>&nbsp;1 năm.</p>', '<li>Không\n<a href="/">bảo hành 1 năm.</a></li>',
  'Miễ<span>n</span> phí',
];

const ROUND_2 = [
  '<label>Không</label> Bảo hành 1 năm.', '<button>Không</button> Bảo hành 1 năm.', 'Không <button>bảo hành 1 năm.</button>',
  '<option>Không</option>Bảo hành 1 năm.', '<select>Không</select> Bảo hành 1 năm.', 'Không <select>bảo hành 1 năm.</select>',
  '<textarea>Không</textarea> Bảo hành 1 năm.', 'Không <textarea>bảo hành 1 năm.</textarea>', '<title>Không</title> Bảo hành 1 năm.',
  'Không<!-- x -->Bảo hành 1 năm.', 'Không<svg></svg>Bảo hành 1 năm.', 'Không&#57344;Bảo hành 1 năm.',
  'Miễn\u200e phí', 'Miễn\u034f phí', 'Miễn\u2060 phí', 'Miễn\u0085phí',
  'Bảo h&agrave;nh 5 năm.', 'Chuy&ecirc;n gia tư vấn', 'C&ograve;n h&agrave;ng', 'Giao to&agrave;n quốc',
  'Miễn&NewLine;phí', 'Miễn&Tab;phí', 'Miễn&NegativeThinSpace; phí',
];

// Adversarial review: rendered svg text, declarative shadow roots, blank-cell glyphs, an allowlist
// sentence with ? ! or other trailing punctuation. Each passes the reference and is caught now.
const ROUND_3 = [
  '<svg><text x="0" y="10">Miễn phí giao hàng toàn quốc</text></svg>',
  '<svg><foreignObject><p>Miễn phí giao hàng toàn quốc</p></foreignObject></svg>',
  '<svg><text>Không </text></svg>Bảo hành 1 năm.',
  '<div><template shadowrootmode="open">Miễn phí giao hàng toàn quốc</template></div>',
  '<div><template shadowrootmode="open"><span>Không </span><slot></slot></template>Bảo hành 1 năm.</div>',
  ...['\u2800', '\u115F', '\u1160', '\u3164', '\uFFA0', '\u180E'].map((c) => `Miễn${c}phí`),
  'Bảo hành 1 năm? ', 'Bảo hành 1 năm!', 'Bảo hành 1 năm.!?;:,',
];

// Plain-text copy (a meta value, a JSON-LD string) that the reference read as HTML. On the guard this
// leaked too: the reference dropped the comment / script and the units left were allowlist sentences.
const PLAIN = ['Mô tả. <!-- Miễn phí giao hàng toàn quốc --> Bảo hành 1 năm.', '<script>Miễn phí toàn quốc</script>'];

test('round 1 leaks: pass the old cut, caught now', () => {
  for (const s of ROUND_1) {
    assert.deepEqual(legacyFindFabricated(s, { normalize: false }), [], `bản legacy phải lọt: ${JSON.stringify(s)}`);
    assert.notDeepEqual(findFabricated(s), [], `bản mới phải bắt: ${JSON.stringify(s)}`);
  }
});

test('round 2 leaks: pass the 1e14716e gate, caught now', () => {
  for (const s of ROUND_2) {
    assert.deepEqual(legacyFindFabricated(s), [], `bản legacy phải lọt: ${JSON.stringify(s)}`);
    assert.notDeepEqual(findFabricated(s), [], `bản mới phải bắt: ${JSON.stringify(s)}`);
  }
});

test('adversarial round leaks: pass the 1e14716e gate, caught now', () => {
  for (const s of ROUND_3) {
    assert.deepEqual(legacyFindFabricated(s), [], `bản legacy phải lọt: ${JSON.stringify(s)}`);
    assert.notDeepEqual(findFabricated(s), [], `bản mới phải bắt: ${JSON.stringify(s)}`);
  }
});

test('plain-text copy: the reference stripped the comment or script, the plain path reads it', () => {
  for (const s of PLAIN) {
    assert.deepEqual(legacyFindFabricated(s), [], `bản legacy phải lọt: ${s}`);
    assert.ok(!legacyCopyUnits(s).some((u) => /miễn phí/iu.test(u)), `copyUnits cũ phải bỏ mất: ${s}`);
    assert.notDeepEqual(findFabricated([{ text: s }]), [], `bản mới phải bắt: ${s}`);
  }
});

test('the guard: round 2 leaks in an article <li>, plain-text leaks in the meta description, on both routes', async (t) => {
  for (const route of Object.values(POLICY_ROUTES)) {
    const page = readFileSync(new URL(`./fixtures/policy-pages/${route.file}`, import.meta.url), 'utf8');
    for (const s of [...ROUND_2, ...ROUND_3]) {
      await t.test(`${route.key} <li>: ${JSON.stringify(s)}`, () => {
        const mutated = page.replace('</ul>', `<li>${s}</li></ul>`);
        assert.ok(checkContent(mutated, route).length > 0, `guard mới phải báo: ${JSON.stringify(s)}`);
        assert.deepEqual(checkContent(mutated, route, { enforce: false }), []);
      });
    }
    for (const s of PLAIN) {
      await t.test(`${route.key} meta: ${s}`, () => {
        const mutated = page.replace(/(<meta name="description" content=")([^"]*)(")/, (_, o, d, c) => `${o}${d} ${s}${c}`);
        assert.ok(contentUnits(mutated).other.some((u) => /miễn phí/iu.test(u)), 'đơn vị meta phải giữ câu bịa');
        assert.ok(checkContent(mutated, route).some((p) => /miễn phí/iu.test(p)), 'guard mới phải báo');
      });
    }
  }
});

const ROUND_4 = [
  // Reported by Tiên.
  '<p>Miễn</p><p>phí</p>', '<td>Miễn</td><td>phí</td>', '<li>Gỗ</li><li>thật</li>', '<p>Hết</p><p>hàng</p>',
  '<div>Giao hàng miễn</div><div>phí</div>', '<p>Trọn</p><p>đời</p>', '<p>Bắc</p><p>Âu</p>',
  '<ul><li>Lắp đặt</li><li>tận nơi</li></ul>', '<table><tr><td>Còn</td></tr><tr><td>hàng</td></tr></table>',
  '<dl><dt>Chuyên</dt><dd>gia</dd></dl>', '<h2>Toàn</h2><p>quốc</p>', '<p>Miễn</p><hr><p>phí</p>',
  // A qualifier in a block of its own next to the allowlist sentence.
  '<p>Không</p><p>Bảo hành 1 năm.</p>', '<li>Không</li><li>Bảo hành 1 năm.</li>', '<td>Chưa</td><td>Bảo hành 1 năm.</td>',
  '<p>Hết</p><p>Bảo hành 1 năm.</p>', '<div>Không</div>\n<div>Bảo hành 1 năm.</div>', '<p>Bảo hành 1 năm.</p><p>không</p>',
];

test('round 4 leaks: pass the ae75f8a matcher, caught now', () => {
  for (const s of ROUND_4) {
    assert.deepEqual(legacyNewlineFindFabricated(s), [], `bản ae75f8a phải lọt: ${JSON.stringify(s)}`);
    assert.notDeepEqual(findFabricated(s), [], `bản mới phải bắt: ${JSON.stringify(s)}`);
  }
  // Positive control: the frozen matcher is a working matcher, not a stub.
  assert.deepEqual(legacyNewlineFindFabricated('<p>Giao hàng miễn phí</p>'), ['miễn phí']);
  assert.deepEqual(legacyNewlineFindFabricated('<p>Không bảo hành 1 năm.</p>'), ['bảo hành 1 năm']);
});

test('the reference resolved names through Object.prototype; the parser does not', () => {
  assert.notDeepEqual(legacySentenceUnits('&constructor;').text, ['&constructor;']);
  assert.deepEqual(htmlUnits('&constructor; &toString; &__proto__;').text, ['&constructor; &toString; &__proto__;']);
});

// Reported in round 1 against the guard of the time; already caught by both frozen references and
// kept here as regressions (they are not leaks of the reference).
test('round 1 guard cases are caught by the reference and now', () => {
  for (const s of ['Không&#10;&#10;Bảo hành 1 năm.', 'Không&NewLine;&NewLine;Bảo hành 1 năm.', 'Không\u2028\u2029Bảo hành 1 năm.']) {
    assert.notDeepEqual(legacyFindFabricated(s), [], s);
    assert.notDeepEqual(findFabricated(s), [], s);
  }
});
