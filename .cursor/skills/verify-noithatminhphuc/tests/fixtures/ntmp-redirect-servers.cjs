const http=require('http');
// 127.0.0.1:4377 = stand-in for the local astro dev server (BASE_URL)
http.createServer((q,s)=>{ if(q.url==='/san-pham'){s.writeHead(302,{location:'http://localhost:4399/somewhere-else'});return s.end();} s.writeHead(404);s.end(); }).listen(4377,'127.0.0.1');
// localhost:4399 = stand-in for an EXTERNAL origin (different origin from BASE_URL)
http.createServer((q,s)=>{ console.error('[external origin 4399 got request]',q.method,q.url); s.writeHead(200);s.end('external page'); }).listen(4399,'127.0.0.1');
