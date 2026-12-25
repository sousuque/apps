// 画面を操作するテストの土台。追加のパッケージは使わず、ヘッドレスの Chrome を 1 つだけ動かして、マウス・キー・ペン・指で操作する
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// 見た目を比べる相手。/__base/ が、第 3 回の機能を足す前の版（2026-12-24）、/__base3/ が、第 4 回の機能を足す前の版（2026-12-25）、/__base4/ が、グループの不透明度と遠近変形を直す前の版（2026-12-25）
export const BASE = '1e73fd3', BASE3 = 'd28df03', BASE4 = '7b57ed6';
export const TMP = path.join(os.tmpdir(), 'atelia-test'), OUT = path.join(TMP, 'out');
fs.mkdirSync(OUT, { recursive: true });
export const wait = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json' };
const old = new Map(), git = p => { if (!old.has(p)) old.set(p, execFileSync('git', ['show', p], { cwd: ROOT, maxBuffer: 1 << 28 })); return old.get(p); };
// 中の関数と変数に触れるように、配るときだけ window.__e を足す
const hook = html => html.replace(/\r\n/g, '\n').replace('\ninit();\nwindow.atelia=', '\nwindow.__e=s=>eval(s);\ninit();\nwindow.atelia=').replace('\nboot();\n</script>', '\nwindow.__e=s=>eval(s);\nboot();\n</script>');

export async function serve() {
  // テストの途中で index.html を書き換えても結果が変わらないように、始めに読んでおく
  const now = hook(fs.readFileSync(path.join(ROOT, 'atelia/index.html'), 'utf8'));
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const send = (d, type) => { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(d); };
    try {
      if (p === '/blank') return send('<!DOCTYPE html><title>blank</title>', TYPES['.html']);
      const m = /^\/__(base[34]?)(?=\/)/.exec(p), base = m && `${m[1] === 'base4' ? BASE4 : m[1] === 'base3' ? BASE3 : BASE}:`;
      if (m) p = p.slice(m[0].length);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
      const own = p === '/atelia/index.html';
      const d = base ? (own ? hook(git(base + p.slice(1)).toString('utf8')) : git(base + p.slice(1))) : own ? now : p === '/moxion/index.html' ? hook(fs.readFileSync(f, 'utf8')) : fs.readFileSync(f);
      send(d, TYPES[path.extname(f)] || 'application/octet-stream');
    } catch { res.writeHead(404); res.end('not found'); }
  });
  await new Promise(r => srv.listen(+process.env.PORT || 0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}`, close: () => srv.close() };
}

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
const KEYS = { ' ': ['Space', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], Tab: ['Tab', 9], Delete: ['Delete', 46], Backspace: ['Backspace', 8], ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40], Home: ['Home', 36], End: ['End', 35], F6: ['F6', 117], F8: ['F8', 119], ',': ['Comma', 188], '.': ['Period', 190], '/': ['Slash', 191], '=': ['Equal', 187], '-': ['Minus', 189], ';': ['Semicolon', 186], "'": ['Quote', 222], '\\': ['Backslash', 220], '[': ['BracketLeft', 219], ']': ['BracketRight', 221] };

export async function start() {
  // 途中で止めたときに残った、このテストの古い作業フォルダを片付ける（使用中のものは消えずに残る）
  for (const d of fs.readdirSync(TMP)) if (/^chrome-\w{6}$/.test(d) && Date.now() - fs.statSync(path.join(TMP, d)).mtimeMs > 36e5) try { fs.rmSync(path.join(TMP, d), { recursive: true, force: true }); } catch { }
  const srv = await serve(), dir = fs.mkdtempSync(path.join(TMP, 'chrome-'));
  const proc = spawn(CHROME, ['--headless=new', `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-component-update',
    '--window-size=1440,900', '--force-device-scale-factor=1', '--lang=ja',
    '--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2',
    // GPU で描くと、同じ絵でも文字の縁などがわずかに変わる。いつも同じ結果になるように CPU で描く（GPU=1 で本物に近い描き方にする）
    ...(process.env.GPU ? [] : ['--disable-accelerated-2d-canvas']),
    // 見た目を比べるときに書体の読み込みの早さで結果が変わらないよう、Web フォントは読まない（FONTS=1 で読む）
    ...(process.env.FONTS ? [] : ['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9,MAP fonts.gstatic.com 127.0.0.1:9']), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((res, rej) => {
    let s = '';
    proc.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) res(m[0]); });
    proc.on('exit', c => rej(new Error('Chrome が終わりました ' + c + s)));
    setTimeout(() => rej(new Error('Chrome が起動しません')), 60000);
  });
  const sock = new WebSocket(ws), wait1 = new Map(), subs = new Set();
  await new Promise((r, j) => { sock.onopen = r; sock.onerror = j; });
  let id = 0;
  sock.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const p = wait1.get(m.id); wait1.delete(m.id); m.error ? p[1](new Error(`${p[2]}: ${m.error.message}`)) : p[0](m.result); } else for (const f of subs) f(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { wait1.set(++id, [res, rej, method]); sock.send(JSON.stringify({ id, method, params, sessionId })); });
  const stop = async () => {
    try { await Promise.race([send('Browser.close'), wait(3000)]); } catch { }
    try { proc.kill(); } catch { }
    srv.close();
    for (let i = 0; i < 20; i++) { try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { await wait(300); } }
  };
  process.on('exit', () => { try { proc.kill(); } catch { } });
  return { url: srv.url, send, subs, stop, open: (p, o) => openPage({ url: srv.url, send, subs }, p, o) };
}

// ページより先に動かすもの：案内を出さず、日本語にそろえ、保存先を選ぶ画面を使わず、書き出したファイルを __made に残す
const PRE = lang => `(() => {
  if (window.top !== window) return;
  try { localStorage.setItem('atelia.guide', '1'); if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('atelia.lang', '"${lang}"'); } } catch {}
  for (const k of ['showSaveFilePicker', 'showOpenFilePicker']) try { delete Window.prototype[k]; delete window[k]; } catch {}
  window.__made = [];
  const blobs = new Map(), mk = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = b => { const u = mk.call(URL, b); blobs.set(u, b); return u; };
  HTMLAnchorElement.prototype.click = function () { if (this.download) window.__made.push(new File([blobs.get(this.href)], this.download, { type: blobs.get(this.href)?.type })); else click.call(this); };
  window.__wait = ms => new Promise(r => setTimeout(r, ms));
})();`;

async function openPage(B, pathname, { width = 1440, height = 900, mobile = false, lang = 'ja', dark = false } = {}) {
  const { targetId } = await B.send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await B.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p) => B.send(m, p, sessionId), errors = [];
  const sub = m => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push(d.exception?.description || d.text); }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.description || a.value).join(' '));
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }).catch(() => { });
  };
  B.subs.add(sub);
  await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }), send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 5 }), send('Emulation.setFocusEmulationEnabled', { enabled: true }),
    send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] })]);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: PRE(lang) });
  const p = {
    errors, send, targetId, url: B.url,
    async ev(fn, ...args) { // fn は index.html の中で動く
      const src = typeof fn === 'function' ? `(${fn})(${args.map(a => JSON.stringify(a) ?? 'undefined').join(',')})` : fn;
      const r = await send('Runtime.evaluate', { expression: `(window.__e || eval)(${JSON.stringify(src)})`, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  ← ' + src.slice(0, 200));
      return r.result.value;
    },
    async until(fn, ...args) { for (const t0 = Date.now(); ;) { const v = await p.ev(fn, ...args); if (v) return v; if (Date.now() - t0 > 60000) throw new Error('待っても成り立ちません：' + String(fn).slice(0, 300) + ' ' + JSON.stringify(args) + ' ' + errors.join('\n')); await wait(60); } },
    async goto(u) {
      await send('Page.navigate', { url: B.url + u });
      await wait(100);
      for (let i = 0; i < 300; i++) { try { if (await p.ev(() => document.readyState !== 'loading' && (!!window.__e && !!window.atelia || !location.pathname.includes('atelia')))) return; } catch { } await wait(100); }
      throw new Error('開けません ' + u + ' ' + errors.join('\n'));
    },
    async mouse(type, x, y, o = {}) { await send('Input.dispatchMouseEvent', { type, x, y, modifiers: o.mods ?? 0, button: o.button || (type === 'mouseMoved' && !o.down ? 'none' : 'left'), buttons: o.down || type === 'mousePressed' ? (o.button === 'right' ? 2 : 1) : 0, clickCount: o.count || (type === 'mouseMoved' ? 0 : 1), deltaX: o.dx || 0, deltaY: o.dy || 0, pointerType: o.pen ? 'pen' : 'mouse', force: o.force ?? 0, tiltX: o.tiltX ?? 0, tiltY: o.tiltY ?? 0 }); },
    move: (x, y, o) => p.mouse('mouseMoved', x, y, o),
    async click(x, y, o = {}) { if (typeof x === 'string') [x, y, o] = [...await p.center(x), y || {}]; await p.move(x, y, o); await p.mouse('mousePressed', x, y, o); await p.mouse('mouseReleased', x, y, o); await wait(30); },
    async dbl(x, y, o = {}) { if (typeof x === 'string') [x, y] = await p.center(x); await p.click(x, y, o); await p.mouse('mousePressed', x, y, { ...o, count: 2 }); await p.mouse('mouseReleased', x, y, { ...o, count: 2 }); await wait(30); },
    async drag(a, b, o = {}) { // o.mods 修飾キー（1 Alt、2 Ctrl、8 Shift）。o.via は途中の点。o.hold(p) は、離す前に呼ぶ
      if (typeof a === 'string') a = await p.center(a); if (typeof b === 'string') b = await p.center(b);
      const P = [a, ...(o.via || []), b], n = o.steps || 8;
      await p.move(...a, o); await p.mouse('mousePressed', ...a, o);
      for (let k = 1; k < P.length; k++) for (let i = 1; i <= n; i++) { const [u, v] = [P[k - 1], P[k]]; await p.move(u[0] + (v[0] - u[0]) * i / n, u[1] + (v[1] - u[1]) * i / n, { ...o, down: true }); await wait(o.gap ?? 8); }
      await wait(40);
      if (o.hold) await o.hold(p);
      await p.mouse('mouseReleased', ...b, o); await wait(50);
    },
    async wheel(x, y, dy, o = {}) { await p.mouse('mouseWheel', x, y, { ...o, dy }); await wait(50); },
    // 'Ctrl+Shift+K' のように書く。down・up で押しっぱなしにもできる
    async key(chord, how = 'press') {
      const parts = chord === '+' ? ['+'] : chord.split('+'), k = parts.pop() || '+', m = (parts.includes('Alt') ? 1 : 0) | (parts.includes('Ctrl') ? 2 : 0) | (parts.includes('Shift') ? 8 : 0);
      const name = { Space: ' ', Left: 'ArrowLeft', Right: 'ArrowRight', Up: 'ArrowUp', Down: 'ArrowDown' }[k] || k, one = /^[a-z0-9]$/i.test(name), up = name.toUpperCase();
      const [code, vk] = KEYS[name] || (/\d/.test(name) ? ['Digit' + name, name.charCodeAt(0)] : ['Key' + up, up.charCodeAt(0)]), key = one ? (m & 8 ? up : name.toLowerCase()) : name;
      const text = name.length === 1 && !(m & 3) ? key : name === 'Enter' ? '\r' : undefined;
      if (how !== 'up') await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: m, text, commands: m === 2 && up === 'A' ? ['selectAll'] : undefined });
      if (how !== 'down') await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: m });
      await wait(30);
    },
    type: text => send('Input.insertText', { text }),
    async fill(sel, v) { await p.click(sel); await p.key('Ctrl+A'); await p.type(String(v)); await p.key('Enter'); await wait(40); },
    async pick(sel, v) { await p.ev((s, v) => { const e = document.querySelector(s); if (!e) throw new Error('ありません：' + s); e.value = v; if (e.value !== v) throw new Error(`「${v}」を選べません：` + s); e.dispatchEvent(new Event('change', { bubbles: true })); }, sel, v); await wait(40); },
    async box(sel) { const r = await p.ev(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoViewIfNeeded?.(); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }, sel); if (!r) throw new Error('ありません：' + sel); return r; },
    async center(sel) { const b = await p.box(sel); return [b.x + b.w / 2, b.y + b.h / 2]; },
    async shot(name, clip) { const { data } = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3], scale: clip[4] || 1 } } : {}) }); const f = path.join(OUT, name + '.png'); fs.writeFileSync(f, Buffer.from(data, 'base64')); return f; },
    async size(width, height, mobile = false) { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }); await wait(120); },
    async touchOn() { await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); },
    fingers: (type, ...pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }),
    async tap(a) { if (typeof a === 'string') a = await p.center(a); await p.fingers('touchStart', a); await wait(30); await p.fingers('touchEnd'); await wait(60); },
    async slide(a, b, { hold = 0, steps = 8, end = true } = {}) { await p.fingers('touchStart', a); await wait(hold || 20); for (let i = 1; i <= steps; i++) { await p.fingers('touchMove', [a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps]); await wait(16); } if (end) { await p.fingers('touchEnd'); await wait(100); } },
    front: () => send('Page.bringToFront'),
    async close() { B.subs.delete(sub); await B.send('Target.closeTarget', { targetId }); },
  };
  if (pathname) await p.goto(pathname);
  return p;
}

/* ---------- 編集画面を動かすための小さな道具（ページの中の K） ---------- */
export async function kit(p) {
  await p.ev(() => {
    const K = window.K = {};
    K.fresh = async (w = 800, h = 600, o = {}) => { if (dlg.open) dlg.close(); createDoc({ name: 'test', w, h, ...o }); await K.ready(); };
    K.ready = async () => { for (let i = 0; i < 400 && !S.ready; i++) await __wait(20); await imagesReady(); await __wait(80); };
    K.load = async doc => { loadDoc(structuredClone(doc)); await K.ready(); relayoutTexts(); };
    K.json = () => { syncConnectors(); return JSON.parse(JSON.stringify(serializeDoc())); };
    // いちばん上に置いて選ぶ
    K.add = (type, o = {}, text) => { const n = mkNode(type, o); if (text) { Object.assign(n.text, text); if (n.text.vertical || n.text.autoW) { const L = layoutText(n); n.w = L.w; n.h = L.h; } else applyLayout(n); } artboards()[0].children.push(n); reindex(); select([n.id]); commit('add'); return n.id; };
    K.sel = () => selNodes()[0];
    // 作品の座標 → 画面の座標
    K.at = (x, y) => { const r = stage.getBoundingClientRect(), q = d2s(x, y); return [r.left + q.x, r.top + q.y]; };
    K.px = (c, x, y) => [...c.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data];
    K.art = (s = 1, o = {}) => renderArtboardCanvas(artboards()[o.i || 0], s, !!o.transparent, null);
    K.image = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); return c; };
    K.asset = (w, h, fn) => { const c = K.image(w, h, fn), a = { id: uid(), type: 'image', name: 'img', mime: 'image/png', data: c.toDataURL(), w, h }; S.doc.assets[a.id] = a; imgOf(a.id); return a.id; };
    K.draw = async (url, w, h) => { const i = await loadImg(url), c = document.createElement('canvas'); c.width = w || i.naturalWidth; c.height = h || i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c; };
    // 2 枚の絵の違い。max 最大の差、n 差が 8 を超える画素の割合（%）、avg 平均の差
    K.diff = (a, b, th = 8) => { if (a.width !== b.width || a.height !== b.height) return { size: [a.width, a.height, b.width, b.height] }; const p = a.getContext('2d').getImageData(0, 0, a.width, a.height).data, q = b.getContext('2d').getImageData(0, 0, b.width, b.height).data; let max = 0, n = 0, s = 0; for (let i = 0; i < p.length; i += 4) { let m = 0; const A = p[i + 3] / 255, B = q[i + 3] / 255; for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(p[i + k] * A - q[i + k] * B)); m = Math.max(m, Math.abs(p[i + 3] - q[i + 3])); if (m > max) max = m; if (m > th) n++; s += m; } return { max: Math.round(max), n: +(n / (p.length / 4) * 100).toFixed(3), avg: +(s / (p.length / 4)).toFixed(3) }; };
    K.svg = async (st = {}) => { const s = await renderWarm(() => exportSVG({ scope: 'ab', transparent: false, ...st }, artboards()[0])); return s; };
    K.svgCanvas = async s => { const ab = artboards()[0], c = await K.draw(URL.createObjectURL(new Blob([s || await K.svg()], { type: 'image/svg+xml' })), ab.w, ab.h); return c; };
    K.toast = () => $$('#toasts .toast').map(x => x.textContent).join(' / ');
    K.b64 = async b => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  });
}
// ホームまで開き、道具を置いて、新しい作品を作る
export const ready = async (open, o = {}) => {
  const p = await open(o.url || '/atelia/', o);
  await kit(p);
  if (o.doc !== false) await p.ev((w, h, d) => K.fresh(w, h, d), o.w || 800, o.h || 600, o.d || {});
  return p;
};
// 作品の座標を、画面の座標にする
export const at = (p, x, y) => p.ev((x, y) => K.at(x, y), x, y);
export const save = async (p, name, js) => { const f = path.join(OUT, name), b = await p.ev(js); fs.writeFileSync(f, Buffer.from(b, 'base64')); return f; };
// メニューの項目を、名前で選ぶ。['編集', '変形', 'スキュー'] のように書く
export const menu = async (p, ...names) => {
  const hit = (sel, t) => p.ev((sel, t) => { const b = $$(sel).filter(x => !x.closest('.out')).find(x => (x.querySelector('span')?.textContent || x.textContent) === t); if (!b) return null; if (b.disabled) return 'off'; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return [r.left + Math.min(40, r.width / 2), r.top + r.height / 2]; }, sel, t);
  for (const [i, t] of names.entries()) {
    const q = await hit(i > 1 ? '.menu.sub .mi' : i ? '.menu .mi' : '#menus .mb', t);
    if (q === 'off') { await p.key('Escape'); await p.key('Escape'); return false; }
    if (!q) throw new Error(`メニューに「${t}」がありません`);
    await p.click(...q); await wait(120);
  }
  return true;
};
// Python（PyMuPDF）があれば、PDF を絵にする。なければ null
export function pdfPng(file, scale = 1) {
  const out = file.replace(/\.pdf$/, '.png');
  try { execFileSync('python', ['-c', 'import sys,pymupdf\nd=pymupdf.open(sys.argv[1]);d[0].get_pixmap(matrix=pymupdf.Matrix(float(sys.argv[3]),float(sys.argv[3]))).save(sys.argv[2])', file, out, String(scale)], { stdio: ['ignore', 'ignore', 'pipe'] }); return out; }
  catch (e) { if (!pdfPng.told) { pdfPng.told = true; console.log('  （PyMuPDF がないため、PDF の絵は確かめません）', String(e.stderr || e).slice(0, 200)); } return null; }
}
export const readB64 = f => fs.readFileSync(f).toString('base64');

/* ---------- 確かめて、結果を並べる ---------- */
export function report() {
  const R = { ok: 0, ng: 0, bad: [] };
  R.group = '';
  R.is = (name, v, info) => { if (v) { R.ok++; if (process.env.V) console.log('  ok', name, info === undefined ? '' : JSON.stringify(info)?.slice(0, 300)); } else { R.ng++; R.bad.push(`${R.group} › ${name}`); console.log(`  NG ${name}`, info === undefined ? '' : JSON.stringify(info)?.slice(0, 900)); } };
  R.eq = (name, a, b) => R.is(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b });
  R.near = (name, a, b, tol = 1e-3) => R.is(name, Array.isArray(b) ? a?.length === b.length && b.every((x, i) => Math.abs(a[i] - x) <= tol) : Math.abs(a - b) <= tol, { got: a, want: b });
  return R;
}
// PDF の中身を、書き出したコードとは別に読む。objs = [{ id, dict, data: 展開した中身 }]
export function pdfRaw(file) {
  const b = fs.readFileSync(file), s = b.toString('latin1'), objs = [];
  for (const m of s.matchAll(/(?:^|\n)(\d+) 0 obj\n/g)) {
    const at = m.index + m[0].length, st = s.indexOf('stream\n', at), en = s.indexOf('\nendobj', at), has = st >= 0 && st < en && /\/Length \d+>>\n$/.test(s.slice(at, st));
    const dict = s.slice(at, has ? st - 1 : en), len = has && +/\/Length (\d+)>>$/.exec(dict)[1]; let data = has ? b.subarray(st + 7, st + 7 + len) : null;
    if (data && dict.includes('/FlateDecode')) data = zlib.inflateSync(data); objs.push({ id: +m[1], dict, data });
  }
  return { objs, all: s, ops: objs.filter(o => o.data && !/\/Subtype\/Image|FontFile|CIDFontType0C|FunctionType/.test(o.dict)).map(o => o.data.toString('latin1')).join('\n') };
}
// Python（PyMuPDF）で、ページの枠・文字・フォントを読む。なければ null
export function pdfInfo(file, page = 0) {
  try { return JSON.parse(execFileSync('python', ['-c', 'import sys,json,pymupdf\nd=pymupdf.open(sys.argv[1]);p=d[int(sys.argv[2])]\nprint(json.dumps({"n":len(d),"media":list(p.mediabox),"trim":list(p.trimbox),"bleed":list(p.bleedbox),"text":p.get_text(),"fonts":[f[3] for f in d.get_page_fonts(int(sys.argv[2]))],"chars":[[c["c"],c["origin"][0],c["origin"][1]] for b in p.get_text("rawdict")["blocks"] if b["type"]==0 for l in b["lines"] for s in l["spans"] for c in s["chars"]],"warn":pymupdf.TOOLS.mupdf_warnings()}))', file, String(page)], { env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).toString()); }
  catch (e) { if (!pdfPng.told) { pdfPng.told = true; console.log('  （PyMuPDF がないため、PDF の中の文字は確かめません）', String(e.stderr || e).slice(0, 200)); } return null; }
}
