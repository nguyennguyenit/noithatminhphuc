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
