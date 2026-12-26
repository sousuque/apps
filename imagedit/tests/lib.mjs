// Imagedit のテストの土台。Chrome は moviedit/tests/lib.mjs のものを使い、前の版（/__base/）と写真（/__photo/）を配る所だけを足す
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as chrome from '../../moviedit/tests/lib.mjs';
export const { wait, ROOT, report } = chrome;
// 見比べる相手。C-RAW の現像を足す前の版（2026-12-25）
export const BASE = process.env.BASE || '2636920';
const git = p => execFileSync('git', ['show', `${BASE}:${p}`], { cwd: ROOT, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });

/* ---------- 実物の写真 ----------
   写真はリポジトリに入れない。PHOTOS=(フォルダやファイル。; で並べる) にあるものを使う */
export const PHOTOS = (process.env.PHOTOS || '').split(';').filter(Boolean).flatMap(function walk(f) { return !fs.existsSync(f) ? [] : fs.statSync(f).isDirectory() ? fs.readdirSync(f).flatMap(n => walk(path.join(f, n))) : /\.(cr3|cr2|pef|jpe?g)$/i.test(f) ? [f] : []; });
export const bytes = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

/* ---------- 展開（Worker の中身）だけを動かす ---------- */
export function worker(base) {
  const html = base ? git('imagedit/index.html').toString('utf8') : fs.readFileSync(path.join(ROOT, 'imagedit/index.html'), 'utf8'), src = /<script[^>]*id="worker-src"[^>]*>([\s\S]*?)<\/script>/.exec(html)[1];
  return new Function('self', src + `;return { ${['readCr3', 'developCr3', 'crxPlane', 'decodeCrx', 'camOf', 'decodeRaw', 'crxBand', 'crxWave', 'decodeCraw', 'crxStep', 'crxTable'].map(k => `${k}: typeof ${k} === 'undefined' ? null : ${k}`)} };`)({ postMessage() { } });
}

/* ---------- 画面 ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
// 受け渡しの相手の中の変数に触れるように、配るときだけ window.__e を足す
const HOOK = { '/moviedit/index.html': ['window.moviedit = {', 'window.__e = s => eval(s);\nwindow.moviedit = {'], '/moxion/index.html': ['\nboot();\n</script>', '\nwindow.__e=s=>eval(s);\nboot();\n</script>'], '/atelia/index.html': ['\ninit();\nwindow.atelia=', '\nwindow.__e=s=>eval(s);\ninit();\nwindow.atelia='] };
export async function start() {
  const B = await chrome.start();
  // 実物の大きな写真を開いたあとは、土台の止め方だけでは Chrome が残ることがあった。番号と置き場を控えておき、最後に自分の分だけを止める
  const pid = (await B.send('SystemInfo.getProcessInfo')).processInfo.find(x => x.type === 'browser').id, dir = /--user-data-dir="?([^"\s]+)/.exec((await B.send('SystemInfo.getInfo')).commandLine)?.[1];
  // 終わった Chrome が片付くまで何分もかかり、置き場を消せないことがある。印を付けておき、次に動かしたときに、もう動いていない自分の分だけを消す
  const alive = id => { try { process.kill(id, 0); return true; } catch (e) { return e.code === 'EPERM'; } }, mark = d => path.join(d, 'imagedit-test.pid');
  // 消しきれなかったときは、印も消えているので付け直す
  const remove = (d, id) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch { try { fs.writeFileSync(mark(d), String(id)); } catch { } } };
  if (dir?.includes('moviedit-test')) {
    fs.writeFileSync(mark(dir), String(process.pid));
    for (const n of fs.readdirSync(path.dirname(dir))) { const d = path.join(path.dirname(dir), n); if (!n.startsWith('chrome-') || !fs.existsSync(mark(d))) continue; const id = +fs.readFileSync(mark(d), 'utf8'); if (!alive(id)) remove(d, id); }
  }
  const clear = async () => {
    try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }) : process.kill(pid, 'SIGKILL'); } catch { }
    if (dir?.includes('moviedit-test')) for (let i = 0; i < 20 && fs.existsSync(dir); i++) { if (i) await wait(300); remove(dir, process.pid); }
  };
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const send = (d, type) => { res.writeHead(200, { 'Content-Type': type || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(d); };
    try {
      if (p.startsWith('/__photo/')) return send(fs.readFileSync(PHOTOS[+p.slice(9)]));
      const base = p.startsWith('/__base/'); if (base) p = p.slice(7);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p); if (!f.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
      let d = base ? git(p.slice(1)) : fs.readFileSync(f); if (!base && HOOK[p]) d = d.toString('utf8').replace(/\r\n/g, '\n').replace(...HOOK[p]);
      send(d, TYPES[path.extname(f)]);
    } catch { res.writeHead(404); res.end('not found'); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}`;
  return {
    url, stop: async () => { srv.close(); await Promise.race([B.stop(), wait(8000)]); await clear(); },
    async open(where = '/imagedit/', o) {
      const p = await B.open(null, { width: 1280, height: 860, ...o });
      p.go = async u => { await p.send('Page.navigate', { url: url + u }); await wait(150); if (!/imagedit\//.test(u)) return p.until(() => document.readyState === 'complete' && !!window.__e); await p.until(() => document.readyState === 'complete' && typeof openFile === 'function' && GLOK !== undefined); await wait(300); await p.ev(TOOLS); };
      await p.go(where); return p;
    }
  };
}
// ページの中に置く道具
const TOOLS = () => {
  window.photo = async (i, name) => new File([await (await fetch('/__photo/' + i)).arrayBuffer()], name, { lastModified: 1, type: /jpe?g$/i.test(name) ? 'image/jpeg' : '' });
  window.b64 = (b, name, t = 1) => new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], name, { lastModified: t });
  window.done = async (f, n = 1200) => { for (let i = 0; i < n && !f(); i++) await new Promise(r => setTimeout(r, 25)); return f(); };
  // 書き出した絵（いまの補正で、原寸か長辺 size）
  window.shot = async (size = 0) => { Object.assign(EX, { fmt: 'png', size: String(size), cancel: false }); return createImageBitmap(await renderExport(() => { }, false)); };
  window.pixels = b => { const c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); return x.getImageData(0, 0, b.width, b.height).data; };
  // 絵を名前を付けて置き、あとで（ページを開き直したあとでも）見比べる。返すのは、いちばん大きい差と、違う画素の割合（%）
  const box = () => caches.open('imagedit-test');
  window.keepPix = async name => { await (await box()).put('/' + name, new Response(pixels(await shot()))); };
  window.diffPix = async name => { const a = pixels(await shot()), b = new Uint8Array(await (await (await box()).match('/' + name)).arrayBuffer()); if (a.length !== b.length) return [255, 100]; let m = 0, n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { n++; m = Math.max(m, Math.abs(a[i] - b[i])); } return [m, n / a.length * 100]; };
  window.sum = async d => [...new Uint8Array(await crypto.subtle.digest('SHA-256', d))].slice(0, 12).map(v => v.toString(16).padStart(2, '0')).join('');
};
