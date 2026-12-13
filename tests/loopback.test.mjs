import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOPBACK_HOSTS, isLoopbackHostname } from '../src/lib/http/loopback.ts';

test('isLoopbackHostname is true only for 127.0.0.1, localhost and [::1]', () => {
  assert.deepEqual([...LOOPBACK_HOSTS], ['127.0.0.1', 'localhost', '[::1]']);
  for (const host of LOOPBACK_HOSTS) assert.equal(isLoopbackHostname(host), true, host);
  for (const host of ['0.0.0.0', '::1', '127.0.0.2', 'localhost.localdomain', 'example.test', '']) {
    assert.equal(isLoopbackHostname(host), false, host);
  }
});
