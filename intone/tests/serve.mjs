// 手元で動かすための小さなサーバー。node intone/tests/serve.mjs [ポート]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PORT = +process.argv[2] || 8137;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
http.createServer((q, r) => {
  let f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  try {
    if (!f.startsWith(ROOT + path.sep)) throw 0;
    if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    const d = fs.readFileSync(f); r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  } catch { r.writeHead(404); r.end('ありません'); }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}/intone/`));
