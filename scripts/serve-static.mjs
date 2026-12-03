#!/usr/bin/env node
// Minimal static file server for measuring the built site locally (Lighthouse, plan phase 05).
// Binds 127.0.0.1 only. /a and /a/ both serve a/index.html (no redirect); unknown paths are 404.
//   node scripts/serve-static.mjs <dir> <port>     (SERVE_STATIC_TOKEN: echoed in x-serve-static-token)
import { createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const [dirArg, portArg] = process.argv.slice(2);
if (!dirArg || !portArg) {
  console.error('usage: node scripts/serve-static.mjs <dir> <port>');
  process.exit(2);
}
const root = path.resolve(dirArg);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function resolveFile(urlPath) {
  const decoded = decodeURIComponent(urlPath);
  const target = path.join(root, decoded);
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  if (existsSync(target) && statSync(target).isFile()) return target;
  const index = path.join(target, 'index.html');
  return existsSync(index) ? index : null;
}

const server = http.createServer((req, res) => {
  // Lets the caller prove it is talking to this process, not an older server on the port.
  if (process.env.SERVE_STATIC_TOKEN) res.setHeader('x-serve-static-token', process.env.SERVE_STATIC_TOKEN);
  const file = resolveFile(new URL(req.url, 'http://127.0.0.1').pathname);
  if (!file) {
    const notFound = path.join(root, '404.html');
    res.writeHead(404, { 'content-type': TYPES['.html'] });
    if (existsSync(notFound)) createReadStream(notFound).pipe(res);
    else res.end('<!doctype html><title>404</title><h1>404</h1>');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});

server.listen(Number(portArg), '127.0.0.1', () => console.log(`serving ${root} at http://127.0.0.1:${portArg}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
