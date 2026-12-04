// Properties of tests/helpers/claim-surfaces.mjs, the check behind tests/dist/claims-everywhere.test.mjs
// and the verify feature policy-pages: on a page rendered with every claim element right it reports
// nothing, and after one element is changed it reports that element. The mutations are the ways a
// claim drifts from src/data/shop-policy.json on a page:
// - one character of the text changed           ("Bảo hành 2 năm.")
// - the final period dropped                    ("Bảo hành 1 năm")
// - text added inside the element               ("Bảo hành 1 năm. Miễn phí.")
// - an id that is not a claim                   (data-claim="warrantyy")
// - a required element removed                  (the footer without its hours)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import raw from '../../src/data/shop-policy.json' with { type: 'json' };
import { claimSurfaceReport, clean, requiredClaims } from '../helpers/claim-surfaces.mjs';
import { propertyOptions } from '../helpers/fast-check-options.mjs';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SCOPES = ['header', 'main', 'footer'];
const MUTATIONS = ['char', 'period', 'append', 'unknown-id', 'remove'];

const arbId = fc.stringMatching(/^[a-z][A-Za-z0-9]{0,11}$/);
const arbSentence = fc.tuple(fc.constantFrom('B', 'Đ', 'K', 'T', '1', 'Ư'), fc.string({ maxLength: 30, unit: 'grapheme' }))
  .map(([first, rest]) => `${first}${rest}.`);
const arbClaims = fc.uniqueArray(arbId, { minLength: 1, maxLength: 6 })
  .chain((ids) => fc.tuple(...ids.map(() => arbSentence)).map((texts) => Object.fromEntries(ids.map((id, i) => [id, texts[i]]))));
// A page: claim elements placed in header, main and footer (document order), at least one.
const arbPage = arbClaims.chain((claims) => fc.record({
  claims: fc.constant(claims),
  placed: fc.array(fc.record({ id: fc.constantFrom(...Object.keys(claims)), scope: fc.constantFrom(...SCOPES), tag: fc.constantFrom('span', 'p', 'li') }), { minLength: 1, maxLength: 8 })
    .map((ps) => [...ps].sort((a, b) => SCOPES.indexOf(a.scope) - SCOPES.indexOf(b.scope))),
}));

/** The page's HTML; `texts[i]` / `ids[i]` override what element i shows; a null text drops it. */
function render(placed, claims, { texts = {}, ids = {} } = {}) {
  const el = (p, i) => {
    if (texts[i] === null) return '';
    const text = texts[i] ?? claims[p.id];
    const wrap = p.tag === 'li' ? (s) => `<ul>${s}</ul>` : (s) => s;
    return wrap(`<${p.tag} data-claim="${ids[i] ?? p.id}" class="x">${esc(text)}</${p.tag}>`);
  };
  const body = SCOPES.map((scope) => `<${scope}><p>Khác</p>${placed.map((p, i) => (p.scope === scope ? el(p, i) : '')).join('')}</${scope}>`).join('');
  return `<!doctype html><html><body>${body}</body></html>`;
}

/** One rule per (id, scope) placed, asking for as many elements as were placed. */
function rulesOf(placed) {
  const counts = new Map();
  for (const p of placed) counts.set(`${p.id}\u0000${p.scope}`, (counts.get(`${p.id}\u0000${p.scope}`) ?? 0) + 1);
  return [...counts].map(([key, min]) => {
    const [id, within] = key.split('\u0000');
    return { id, within, min };
  });
}

function mutate({ placed, claims }, kind, i, pos) {
  const text = claims[placed[i].id];
  switch (kind) {
    case 'char': {
      const chars = [...text];
      const at = pos % chars.length;
      chars[at] = chars[at] === 'X' ? 'Y' : 'X';
      return { texts: { [i]: chars.join('') } };
    }
    case 'period': return { texts: { [i]: text.slice(0, -1) } };
    case 'append': return { texts: { [i]: `${text} Miễn phí.` } };
    case 'unknown-id': return { ids: { [i]: `${placed[i].id}-x` } };
    case 'remove': return { texts: { [i]: null } };
    default: throw new Error(kind);
  }
}

test('a page whose claim elements show exactly the data is clean; one changed element is reported by name', (t) => {
  const arbCase = arbPage.chain((page) => fc.record({
    page: fc.constant(page),
    kind: fc.constantFrom(...MUTATIONS),
    i: fc.nat({ max: page.placed.length - 1 }),
    pos: fc.nat(),
  }));
  // The real data and the home page layout: warranty in the header, hours in the footer.
  const home = {
    claims: Object.fromEntries(Object.entries(raw.claims).map(([id, c]) => [id, c.text])),
    placed: [{ id: 'warranty', scope: 'header', tag: 'span' }, { id: 'consultationHours', scope: 'footer', tag: 'span' }, { id: 'warehouseHours', scope: 'footer', tag: 'span' }],
  };
  const examples = MUTATIONS.map((kind) => [{ page: home, kind, i: kind === 'remove' ? 2 : 0, pos: 11 }]);
  fc.assert(fc.property(arbCase, ({ page, kind, i, pos }) => {
    const rules = rulesOf(page.placed);
    const good = claimSurfaceReport(render(page.placed, page.claims), page.claims, rules);
    assert.deepEqual(good.problems, []);
    assert.deepEqual(good.found.map((f) => f.id), page.placed.map((p) => p.id), 'positive control: every element was read');

    const bad = claimSurfaceReport(render(page.placed, page.claims, mutate(page, kind, i, pos)), page.claims, rules);
    assert.ok(bad.problems.length >= 1, `${kind} on element ${i} not reported`);
    const { id, scope } = page.placed[i];
    if (kind === 'remove') {
      assert.ok(bad.problems.some((p) => p.startsWith(`${scope}: `) && p.includes(`[data-claim="${id}"]`)), JSON.stringify(bad.problems));
    } else {
      const shownId = kind === 'unknown-id' ? mutate(page, kind, i, pos).ids[i] : id;
      const want = `[data-claim="${shownId}"] #${i}: ${kind === 'unknown-id' ? 'unknown claim id' : 'text '}`;
      assert.ok(bad.problems.some((p) => p.startsWith(want)), `${JSON.stringify(want)} not in ${JSON.stringify(bad.problems)}`);
    }
  }), propertyOptions(t, { examples }));
});

test('whitespace and entities do not matter, the text does', () => {
  const claims = { warranty: 'Bảo hành 1 năm.' };
  const html = '<header><span data-claim="warranty">\n  Bảo hành  1 n&#259;m.\n</span></header>';
  assert.deepEqual(claimSurfaceReport(html, claims, [{ id: 'warranty', within: 'header' }]).problems, []);
  assert.equal(clean(' a \n b '), 'a b');
});

test('requiredClaims: header warranty and footer hours on every page that has them; content claims by route', () => {
  const ids = (p, within) => requiredClaims(p).filter((r) => r.within === within && !r.ifPresent).map((r) => r.id).sort();
  assert.deepEqual(ids('/', 'main'), ['consultationHours', 'maintenanceAfterWarranty', 'warehouseHours', 'warranty']);
  assert.equal(requiredClaims('/').find((r) => r.within === 'main' && r.id === 'warranty').min, 2);
  assert.equal(requiredClaims('/').find((r) => r.within === 'main' && r.id === 'maintenanceAfterWarranty').min, 2);
  assert.deepEqual(ids('/', 'footer'), ['consultationHours', 'warehouseHours']);
  assert.deepEqual(ids('/lien-he/', 'main'), ['consultationHours', 'maintenanceAfterWarranty', 'warehouseHours', 'warranty']);
  assert.deepEqual(ids('/san-pham/ghe-cafe/ghe-camping/', 'main'), ['maintenanceAfterWarranty', 'warranty']);
  assert.deepEqual(ids('/san-pham/', 'main'), []);
  // A page without a footer is not asked for footer claims; one with a footer is.
  const footerRules = requiredClaims('/blog/').filter((r) => r.within === 'footer');
  assert.deepEqual(claimSurfaceReport('<main></main>', raw.claims, footerRules).problems, []);
  assert.equal(claimSurfaceReport('<footer></footer>', raw.claims, footerRules).problems.length, 2);
});
