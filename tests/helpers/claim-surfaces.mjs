// Checks the shop's claims wherever a page shows them. A claim is shown only through
// src/components/common/Claim.astro (or the policy page template), as an element carrying
// `data-claim="<id>"` whose whole text is claimText(id) from src/data/shop-policy.json. On a page:
// - every [data-claim] element has a known id and exactly the claim's text (nothing added inside,
//   nothing dropped, the final period kept);
// - the claims a page must show (requiredClaims) are there, inside the right landmark.
// Used on the static build (tests/dist/claims-everywhere.test.mjs), on pages rendered by the dev
// server (verify feature policy-pages) and on generated pages (tests/props/claim-surfaces.test.mjs).
import { parse } from 'node-html-parser';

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
 * product pages also show them in their content.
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
      // WhyChooseUs and the service band.
      { id: 'warranty', within: 'main', min: 2 },
      // The closing quote block.
      { id: 'consultationHours', within: 'main' },
      { id: 'warehouseHours', within: 'main' },
      { id: 'consultationHours', within: 'footer' },
      { id: 'warehouseHours', within: 'footer' },
    );
  } else if (p === '/lien-he/') {
    rules.push(
      // FAQ answer, then the hotline card.
      { id: 'warranty', within: 'main' },
      { id: 'consultationHours', within: 'main' },
      { id: 'warehouseHours', within: 'main' },
    );
  } else if (/^\/san-pham\/[^/]+\/[^/]+\/$/.test(p)) {
    // The service band.
    rules.push({ id: 'warranty', within: 'main' });
  }
  return rules;
}

/**
 * @param {string} html  a whole page
 * @param {Record<string, string>} claims  claim id -> text (the data's claims)
 * @param {ClaimRule[]} [required]
 * @returns {{ found: { id: string | null, text: string }[], problems: string[] }}
 *   each problem names the element: `[data-claim="<id>"] #<n>` (n = its index among the page's
 *   [data-claim] elements, document order) or the rule `<within>: ... [data-claim="<id>"]`.
 */
export function claimSurfaceReport(html, claims, required = []) {
  const root = parse(html);
  const problems = [];
  const found = root.querySelectorAll('[data-claim]').map((el) => ({ id: el.getAttribute('data-claim') ?? null, text: clean(el.text) }));
  found.forEach(({ id, text }, n) => {
    const where = `[data-claim="${id}"] #${n}`;
    if (!id || !Object.hasOwn(claims, id)) problems.push(`${where}: unknown claim id`);
    else if (text !== clean(claims[id])) problems.push(`${where}: text ${JSON.stringify(text)} != claim ${JSON.stringify(clean(claims[id]))}`);
  });
  for (const { id, within, min = 1, ifPresent = false } of required) {
    const scopes = root.querySelectorAll(within);
    if (scopes.length === 0 && ifPresent) continue;
    const count = scopes.reduce((n, scope) => n + scope.querySelectorAll('[data-claim]').filter((el) => el.getAttribute('data-claim') === id).length, 0);
    if (count < min) problems.push(`${within}: ${count} [data-claim="${id}"], want at least ${min}`);
  }
  return { found, problems };
}
