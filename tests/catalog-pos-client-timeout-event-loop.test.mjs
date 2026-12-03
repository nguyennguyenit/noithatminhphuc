// A request timeout must keep the event loop alive by itself. When the only pending work is a
// fetch that never settles until its signal aborts, an unref'd timer (AbortSignal.timeout) lets
// node:test see an empty loop and cancel the test (cancelledByParent) instead of timing out.
// This file holds only that test so nothing else keeps the loop busy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchAllVariations } from '../src/lib/catalog/pos-client.ts';
import { PosFetchError } from '../src/lib/catalog/errors.ts';

test('a hanging fetch times out and is retried even when it is the only pending work', async () => {
  let calls = 0;
  const fetchImpl = (_url, init) => {
    calls++;
    const { promise, reject } = Promise.withResolvers();
    init.signal.addEventListener('abort', () => reject(init.signal.reason));
    return promise;
  };
  await assert.rejects(
    fetchAllVariations({ baseUrl: 'http://127.0.0.1:9/api/v1', shopId: '1', apiKey: 'k', timeoutMs: 20, fetchImpl, sleep: async () => {} }),
    (e) => e instanceof PosFetchError && e.reason === 'timeout',
  );
  assert.equal(calls, 4);
});
