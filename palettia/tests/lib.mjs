// Palettia の画面のテストの土台。追加のパッケージは使わず、ヘッドレスの Chrome を動かして、マウスとキーで操作する（作りは ../../scanscore/tests/lib.mjs と同じ）
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const TMP = path.join(os.tmpdir(), 'palettia-test'), OUT = path.join(TMP, 'out');
fs.mkdirSync(OUT, { recursive: true });
export const wait = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };

export async function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const send = (d, type) => { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(d); };
    try {
      if (p === '/blank') return send('<!DOCTYPE html><title>blank</title>', TYPES['.html']);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
      send(fs.readFileSync(f), TYPES[path.extname(f)] || 'application/octet-stream');
    } catch { res.writeHead(404); res.end('not found'); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}`, close: () => srv.close() };
}

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
const KEYS = { ' ': ['Space', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], Tab: ['Tab', 9], Delete: ['Delete', 46], Backspace: ['Backspace', 8], ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40], Home: ['Home', 36], End: ['End', 35], F7: ['F7', 118], F8: ['F8', 119], F9: ['F9', 120], PageUp: ['PageUp', 33], PageDown: ['PageDown', 34], ',': ['Comma', 188], '.': ['Period', 190], '/': ['Slash', 191], '?': ['Slash', 191], '=': ['Equal', 187], '-': ['Minus', 189], '\\': ['Backslash', 220], '`': ['Backquote', 192], "'": ['Quote', 222], '[': ['BracketLeft', 219], ']': ['BracketRight', 221] };

export async function start() {
  const srv = await serve(), dir = fs.mkdtempSync(path.join(TMP, 'chrome-'));
  const proc = spawn(CHROME, ['--headless=new', `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-component-update',
    '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-accelerated-2d-canvas', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--window-size=1440,900', '--force-device-scale-factor=1',
    '--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2',
    ...(process.env.WEBFONT ? [] : ['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9,MAP fonts.gstatic.com 127.0.0.1:9']), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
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
  // 閉じ終わるまで待つ。閉じなければ、自分が起動したブラウザだけを子ごと止める（残ると、次のテストが遅くなる）
  const gone = new Promise(r => proc.on('exit', r)), force = () => { if (proc.exitCode !== null) return; try { if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); else proc.kill('SIGKILL'); } catch { } };
  const stop = async () => {
    send('Browser.close').catch(() => { });
    await Promise.race([gone, wait(3000)]); force(); srv.close();
    for (let i = 0; i < 20; i++) { try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { await wait(300); } }
  };
  process.on('exit', force);
  return { url: srv.url, send, subs, stop, open: (p, o) => openPage({ url: srv.url, send, subs }, p, o) };
}

async function openPage(B, pathname, { width = 1440, height = 900, mobile = false } = {}) { // mobile は、タッチの機器のまね
  const { targetId } = await B.send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await B.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p) => B.send(m, p, sessionId), errors = [];
  let drag = null;
  const sub = m => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push(d.exception?.description || d.text); }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.description || a.value).join(' '));
    if (m.method === 'Input.dragIntercepted') drag = m.params.data;
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }).catch(() => { });
  };
  B.subs.add(sub);
  await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }), send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 5 }), send('Emulation.setFocusEmulationEnabled', { enabled: true })]);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: PRE });
  let mods = 0, at = [0, 0];
  const p = {
    errors, send, targetId, url: B.url,
    async ev(fn, ...args) { // fn はモジュールの中で動く
      const src = typeof fn === 'function' ? `(${fn})(${args.map(a => JSON.stringify(a) ?? 'undefined').join(',')})` : fn;
      const r = await send('Runtime.evaluate', { expression: `(window.__e || eval)(${JSON.stringify(src)})`, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  ← ' + src.slice(0, 200));
      return r.result.value;
    },
    async until(fn, ...args) { for (const t0 = Date.now(); ;) { const v = await p.ev(fn, ...args); if (v) return v; if (Date.now() - t0 > 40000) throw new Error('待っても成り立ちません：' + String(fn).slice(0, 300) + ' ' + JSON.stringify(args) + ' ' + errors.join('\n')); await wait(80); } },
    async goto(u) {
      await send('Page.navigate', { url: B.url + u });
      await wait(100);
      for (let i = 0; i < 300; i++) { try { if (await p.ev(() => document.readyState === 'complete' && (typeof Pal !== 'undefined' || !location.pathname.startsWith('/palettia/')) && (!location.pathname.startsWith('/atelia/') || !!window.AppLink))) return; } catch { } await wait(100); }
      throw new Error('開けません ' + u + ' ' + errors.join('\n'));
    },
    async mouse(type, x, y, o = {}) { at = [x, y]; await send('Input.dispatchMouseEvent', { type, x, y, modifiers: o.mods ?? mods, button: o.button || (type === 'mouseMoved' && !o.down ? 'none' : 'left'), buttons: o.down || type === 'mousePressed' ? (o.button === 'right' ? 2 : 1) : 0, clickCount: o.count || (type === 'mouseMoved' ? 0 : 1), deltaX: o.dx || 0, deltaY: o.dy || 0 }); },
    move: (x, y, o) => p.mouse('mouseMoved', x, y, o),
    async click(x, y, o = {}) { if (typeof x === 'string') [x, y, o] = [...await p.center(x), y || {}]; await p.move(x, y, o); await p.mouse('mousePressed', x, y, o); await p.mouse('mouseReleased', x, y, o); await wait(30); },
    async dbl(x, y, o = {}) { if (typeof x === 'string') [x, y] = await p.center(x); await p.click(x, y, o); await p.mouse('mousePressed', x, y, { ...o, count: 2 }); await p.mouse('mouseReleased', x, y, { ...o, count: 2 }); await wait(30); },
    async drag(a, b, o = {}) { // o.mods 修飾キー（1 Alt、2 Ctrl、8 Shift）。o.hold(p) は、離す前に呼ぶ
      if (typeof a === 'string') a = await p.center(a); if (typeof b === 'string') b = await p.center(b);
      const n = o.steps || 8;
      await p.move(...a, o); await p.mouse('mousePressed', ...a, o);
      for (let i = 1; i <= n; i++) { await p.move(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, { ...o, down: true }); await wait(12); }
      await wait(60);
      if (o.hold) await o.hold(p);
      await p.mouse('mouseReleased', ...b, o); await wait(60);
    },
    async dnd(a, b, o = {}) { // HTML のドラッグ＆ドロップ
      if (typeof a === 'string') a = await p.center(a); if (typeof b === 'string') b = await p.center(b);
      drag = null;
      await send('Input.setInterceptDrags', { enabled: true });
      await p.move(...a); await p.mouse('mousePressed', ...a);
      for (let i = 1; i <= 12 && !drag; i++) { await p.move(a[0] + i * 3, a[1] + i, { down: true }); await wait(20); }
      for (let i = 0; i < 50 && !drag; i++) await wait(20);
      if (!drag) throw new Error('ドラッグが始まりません');
      const d = (type, x, y) => send('Input.dispatchDragEvent', { type, x, y, data: drag, modifiers: o.mods || 0 });
      await d('dragEnter', ...b); await d('dragOver', ...b); await d('dragOver', b[0] + 1, b[1]); await d('dragOver', ...b); await wait(40);
      if (o.hold) await o.hold(p);
      await d('drop', ...b);
      await p.mouse('mouseReleased', ...b); await send('Input.setInterceptDrags', { enabled: false }); await wait(60);
    },
    async wheel(x, y, dy, o = {}) { await p.mouse('mouseWheel', x, y, { ...o, dy }); await wait(50); },
    // 'Ctrl+Shift+K' のように書く。down・up で押しっぱなしにもできる
    async key(chord, how = 'press') {
      const parts = chord === '+' ? ['+'] : chord.split('+'), k = parts.pop() || '+', m = (parts.includes('Alt') ? 1 : 0) | (parts.includes('Ctrl') ? 2 : 0) | (parts.includes('Shift') ? 8 : 0);
      const name = { Space: ' ', Left: 'ArrowLeft', Right: 'ArrowRight', Up: 'ArrowUp', Down: 'ArrowDown' }[k] || k, one = /^[a-z0-9]$/i.test(name), up = name.toUpperCase();
      const [code, vk] = KEYS[name] || (/\d/.test(name) ? ['Digit' + name, name.charCodeAt(0)] : ['Key' + up, up.charCodeAt(0)]), key = one ? (m & 8 ? up : name.toLowerCase()) : name;
      const text = name.length === 1 && !(m & 3) ? key : name === 'Enter' ? '\r' : undefined;
      if (how !== 'up') await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: m, text });
      if (how !== 'down') await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: m });
      await wait(30);
    },
    type: text => send('Input.insertText', { text }),
    async fill(sel, v) { await p.click(sel); await p.key('Ctrl+A'); await p.type(String(v)); await p.key('Tab'); await wait(40); },
    async box(sel) { const r = await p.ev(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoViewIfNeeded?.(); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }, sel); if (!r) throw new Error('ありません：' + sel); return r; },
    async center(sel) { const b = await p.box(sel); return [b.x + b.w / 2, b.y + b.h / 2]; },
    async shot(name) { const { data } = await send('Page.captureScreenshot', { format: 'png' }); const f = path.join(OUT, name + '.png'); fs.writeFileSync(f, Buffer.from(data, 'base64')); return f; },
    // 指の操作。touchOn のあとで使う
    async touchOn() { await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); },
    fingers: (type, ...pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }),
    async tap(a) { if (typeof a === 'string') a = await p.center(a); await p.fingers('touchStart', a); await wait(30); await p.fingers('touchEnd'); await wait(60); },
    async slide(a, b, { hold = 0, steps = 10, at, end = true } = {}) { // hold は、動かす前に押しつづける時間
      if (typeof a === 'string') a = await p.center(a); if (typeof b === 'string') b = await p.center(b);
      await p.fingers('touchStart', a); await wait(hold || 20); for (let i = 1; i <= steps; i++) { await p.fingers('touchMove', [a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps]); await wait(20); }
      if (at) await at(p); if (end) { await p.fingers('touchEnd'); await wait(120); }
    },
    front: () => send('Page.bringToFront'),
    async close() { B.subs.delete(sub); await B.send('Target.closeTarget', { targetId }); },
  };
  if (pathname) await p.goto(pathname);
  return p;
}

// ページの中で先に動かすもの：保存先を選ぶ画面を使わず、書き出したファイルを __made に残す
export const PRE = `(() => {
  if (window.top !== window) return;
  try { delete Window.prototype.showSaveFilePicker; delete window.showSaveFilePicker; } catch {}
  window.__made = [];
  const blobs = new Map(), mk = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = b => { const u = mk.call(URL, b); blobs.set(u, b); return u; };
  HTMLAnchorElement.prototype.click = function () { if (this.download) window.__made.push(new File([blobs.get(this.href)], this.download, { type: blobs.get(this.href)?.type })); else click.call(this); };
  // 知らせは数秒で消えるので、出たものを残しておく
  window.__said = []; addEventListener('DOMContentLoaded', () => { const t = document.querySelector('#toasts'); if (t) new MutationObserver(L => { for (const m of L) for (const n of m.addedNodes) __said.push(n.textContent); }).observe(t, { childList: true }); });
  window.__wait = ms => new Promise(r => setTimeout(r, ms));
})();`;

// 確認用の絵を作って開く。shapes は [色, x, y, 幅, 高さ]（0〜1 の割合）。o.raw なら File を返すだけ
export const pic = (p, shapes, o = {}) => p.ev(async (shapes, o) => {
  const c = new OffscreenCanvas(o.w || 1000, o.h || 800), x = c.getContext('2d');
  for (const [f, a, b, w, h] of shapes) { x.fillStyle = f; x.fillRect(Math.round(a * c.width), Math.round(b * c.height), Math.round(w * c.width), Math.round(h * c.height)); }
  const b = await c.convertToBlob({ type: o.type || 'image/png', quality: o.q ?? .9 });
  return openPhoto(new File([b], o.name || '確認用.png', { type: b.type }));
}, shapes, o);
export const THREE = [['#d94f30', 0, 0, 1, .6], ['#2f6fb0', 0, .6, 1, .3], ['#f2c14e', 0, .9, 1, .1]];
export const FIVE = [['#d8d4cc', 0, 0, 1, 1], ['#1f4d5c', 0, 0, .3, 1], ['#e0202a', .5, .5, .05, .1], ['#6a8f4e', .6, 0, .2, 1], ['#f2c14e', .9, 0, .1, .5]];
// コピーした文字を __clip に残す
export const clip = p => p.ev(() => { window.__clip = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { __clip.push(t); } } }); });
export const now = p => p.ev(() => cur && { name: cur.name, saved: cur.ent.saved, id: cur.ent.id, count: cur.count, colors: cur.colors, theme: cur.theme, picks: cur.picks, base: cur.base, low: cur.photo?.low });
export const calm = p => p.until(() => !dirty && document.querySelector('#eState').textContent === '保存済み');
