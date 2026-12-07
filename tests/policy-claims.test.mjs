// src/lib/blog/policy-claims.ts on the claims of src/data/shop-policy.json: what each claim yields
// to look for, and each way a sentence is blocked or passes. Every sentence is built from the claim
// sentences of the data, so a claim added to the JSON is covered with no change here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileClaims, findClaimMentions, findForeignServiceValues, findNotOfferedServices } from '../src/lib/blog/policy-claims.ts';
import { confirmedClaimTexts, policyPageTitles } from '../src/lib/shop-policy/shop-policy.ts';

const TEXTS = confirmedClaimTexts();
const CLAIMS = compileClaims(TEXTS, policyPageTitles());
const hits = (block) => findClaimMentions(block, CLAIMS);
const lower = (s) => s[0].toLocaleLowerCase('vi') + s.slice(1);
/** A value of each kind that no claim of the data writes. */
const FOREIGN = ['3 tháng', '9h–17h', '45%', '777.000đ'];

test('every claim of the data passes as written, alone or with the others, and in a longer sentence of the writer', () => {
  for (const text of TEXTS) {
    assert.deepEqual(hits(text), [], text);
    assert.deepEqual(findForeignServiceValues(text, CLAIMS), [], text);
    assert.deepEqual(hits(`Xin lưu ý, ${lower(text)}`), [], `in a sentence: ${text}`);
  }
  assert.deepEqual(hits(TEXTS.join(' ')), []);
});

test('a claim written with a negation yields the words it denies: blocked without a negation, naming the claim, shown in their original letters', () => {
  const denying = CLAIMS.filter((c) => c.denied.length > 0);
  assert.ok(denying.length > 0, 'positive control: the data has claims that deny something');
  for (const claim of denying) {
    for (const words of claim.denied) {
      assert.ok(words.length >= 2, `${claim.text}: ${words.join(' ')}`);
      const phrase = words.join(' ');
      const found = hits(`Ở đây ${phrase.toUpperCase()} nhé.`);
      assert.deepEqual(found.map((h) => [h.claim, h.match]), [[claim.text, phrase.toUpperCase()]], phrase);
      for (const negation of ['không', 'chưa', 'chẳng']) assert.deepEqual(hits(`Ở đây ${negation} ${phrase} nhé.`), [], `${negation} ${phrase}`);
      // A negation of another clause or sentence denies nothing here.
      assert.equal(hits(`Không xa, ${phrase} nhé.`).length, 1, phrase);
      assert.equal(hits(`Không xa. ${phrase[0].toUpperCase()}${phrase.slice(1)} nhé.`).length, 1, phrase);
    }
  }
  // A claim with no negation denies nothing: its words are free.
  for (const claim of CLAIMS.filter((c) => c.denied.length === 0 && c.tokens.length > 0)) assert.deepEqual(hits(`Ở đây ${lower(claim.text)}`), [], claim.text);
});

test('an anchor of a claim or policy page with a value the data does not write in its clause is blocked; another clause, another unit or a data value is not', () => {
  const anchored = CLAIMS.filter((c) => c.anchors.length > 0);
  assert.ok(anchored.length >= TEXTS.length, 'positive control: every claim and policy page has an anchor');
  for (const claim of anchored) {
    for (const anchor of claim.anchors) {
      const words = anchor.join(' ');
      for (const value of FOREIGN) {
        assert.ok(hits(`Về ${words} thì ${value} nhé.`).some((h) => h.claim === claim.text), `${words} + ${value}`);
        assert.equal(hits(`Về ${words} thì ổn, ${value} nhé.`).filter((h) => h.claim === claim.text && h.match.includes(value)).length, 0, `another clause: ${words}, ${value}`);
      }
      assert.deepEqual(hits(`Về ${words} thì 120 cm nhé.`).filter((h) => h.match.includes('120')), [], `another unit: ${words}`);
    }
  }
  // A one-word anchor is kept only when no other claim has the word.
  const oneWord = anchored.flatMap((c) => c.anchors.filter((a) => a.length === 1).map((a) => a[0]));
  for (const word of oneWord) assert.equal(TEXTS.filter((t) => new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, 'iu').test(t)).length, 1, word);
});

test('a claim counts as stated only from a sentence start to a sentence end; asked as a question it is not stated', () => {
  const [denying] = CLAIMS.filter((c) => c.denied.length > 0 && TEXTS.includes(c.text));
  const phrase = denying.denied[0].join(' ');
  const notOffered = [{ id: 'x', phrases: [phrase] }];
  const blocked = (block) => findNotOfferedServices(block, CLAIMS, notOffered).length > 0;
  assert.equal(blocked(denying.text), false, 'the claim stated whole holds the phrase and is left out');
  assert.equal(blocked(`Mua ghế. ${denying.text} Nhắn Zalo.`), false);
  assert.equal(blocked(`Lưu ý: ${lower(denying.text)}`), true, 'a lead-in makes it part of another sentence');
  assert.equal(blocked(denying.text.replace(/\.$/u, '?')), true, 'a question does not state');
});
