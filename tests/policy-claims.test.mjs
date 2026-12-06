// src/lib/blog/policy-claims.ts on the claims of src/data/shop-policy.json: what each claim yields
// to look for, and each way a sentence is blocked or passes. Every sentence is built from the claim
// texts and the mentions derived from them, so a claim added to the JSON is covered with no change here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileClaims, findClaimMentions } from '../src/lib/blog/policy-claims.ts';
import { confirmedClaimTexts } from '../src/lib/shop-policy/shop-policy.ts';

const CLAIMS = compileClaims(confirmedClaimTexts());
const mentionsOf = (sentence) => findClaimMentions(sentence, CLAIMS);
const mentionsClaim = (sentence, claim) => mentionsOf(sentence).some((m) => m.claim === claim.text);
const plain = (claim) => claim.mentions.filter((m) => m.valueKind === undefined);
const valued = (claim) => claim.mentions.filter((m) => m.valueKind !== undefined);
/** A value of each kind: any value of the kind near the words makes a mention, whatever the claim's own value. */
const VALUE = { quantity: '3 tháng', clock: '9h–17h' };
const OTHER = { quantity: 'clock', clock: 'quantity' };

test('every claim of the data yields something to look for and passes as written, alone or with the others', () => {
  assert.ok(CLAIMS.length > 0, 'positive control: the data has claims');
  for (const claim of CLAIMS) {
    assert.ok(claim.mentions.length > 0, `${claim.text}: no mention derived`);
    assert.deepEqual(mentionsOf(claim.text), [], claim.text);
  }
  assert.deepEqual(mentionsOf(CLAIMS.map((c) => c.text).join(' ')), []);
  assert.ok(CLAIMS.some((c) => plain(c).length > 0) && CLAIMS.some((c) => valued(c).length > 0), 'positive control: both kinds of mention exist');
});

test('a plain mention (three words of a claim, the last words of a part, a bracketed alias) is blocked anywhere in a sentence; cut by a sentence end it is not', () => {
  for (const claim of CLAIMS) {
    for (const { words } of plain(claim)) {
      const phrase = words.join(' ');
      assert.ok(mentionsClaim(`Bài viết nhắc ${phrase} ở đây.`, claim), `${claim.text}: "${phrase}"`);
      assert.ok(mentionsClaim(`${phrase[0].toUpperCase()}${phrase.slice(1)} ở đây.`, claim), `${claim.text}: "${phrase}" first`);
      if (words.length < 2) continue;
      const cut = `Bài viết nhắc ${words[0]}. ${words.slice(1).join(' ')} ở đây.`;
      assert.ok(mentionsOf(cut).every((m) => !m.match.includes('. ')), `cut: ${cut} → ${JSON.stringify(mentionsOf(cut))}`);
    }
  }
});

test('a mention tied to a value is blocked with a value of its kind nearby, and passes without one, too far, or of the other kind', () => {
  for (const claim of CLAIMS) {
    const plainPhrases = new Set(plain(claim).map((m) => m.words.join(' ')));
    for (const { words, valueKind, window } of valued(claim)) {
      const phrase = words.join(' ');
      assert.ok(mentionsClaim(`${phrase} ${VALUE[valueKind]}.`, claim), `${claim.text}: "${phrase}" + value`);
      assert.ok(mentionsClaim(`${VALUE[valueKind]} là ${phrase}.`, claim), `${claim.text}: value before "${phrase}"`);
      if (plainPhrases.has(phrase)) continue; // the words alone are a plain mention too
      for (const sentence of [`Nhắn Zalo để ${phrase}.`, `${phrase} ${'thêm '.repeat(window + 1)}${VALUE[valueKind]}.`, `${phrase} ${VALUE[OTHER[valueKind]]}.`]) {
        assert.ok(!mentionsClaim(sentence, claim), `${claim.text}: ${sentence}`);
      }
    }
  }
});

test('a claim counts as stated only from a sentence start to a sentence end; a value in another notation of the same amount is the same claim', () => {
  for (const claim of CLAIMS) {
    const bare = claim.text.replace(/\.$/u, '');
    const negated = `Không ${claim.text[0].toLowerCase()}${claim.text.slice(1)}`;
    for (const sentence of [negated, `Lưu ý: ${claim.text}`, `${bare}, trừ nệm.`, `${bare} cho khung ghế.`, `${claim.text} ${negated}`, `${negated} ${claim.text}`]) {
      assert.ok(mentionsClaim(sentence, claim), `${claim.text}: ${sentence}`);
    }
    for (const sentence of [`Mua ghế. ${claim.text} Nhắn Zalo.`, `${claim.text} Thêm câu khác.`, bare, `${claim.text}\u00a0`]) {
      assert.deepEqual(mentionsOf(sentence), [], sentence);
    }
  }
  // Same amounts written differently, derived from the claim values.
  const respelled = CLAIMS.map((c) => c.text
    .replace(/(\d+) năm/u, (_, n) => `${n * 12} tháng`)
    .replace(/(\d+) ngày/u, (s, n) => (n % 7 === 0 ? `${n / 7} tuần` : s))
    .replace(/(\d+)h[–-](\d+)h/u, '$1 giờ đến $2 giờ'))
    .filter((s, i) => s !== CLAIMS[i].text);
  assert.ok(respelled.length > 0, 'positive control: some claim value can be respelled');
  for (const sentence of respelled) assert.deepEqual(mentionsOf(sentence), [], sentence);
});

test('a mention names the data claim and shows the words found in their original letters', () => {
  const claim = CLAIMS.find((c) => valued(c).length > 0);
  const phrase = valued(claim)[0].words.join(' ');
  const sentence = `${phrase[0].toUpperCase()}${phrase.slice(1)} ${VALUE[valued(claim)[0].valueKind]}.`;
  const [hit] = mentionsOf(sentence);
  assert.equal(hit.claim, claim.text);
  assert.equal(hit.match, sentence.replace(/\.$/u, ''));
  assert.equal(hit.context, sentence);
});
