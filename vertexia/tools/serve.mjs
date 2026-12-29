// 手元で開くための小さなサーバー：node vertexia/tools/serve.mjs [ポート] → http://localhost:5196/vertexia/
import http from "node:http"; import { readFile, stat } from "node:fs/promises"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), port = +[process.argv[2], process.env.PORT, 5196].find(v => /^\d+$/.test(v));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".ttf": "font/ttf", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
http.createServer(async (q, r) => {
  try {
    let f = path.join(root, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (f !== root && !f.startsWith(root + path.sep)) throw 0; if ((await stat(f)).isDirectory()) f = path.join(f, "index.html");
    r.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream", "cache-control": "no-cache" }); r.end(await readFile(f));
  } catch { r.writeHead(404); r.end("not found"); }
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}/vertexia/`));
