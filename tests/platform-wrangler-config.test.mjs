// wrangler.jsonc settings the deploy depends on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wranglerConfig } from './helpers/wrangler-config.mjs';

test('keep_vars: `wrangler deploy` keeps the plain variables set on the dashboard', () => {
  // Without it every Workers Builds deploy deletes the dashboard's plain vars (secrets are kept
  // either way), e.g. the runtime FORMSPREE_ENDPOINT read by /lien-he.
  const config = wranglerConfig();
  assert.equal(config.keep_vars, true);
  assert.equal(config.vars, undefined, 'no vars in the config: the dashboard is their only source');
});

test('an unknown path reaches the Worker, which answers with the 404 page and status 404', () => {
  // With assets.not_found_handling ("404-page", "single-page-application") Cloudflare would answer
  // unmatched paths itself, never running the Worker for /lien-he; run_worker_first would put the
  // Worker in front of every static file. Neither: static files first, then the Worker, where
  // Astro renders src/pages/404.astro with status 404 (tests/dist/dist-url-hygiene.test.mjs).
  const { assets } = wranglerConfig();
  assert.equal(assets.not_found_handling ?? 'none', 'none');
  assert.equal(assets.run_worker_first ?? false, false);
});
