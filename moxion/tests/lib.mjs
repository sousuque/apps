// Moxion のテストの土台。追加のパッケージは使わず、ヘッドレスの Chrome を 1 つだけ動かして、マウスとキーで操作する。作りは moviedit/tests/lib.mjs と同じ
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// 見た目・音・速さを比べる相手。/__base/ が、第 5 回の機能を足す前の版（2026-12-25）
export const BASES = { __base: '64aa765' };
export const TMP = path.join(os.tmpdir(), 'moxion-test'), MB = 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs';
export const OUT = path.join(TMP, 'out');
fs.mkdirSync(OUT, { recursive: true });
export const wait = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };

async function library() {
  const f = path.join(TMP, 'mediabunny-1.66.8.mjs');
  if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(MB)).arrayBuffer()));
  return fs.readFileSync(f);
}
const git = (b, p) => execFileSync('git', ['show', `${BASES[b]}:${p}`], { cwd: ROOT, maxBuffer: 1 << 28 });
// モジュールの中の変数に触れるように、配るときだけ window.__e を足す
const hook = html => html.replace(MB, '/__lib.mjs').replace('\nboot();\n', '\nboot();\nwindow.__e = s => eval(s);\n');

export async function serve() {
  const lib = await library();
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const send = (d, type) => { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(d); };
    try {
      if (p === '/__lib.mjs') return send(lib, TYPES['.js']);
      if (p === '/blank') return send('<!DOCTYPE html><title>blank</title>', TYPES['.html']);
      const base = p.match(/^\/(__base\d?)\//)?.[1];
      if (base) p = p.slice(base.length + 1);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
      let d = base ? git(base, p.slice(1)) : fs.readFileSync(f);
      if (p === '/moxion/index.html') d = hook(d.toString('utf8'));
      if (p === '/atelia/index.html') d = d.toString('utf8').replace(/\r\n/g, '\n').replace('\ninit();\nwindow.atelia=', '\nwindow.__e=s=>eval(s);\ninit();\nwindow.atelia=');
      send(d, TYPES[path.extname(f)] || 'application/octet-stream');
    } catch { res.writeHead(404); res.end('not found'); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}`, close: () => srv.close() };
}

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
const KEYS = { ' ': ['Space', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], Tab: ['Tab', 9], Delete: ['Delete', 46], Backspace: ['Backspace', 8], ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40], Home: ['Home', 36], End: ['End', 35], F2: ['F2', 113], F9: ['F9', 120], ',': ['Comma', 188], '.': ['Period', 190], '/': ['Slash', 191], '?': ['Slash', 191], '=': ['Equal', 187], '-': ['Minus', 189], '\\': ['Backslash', 220], '`': ['Backquote', 192], "'": ['Quote', 222], '[': ['BracketLeft', 219], ']': ['BracketRight', 221] };

export async function start() {
  const srv = await serve(), dir = fs.mkdtempSync(path.join(TMP, 'chrome-'));
  const proc = spawn(CHROME, ['--headless=new', `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-component-update',
    '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--window-size=1440,900', '--force-device-scale-factor=1',
    '--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2',
    '--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9,MAP fonts.gstatic.com 127.0.0.1:9', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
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
    async until(fn, ...args) { for (const t0 = Date.now(); ;) { const v = await p.ev(fn, ...args); if (v) return v; if (Date.now() - t0 > 60000) throw new Error('待っても成り立ちません：' + String(fn).slice(0, 300) + ' ' + JSON.stringify(args) + ' ' + errors.join('\n')); await wait(80); } },
    async goto(u) {
      await send('Page.navigate', { url: B.url + u });
      await wait(100);
      for (let i = 0; i < 300; i++) { try { if (await p.ev(() => document.readyState === 'complete' && (!!window.__e || !/\/(moxion|atelia)\//.test(location.pathname)))) return; } catch { } await wait(100); }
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
  window.__wait = ms => new Promise(r => setTimeout(r, ms));
})();`;

/* ---------- 編集画面を動かすための小さな道具（ページの中に置く） ---------- */
export async function kit(p) {
  await p.ev(async () => {
    const T = window.T = {};
    LS.set('tour', true); endTour();
    await mbReady;
    // 番号の分かる動画：左上から 4×3 のます目が、コマの番号の 2 進数になる。右の帯の色で素材を見分ける。音は step 秒ごとのクリック
    T.video = async ({ sec = 4, f = 30, w = 320, h = 180, hue = 0, name = 'v', sound = true, step = .5, alpha = false, paint = null, gop = 1 } = {}) => {
      const out = new MB.Output({ format: alpha ? new MB.WebMOutputFormat() : new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() }), c = new OffscreenCanvas(w, h), x = c.getContext('2d');
      const vs = new MB.CanvasSource(c, { codec: alpha ? 'vp9' : 'avc', bitrate: paint ? 6e6 : 1.5e6, keyFrameInterval: gop, latencyMode: 'quality', ...(alpha ? { alpha: 'keep' } : {}) });
      out.addVideoTrack(vs, { frameRate: f });
      const as = sound && new MB.AudioBufferSource({ codec: alpha ? 'opus' : 'aac', bitrate: 128000 });
      if (as) out.addAudioTrack(as);
      await out.start();
      if (as) await as.add(T.clicks(sec, step));
      const P2 = paint && eval('(' + paint + ')');
      for (let i = 0; i < Math.round(sec * f); i++) {
        x.clearRect(0, 0, w, h);
        if (P2) P2(x, i, w, h, f);
        else {
          if (!alpha) { x.fillStyle = '#404040'; x.fillRect(0, 0, w, h); }
          for (let b = 0; b < 12; b++) { x.fillStyle = i >> b & 1 ? '#fff' : '#000'; x.fillRect(b % 4 * w / 5, Math.floor(b / 4) * h / 3, w / 5, h / 3); }
          x.fillStyle = `hsl(${hue} 90% 50%)`; x.fillRect(w * .8, 0, w * .2, h);
        }
        await vs.add(i / f, 1 / f);
      }
      await out.finalize();
      return new File([out.target.buffer], `${name}.${alpha ? 'webm' : 'mp4'}`, { type: alpha ? 'video/webm' : 'video/mp4' });
    };
    T.clicks = (sec, step = .5, off = 0) => { const n = Math.round(sec * 48000), b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: 48000 }), d = new Float32Array(n); for (let t = off; t < sec; t += step) { const i0 = Math.round(t * 48000); for (let i = 0; i < 96 && i0 + i < n; i++) d[i0 + i] = .8 * Math.sin(i / 96 * Math.PI * 4) * (1 - i / 96); } b.copyToChannel(d, 0); b.copyToChannel(d, 1); return b; };
    T.tone = (sec, hz = 440, amp = .5) => { const n = Math.round(sec * 48000), b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: 48000 }), d = Float32Array.from({ length: n }, (_, i) => amp * Math.sin(i / 48000 * hz * 2 * Math.PI)); b.copyToChannel(d, 0); b.copyToChannel(d, 1); return b; };
    T.wav = (b, name) => { const n = b.length, v = new DataView(new ArrayBuffer(44 + n * 4)), W = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }, a = b.getChannelData(0), c = b.getChannelData(1); W(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); W(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, 48000, true); v.setUint32(28, 192000, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); W(36, 'data'); v.setUint32(40, n * 4, true); for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, a[i] * 32767, true); v.setInt16(46 + i * 4, c[i] * 32767, true); } return new File([v.buffer], name + '.wav', { type: 'audio/wav' }); };
    T.image = async (color, name, w = 320, h = 180) => { const c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(w * .1, h * .1, w * .2, h * .2); return new File([await c.convertToBlob()], name + '.png', { type: 'image/png' }); };
    T.fresh = async (o = {}) => { if (S.p) await goHome(); await openProject(newProject({ w: 640, h: 360, fps: 30, dur: 120, title: 'テスト', ...o }), '新規作成'); Save.soon(); };
    T.add = async f => (await importFiles([f]))[0].id;
    // 描いた絵をそのまま読む（キャッシュを通さない）。画面の上から並ぶ RGBA
    T.set = new Map();
    T.pix = async (f = S.f, o = {}, c = comp()) => locked(async () => { const nd = needs(c, f), media = nd.length ? await fetchMedia(nd, T.set) : null; renderComp(c, f, stage(c, o.s || 1, { media, ...o })); const b = G.cv.transferToImageBitmap(), v = new OffscreenCanvas(b.width, b.height), x = v.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close(); return x.getImageData(0, 0, v.width, v.height); });
    T.px = async (f, x, y, o) => { const d = await T.pix(f, o); return [...d.data.slice((y * d.width + x) * 4, (y * d.width + x) * 4 + 4)]; };
    T.at = (d, x, y) => [...d.data.slice((Math.round(y) * d.width + Math.round(x)) * 4, (Math.round(y) * d.width + Math.round(x)) * 4 + 4)];
    T.sum = d => { let h = 2166136261; const u = new Uint32Array(d.data.buffer); for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619); return h >>> 0; };
    // 2 枚の絵の違い：一番大きな差、平均の差
    T.diff = (a, b) => { let m = 0, s = 0; if (a.width !== b.width || a.height !== b.height) return { max: 999, mean: 999 }; for (let i = 0; i < a.data.length; i++) { const q = Math.abs(a.data[i] - b.data[i]); if (q > m) m = q; s += q; } return { max: m, mean: s / a.data.length }; };
    // 塗られているところの枠と重心
    T.ink = (d, test = (r, g, b, a) => r + g + b > 60) => { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0, sx = 0, sy = 0; for (let y = 0, i = 0; y < d.height; y++) for (let x = 0; x < d.width; x++, i += 4) if (test(d.data[i], d.data[i + 1], d.data[i + 2], d.data[i + 3])) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); n++; sx += x; sy += y; } return { x0, y0, x1, y1, n, cx: sx / n, cy: sy / n }; };
    // 動画の絵のコマの番号と帯の色を読む。box は、画面の中で素材のある場所（0〜1）
    T.read = (d, box = [0, 0, 1, 1]) => { const px = (u, v) => T.at(d, Math.floor((box[0] + u * box[2]) * d.width), Math.floor((box[1] + v * box[3]) * d.height)); let n = 0; for (let b = 0; b < 12; b++) if (px((b % 4 + .5) / 5, (Math.floor(b / 4) + .5) / 3)[1] > 128) n |= 1 << b; return { n, band: px(.9, .5) }; };
    // 音を、書き出しと同じやり方で作る
    T.mix = async (c = comp(), a = 0, b = c.dur) => { if (typeof prepAudio === 'function') await prepAudio(c); const x = new OfflineAudioContext(2, Math.ceil((b - a) / c.fps * 48000), 48000); schedule(x, x.destination, c, a, b, 0); return (await x.startRendering()).getChannelData(0); };
    T.hits = (d, sr = 48000, th = .15) => { const o = []; let last = -1; for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > th) { if (last < 0 || i - last > sr * .03) o.push(i / sr); last = i; } return o.map(t => Math.round(t * 1000) / 1000); };
    T.rms = (d, a, b, sr = 48000) => { let s = 0, n = 0; for (let i = Math.round(a * sr); i < Math.round(b * sr); i++) { s += d[i] * d[i]; n++; } return Math.sqrt(s / n); };
    T.export = async (o = {}, c = comp()) => runExport(c, exportOpts(c, { fmt: 'mp4', scale: 100, gfps: 15, q: 'high', audio: true, trans: false, range: 'all', name: 'out', ...o }), { stop: false, tick() { } });
    // 書き出したものの、時刻 ts の絵
    T.frames = async (blob, ts, alpha) => { const inp = new MB.Input({ source: new MB.BlobSource(blob), formats: MB.ALL_FORMATS }), vt = await inp.getPrimaryVideoTrack(), k = new MB.CanvasSink(vt, { poolSize: 0, alpha: !!alpha }), out = []; for (const t of ts) { const w = await k.getCanvas(t), c = new OffscreenCanvas(w.canvas.width, w.canvas.height), x = c.getContext('2d'); x.drawImage(w.canvas, 0, 0); out.push(x.getImageData(0, 0, c.width, c.height)); } return out; };
    T.sound = async blob => (await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
    // ページをまたいで絵や音を渡す（テストだけの置き場）
    T.db = () => new Promise((ok, ng) => { const r = indexedDB.open('moxion-test', 1); r.onupgradeneeded = () => r.result.createObjectStore('x'); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
    T.keep = async (k, v) => { const d = await T.db(); await new Promise((ok, ng) => { const t = d.transaction('x', 'readwrite'); t.objectStore('x').put(v, k); t.oncomplete = ok; t.onerror = () => ng(t.error); }); d.close(); };
    T.take = async k => { const d = await T.db(), v = await new Promise((ok, ng) => { const q = d.transaction('x').objectStore('x').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); }); d.close(); return v; };
    // 描いてかかる時間（ミリ秒）。GPU の仕事が終わるまで待つ
    T.speed = async (n = 60, c = comp(), s = .5) => { const px = new Uint8Array(4); renderComp(c, 0, stage(c, s)); const t0 = performance.now(); for (let i = 0; i < n; i++) { renderComp(c, Math.floor(i * c.dur / n), stage(c, s, { media: T.media })); G.gl.readPixels(0, 0, 1, 1, G.gl.RGBA, G.gl.UNSIGNED_BYTE, px); } return (performance.now() - t0) / n; };
    T.toast = () => $$('#toasts .toast').map(x => x.textContent).join(' / ');
    // 画面の描き直しが済むまで待つ
    T.idle = async () => { for (let i = 0; i < 400 && (queued || PV.busy); i++) await __wait(10); await __wait(40); };
  });
}
// 起動画面まで開き、道具を置く
export const ready = async (open, url = '/moxion/', size) => { const p = await open(url, size); await p.until(() => G.ok && !$('#home').hidden && $('#rcs').children.length > 0); await kit(p); return p; }; // 最近の作品が並ぶのは、起動の一番最後（ほかのアプリとの受け渡しの用意が済んだあと）
// 保存してから開き直す
export const reopen = async p => {
  const id = await p.ev(async () => { Save.dirty = true; await Save.now(); return S.p.id; });
  await p.goto('/moxion/?project=' + id);
  await p.until(() => S.p && H.i === 0 && S.p.assets.every(a => RT.get(a.id)));
  await kit(p);
};
// メニューや右クリックで開いた一覧から、項目を選ぶ。「A > B」で入れ子
export const choose = async (p, path) => {
  for (const [i, label] of path.split(' > ').entries()) {
    const q = await p.until((l, i) => { const m = OPEN && (i ? OPEN.sub : OPEN.m), b = m && [...m.querySelectorAll('.mi')].find(x => x.querySelector('span').textContent === l); if (!b) return m ? { none: [...m.querySelectorAll('.mi')].map(x => x.textContent).join() } : null; if (b.disabled) return { off: 1 }; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, label, i);
    if (q.none) throw new Error(`「${label}」がありません：${q.none}`);
    if (q.off) return false;
    await p.click(q.x, q.y); await wait(120);
  }
  return true;
};
export const menubar = async (p, name, path) => { const q = await p.ev(n => { const r = $$('#menus .mb').find(b => b.textContent === n).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, name); await p.click(...q); return choose(p, path); };
// 作業面の上の場所（コンポジションの座標）を、画面の座標に直す
export const spot = (p, x, y) => p.ev((x, y) => { const r = WK.getBoundingClientRect(), q = c2s(x, y); return [r.left + q[0], r.top + q[1]]; }, x, y);
// 設定パネルの項目（表示名）の場所
export const row = (p, label, sel = '*') => p.until((label, sel) => { const e = $$('#bodyR .pr,#bodyR .sl').find(r => ($('.lb', r) || $('label', r))?.textContent === label), t = sel === '*' ? e : e && $(sel, e); if (!t) return null; t.scrollIntoView({ block: 'center' }); const b = t.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, label, sel);
// 設定パネルの、文字が合うボタンを押す
export const press = async (p, label, root = '#bodyR') => { const q = await p.until((l, r) => { const b = $$(r + ' button').find(x => x.textContent === l || x.getAttribute('aria-label') === l); if (!b) return null; b.scrollIntoView({ block: 'center' }); const c = b.getBoundingClientRect(); return [c.x + c.width / 2, c.y + c.height / 2]; }, label, root); await p.click(...q); await p.ev(() => T.idle()); };

/* ---------- 確かめて、結果を並べる ---------- */
export function report() {
  const R = { ok: 0, ng: 0, bad: [] };
  R.group = '';
  R.is = (name, v, info) => { if (v) { R.ok++; if (process.env.V) console.log('  ok', name); } else { R.ng++; R.bad.push(`${R.group} › ${name}`); console.log(`  NG ${name}`, info === undefined ? '' : JSON.stringify(info)?.slice(0, 900)); } };
  R.eq = (name, a, b) => R.is(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b });
  R.near = (name, a, b, tol = 1e-3) => R.is(name, Array.isArray(b) ? a?.length === b.length && b.every((x, i) => Math.abs(a[i] - x) <= tol) : Math.abs(a - b) <= tol, { got: a, want: b });
  return R;
}
