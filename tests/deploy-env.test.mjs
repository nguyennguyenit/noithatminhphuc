// isProductionBuild: the production switch for the catalog source and the site URL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isProductionBuild } from '../src/lib/deploy-env.ts';

test('production with surrounding whitespace is production, for DEPLOY_ENV and VERCEL_ENV', () => {
  for (const key of ['DEPLOY_ENV', 'VERCEL_ENV']) {
    for (const value of ['production', ' production ', 'production\n', '\tproduction']) {
      assert.equal(isProductionBuild({ [key]: value }), true, `${key}=${JSON.stringify(value)}`);
    }
  }
});

test('case is not folded, and other values are not production', () => {
  for (const key of ['DEPLOY_ENV', 'VERCEL_ENV']) {
    for (const value of ['Production', 'PRODUCTION', ' Production ', 'preview', 'prod', '', ' ']) {
      assert.equal(isProductionBuild({ [key]: value }), false, `${key}=${JSON.stringify(value)}`);
    }
  }
  assert.equal(isProductionBuild({}), false);
});
