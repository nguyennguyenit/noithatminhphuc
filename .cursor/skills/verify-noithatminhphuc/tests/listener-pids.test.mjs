// listenerPids must still see a TCP listener when PATH does not include
// /usr/sbin (macOS keeps lsof there). A missing lsof must not be treated as
// "port free" — that made prove report NOT READY after 120s while astro was up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../lib/procs.mjs');

test('listenerPids finds this process when PATH has no lsof', async (t) => {
  const server = createServer((_, res) => res.end('ok'));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  t.after(() => new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))));

  const script = `
    import { execFileSync } from 'node:child_process';
    import { listenerPids } from ${JSON.stringify(PROCS)};
    try {
      execFileSync('lsof', ['-v']);
      console.error('expected lsof to be missing from PATH');
      process.exit(3);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    const pids = listenerPids(${port});
    if (!pids.includes(${process.pid})) {
      console.error(JSON.stringify({ port: ${port}, expected: ${process.pid}, pids }));
      process.exit(2);
    }
    console.log(JSON.stringify(pids));
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    env: { ...process.env, PATH: '/usr/bin:/bin' },
  });
  assert.equal(r.status, 0, `stderr=${r.stderr}\nstdout=${r.stdout}`);
});
