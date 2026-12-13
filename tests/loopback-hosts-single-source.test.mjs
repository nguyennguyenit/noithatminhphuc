// The loopback host list (127.0.0.1, localhost, [::1]) used to be copy-pasted into every URL
// allowlist that accepts plain http: lead-endpoint, POS base URL, Telegram, build-info, the
// Deploy Hook, PUBLIC_SITE_URL, and two scripts. A new name added in one file was missing in
// the others. The list lives in src/lib/http/loopback.ts; callers import isLoopbackHostname().
// This file does not import that module, so it still loads on a tree that only has the copies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTextTree } from './helpers/policy-claim-needles.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const SOURCE = 'src/lib/http/loopback.ts';
const THIS_TEST = 'tests/loopback-hosts-single-source.test.mjs';
/** A local `const LOOPBACK =` / `const LOOPBACK_HOSTS: T =` (not an import, not LOOPBACK_BASE). */
const LOCAL_LIST = /\b(?:const|let|var)\s+LOOPBACK(?:_HOSTS)?(?:\s*:\s*[^=]+)?\s*=/;

function scanned() {
  return [...readTextTree(REPO, 'src'), ...readTextTree(REPO, 'scripts'), ...readTextTree(REPO, 'tests')];
}

function copiesIn(files) {
  return files.filter((f) => f.path !== SOURCE && f.path !== THIS_TEST && LOCAL_LIST.test(f.text)).map((f) => f.path).sort();
}

test('LOOPBACK_HOSTS is defined only in src/lib/http/loopback.ts; every other file imports isLoopbackHostname', () => {
  const copies = copiesIn(scanned());
  assert.deepEqual(
    copies,
    [],
    `copy-pasted loopback list in ${copies.join(', ')}: delete it and import isLoopbackHostname from src/lib/http/loopback.ts`,
  );
  assert.ok(existsSync(path.join(REPO, SOURCE)), 'src/lib/http/loopback.ts is missing: put LOOPBACK_HOSTS and isLoopbackHostname there');
});

test('a LOOPBACK_HOSTS pasted into a scanned file is reported (the check above is not vacuous)', () => {
  const files = scanned();
  const target = 'src/lib/lead-endpoint.ts';
  const file = files.find((f) => f.path === target);
  assert.ok(file, `${target} is scanned`);
  const injected = files.map((f) => (f.path === target ? { ...f, text: `${f.text}\nconst LOOPBACK_HOSTS = { '127.0.0.1': true };\n` } : f));
  assert.ok(copiesIn(injected).includes(target), `the scanner must report a copy pasted into ${target}`);
});
