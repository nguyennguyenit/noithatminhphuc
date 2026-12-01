// Bug 3 recipe: local origin 302 → a different origin; resolvePath must not GET it.
// Ports are ephemeral (listen 0). No npm ci.
import http from 'node:http';
import { request } from 'playwright';

function listen(handler) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.unref();
    server.listen(0, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
  });
}

const extHits = [];
const ext = await listen((q, s) => {
  extHits.push(`${q.method} ${q.url}`);
  console.error('[external origin got request]', q.method, q.url);
  s.writeHead(200);
  s.end('external page');
});
const extPort = ext.address().port;

const local = await listen((q, s) => {
  if (q.url === '/san-pham') {
    s.writeHead(302, { location: `http://localhost:${extPort}/somewhere-else` });
    return s.end();
  }
  s.writeHead(404);
  s.end();
});
const localPort = local.address().port;
process.env.VERIFY_PORT = String(localPort);

const { resolvePath } = await import('../../lib/links.mjs');
const ctx = await request.newContext();
const result = await resolvePath(ctx, '/san-pham');
await ctx.dispose();
console.log(JSON.stringify(result));
console.log(`EXT_HITS=${JSON.stringify(extHits)}`);
await Promise.all([
  new Promise((r) => local.close(r)),
  new Promise((r) => ext.close(r)),
]);
