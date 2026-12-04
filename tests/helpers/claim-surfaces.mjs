// Checks the shop's claims wherever a page shows them. A claim is shown only through
// src/components/common/Claim.astro (or the policy page template), as an element carrying
// `data-claim="<id>"` whose whole text is claimText(id) from src/data/shop-policy.json. On a page:
// - every [data-claim] element has a known id and exactly the claim's text (nothing added inside,
//   nothing dropped, the final period kept);
// - the claims a page must show (requiredClaims) are there, inside the right landmark;
// - fail-closed: no policy or service-commitment wording (tests/helpers/policy-phrases.mjs: bảo hành,
//   bảo trì, giao hàng, đổi trả, giờ mở cửa, ...) anywhere in the page's <body> outside an element
//   that passed the checks above. Only a [data-claim] element whose whole text is claimText(id), or
//   a [data-policy-title="<topic>"] element whose whole text is that policy page's title (footer
//   links, the policy page h1), may hold such words; scripts and styles are not page text.
// Used on the static build (tests/dist/claims-everywhere.test.mjs), on pages rendered by the dev
// server (verify feature policy-pages) and on generated pages (tests/props/claim-surfaces.test.mjs,
// tests/props/policy-phrases-fail-closed.test.mjs).
import { parse } from 'node-html-parser';
import raw from '../../src/data/shop-policy.json' with { type: 'json' };
import { policyPhrasesIn } from './policy-phrases.mjs';

/** Policy page topic -> title, from the data (the only allowed text of a [data-policy-title]). */
export const POLICY_TITLES = Object.fromEntries(Object.entries(raw.pages).map(([topic, p]) => [topic, p.title]));

// Both sides go through clean(): the parser decodes entities and the browser collapses whitespace.
export const clean = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

/**
 * @typedef {{ id: string, within: string, min?: number, ifPresent?: boolean }} ClaimRule
 *   at least `min` (default 1) `[data-claim="<id>"]` inside the elements matched by `within`;
 *   `ifPresent`: the rule applies only when the page has such an element.
 */

/**
 * The claims a page must show, by URL path. Every page with a header shows the warranty there and
 * every page with a footer shows both hour claims there; the home page, the contact page and the
 * product pages also show them in their content, the warranty with the maintenance claim.
 * @param {string} pathname  URL path, e.g. "/", "/lien-he/", "/san-pham/ghe-cafe/ghe-camping/"
 * @returns {ClaimRule[]}
 */
export function requiredClaims(pathname) {
  const p = pathname.endsWith('/') ? pathname : `${pathname}/`;
  const rules = [
    { id: 'warranty', within: 'header', ifPresent: true },
    { id: 'consultationHours', within: 'footer', ifPresent: true },
    { id: 'warehouseHours', within: 'footer', ifPresent: true },
  ];
  if (p === '/') {
    rules.push(
      { id: 'warranty', within: 'header' },
      // WhyChooseUs and the service band: the warranty, the maintenance claim under it.
      { id: 'warranty', within: 'main', min: 2 },
      { id: 'maintenanceAfterWarranty', within: 'main', min: 2 },
      // The closing quote block.
      { id: 'consultationHours', within: 'main' },
      { id: 'warehouseHours', within: 'main' },
      { id: 'consultationHours', within: 'footer' },
      { id: 'warehouseHours', within: 'footer' },
    );
  } else if (p === '/lien-he/') {
    rules.push(
      // FAQ answer (warranty, then maintenance), then the hotline card.
      { id: 'warranty', within: 'main' },
      { id: 'maintenanceAfterWarranty', within: 'main' },
      { id: 'consultationHours', within: 'main' },
      { id: 'warehouseHours', within: 'main' },
    );
  } else if (/^\/san-pham\/[^/]+\/[^/]+\/$/.test(p)) {
    // The service band.
    rules.push({ id: 'warranty', within: 'main' }, { id: 'maintenanceAfterWarranty', within: 'main' });
  }
  return rules;
}

/**
 * Policy wording in `root`'s page text that is not inside an allowed element: one problem per text
 * run (`policy text outside a claim: <phrase> in "<text>"`), and one for the whole text when the
 * words only form across elements ("bảo <b>hành</b>"). `allowed` elements are cut out first.
 */
function unclaimedPolicyText(root, allowed) {
  const scope = root.querySelector('body') ?? root;
  for (const el of [...allowed, ...scope.querySelectorAll('script, style, template')]) el.remove();
  const problems = [];
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        const text = clean(child.text);
        for (const { phrase } of policyPhrasesIn(text)) problems.push(`policy text outside a claim: ${phrase} in ${JSON.stringify(text)}`);
      } else walk(child);
    }
  };
  walk(scope);
  if (problems.length === 0) {
    const text = clean(scope.text);
    for (const { phrase, match } of policyPhrasesIn(text)) problems.push(`policy text outside a claim: ${phrase} across elements (${JSON.stringify(match)})`);
  }
  return problems;
}

/**
 * @param {string} html  a whole page (or a fragment: then all of it is page text)
 * @param {Record<string, string>} claims  claim id -> text (the data's claims)
 * @param {ClaimRule[]} [required]
 * @param {Record<string, string>} [titles]  policy topic -> page title (default: the data's)
 * @returns {{ found: { id: string | null, text: string }[], problems: string[] }}
 *   each problem names the element: `[data-claim="<id>"] #<n>` (n = its index among the page's
 *   [data-claim] elements, document order), `[data-policy-title="<topic>"] #<n>`, the rule
 *   `<within>: ... [data-claim="<id>"]`, or `policy text outside a claim: ...`.
 */
export function claimSurfaceReport(html, claims, required = [], titles = POLICY_TITLES) {
  const root = parse(html);
  const problems = [];
  // Elements that passed their check: the only places policy wording may stand.
  const allowed = [];
  const claimEls = root.querySelectorAll('[data-claim]');
  const found = claimEls.map((el) => ({ id: el.getAttribute('data-claim') ?? null, text: clean(el.text) }));
  found.forEach(({ id, text }, n) => {
    const where = `[data-claim="${id}"] #${n}`;
    if (!id || !Object.hasOwn(claims, id)) problems.push(`${where}: unknown claim id`);
    else if (text !== clean(claims[id])) problems.push(`${where}: text ${JSON.stringify(text)} != claim ${JSON.stringify(clean(claims[id]))}`);
    else allowed.push(claimEls[n]);
  });
  root.querySelectorAll('[data-policy-title]').forEach((el, n) => {
    const topic = el.getAttribute('data-policy-title') ?? '';
    const text = clean(el.text);
    const where = `[data-policy-title="${topic}"] #${n}`;
    if (!Object.hasOwn(titles, topic)) problems.push(`${where}: unknown policy topic`);
    else if (text !== clean(titles[topic])) problems.push(`${where}: text ${JSON.stringify(text)} != title ${JSON.stringify(clean(titles[topic]))}`);
    else allowed.push(el);
  });
  for (const { id, within, min = 1, ifPresent = false } of required) {
    const scopes = root.querySelectorAll(within);
    if (scopes.length === 0 && ifPresent) continue;
    const count = scopes.reduce((n, scope) => n + scope.querySelectorAll('[data-claim]').filter((el) => el.getAttribute('data-claim') === id).length, 0);
    if (count < min) problems.push(`${within}: ${count} [data-claim="${id}"], want at least ${min}`);
  }
  // Last: it cuts the allowed elements out of the tree.
  problems.push(...unclaimedPolicyText(root, allowed));
  return { found, problems };
}
