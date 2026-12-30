// Wavision のテストの土台。追加のパッケージは使わず、ヘッドレスの Chrome を 1 つ動かして、マウスとキーで操作する。作りは moxion/tests/lib.mjs と同じ
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/* 受け渡しの相手（Melodix・Audios・moviedit）は中の変数が外から見えないので、配るときだけ window.__e を足す */
const HOOK = { melodix: ['window.Melodix={', a => 'window.__e=s=>eval(s);\n' + a], moviedit: ['window.moviedit = {', a => 'window.__e = s => eval(s);\n' + a], audios: ['\nmain();\n</script>', a => a.replace('</script>', 'window.__e=s=>eval(s);\n</script>')] };
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const TMP = path.join(os.tmpdir(), 'wavision-test'), OUT = path.join(TMP, 'out');
fs.mkdirSync(OUT, { recursive: true });
export const wait = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.json': 'application/json', '.wasm': 'application/wasm' };
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
/* index.html の中の engine だけを取り出して、Node で動かす */
export const engine = () => new Function(fs.readFileSync(path.join(ROOT, 'wavision/index.html'), 'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1] + ';return WV')();

export function report() {
  const R = { ok: 0, ng: 0, bad: [], group: '', is(name, v, note = '') { if (v) { R.ok++; if (process.env.V) console.log('  ok', name, note); } else { R.ng++; R.bad.push(`${R.group}: ${name} ${note}`); console.log('  NG', name, note); } }, eq(name, a, b) { const x = JSON.stringify(a), y = JSON.stringify(b); R.is(name, x === y, x === y ? '' : `${x} ≠ ${y}`); }, near(name, a, b, d) { R.is(name, Math.abs(a - b) <= d, `${a}（目標 ${b} ± ${d}）`); } };
  return R;
}
const serve = () => new Promise(res => { const srv = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/blank') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!DOCTYPE html><title>blank</title>'); } if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); const hk = HOOK[p.split('/')[1]]; let d = fs.readFileSync(f); if (hk && /index\.html$/.test(p)) { const h = d.toString('utf8'); if (!h.includes(hk[0])) throw new Error('hook ' + p); d = h.replace(hk[0], hk[1]); } r.end(d); }); srv.listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${srv.address().port}`, close: () => srv.close() })); });
const KEYS = { ' ': ['Space', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], Home: ['Home', 36], End: ['End', 35], ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40], ',': ['Comma', 188], '.': ['Period', 190] };
/* 保存先を選ぶ画面は自動では押せないので使わず、書き出したファイルを __made に残す */
const PRE = `(() => { try { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } catch {} window.__made = []; const real = URL.createObjectURL, blobs = new Map(); URL.createObjectURL = b => { const u = real.call(URL, b); blobs.set(u, b); return u; }; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__made.push({ name: this.download, blob: blobs.get(this.href) }); else click.call(this); }; })()`;

export async function start({ gpu } = {}) {
  const srv = await serve(), dir = fs.mkdtempSync(path.join(TMP, 'chrome-'));
  const proc = spawn(CHROME, ['--headless=new', `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--window-size=1440,900', '--force-device-scale-factor=1', ...(gpu === false ? ['--disable-gpu'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((res, rej) => { let s = ''; proc.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) res(m[0]); }); proc.on('exit', c => rej(new Error('Chrome が終わりました ' + c + s))); setTimeout(() => rej(new Error('Chrome が起動しません')), 60000); });
  const sock = new WebSocket(ws), pend = new Map(), subs = new Set(); await new Promise((r, j) => { sock.onopen = r; sock.onerror = j; }); let id = 0;
  sock.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p[1](new Error(`${p[2]}: ${m.error.message}`)) : p[0](m.result); } else for (const f of subs) f(m); };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { pend.set(++id, [res, rej, method]); sock.send(JSON.stringify({ id, method, params, sessionId })); });
  const stop = async () => { try { await Promise.race([send('Browser.close'), wait(3000)]); } catch { } try { proc.kill(); } catch { } srv.close(); for (let i = 0; i < 20; i++) { try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { await wait(300); } } };
  process.on('exit', () => { try { proc.kill(); } catch { } });
  return { url: srv.url, send, subs, stop, open: (p, o) => page({ url: srv.url, send, subs }, p, o) };
}
async function page(B, where, { width = 1440, height = 900, mobile = false, ctx } = {}) { // ctx は、保存領域を分けるための入れ物
  const { targetId } = await B.send('Target.createTarget', { url: 'about:blank', browserContextId: ctx }), { sessionId } = await B.send('Target.attachToTarget', { targetId, flatten: true }), send = (m, p) => B.send(m, p, sessionId), errors = [];
  const sub = m => { if (m.sessionId !== sessionId) return; if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push(d.exception?.description || d.text); } if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.description || a.value).join(' ')); if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }).catch(() => { }); }; B.subs.add(sub);
  await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }), send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 5 }), send('Emulation.setFocusEmulationEnabled', { enabled: true })]); await send('Page.addScriptToEvaluateOnNewDocument', { source: PRE });
  const p = {
    errors, send,
    async ev(fn, ...args) { const r = await send('Runtime.evaluate', { expression: `(window.__e || eval)(${JSON.stringify(typeof fn === 'function' ? `(${fn})(${args.map(a => JSON.stringify(a) ?? 'undefined').join(',')})` : fn)})`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  ← ' + String(fn).slice(0, 160)); return r.result.value; },
    async until(fn, ...args) { for (const t0 = Date.now(); ;) { let v; try { v = await p.ev(fn, ...args); } catch (e) { if (Date.now() - t0 > 45000) throw e; } if (v) return v; if (Date.now() - t0 > 45000) throw new Error('待っても成り立ちません：' + String(fn).slice(0, 200) + '\n' + errors.join('\n')); await wait(80); } },
    async goto(u) { await send('Page.navigate', { url: B.url + u }); await wait(150); await p.until(() => document.readyState !== 'loading'); }, // 書体の読み込みは待たない
    async mouse(type, x, y, o = {}) { await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !o.down ? 'none' : 'left', buttons: o.down || type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 }); },
    async center(s) { const r = await p.ev(q => { const e = document.querySelector(q); if (!e) return null; e.scrollIntoViewIfNeeded?.(); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, s); if (!r) throw new Error('ありません：' + s); return r; },
    async click(x, y) { if (typeof x === 'string') [x, y] = await p.center(x); await p.mouse('mouseMoved', x, y); await p.mouse('mousePressed', x, y); await p.mouse('mouseReleased', x, y); await wait(40); },
    async drag(a, b, n = 8) { if (typeof a === 'string') a = await p.center(a); await p.mouse('mouseMoved', ...a); await p.mouse('mousePressed', ...a); for (let i = 1; i <= n; i++) { await p.mouse('mouseMoved', a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, { down: true }); await wait(12); } await p.mouse('mouseReleased', ...b); await wait(60); },
    async key(chord) { const q = chord.split('+'), k = q.pop() || '+', m = (q.includes('Alt') ? 1 : 0) | (q.includes('Ctrl') ? 2 : 0) | (q.includes('Shift') ? 8 : 0), [code, vk] = KEYS[k] || (/\d/.test(k) ? ['Digit' + k, k.charCodeAt(0)] : ['Key' + k.toUpperCase(), k.toUpperCase().charCodeAt(0)]), text = k.length === 1 && !(m & 3) ? k : k === 'Enter' ? '\r' : undefined; await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers: m, text }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers: m }); await wait(40); },
    type: text => send('Input.insertText', { text }),
    async shot(n) { const { data } = await send('Page.captureScreenshot', { format: 'png' }), f = path.join(OUT, n + '.png'); fs.writeFileSync(f, Buffer.from(data, 'base64')); return f; },
    front: () => send('Page.bringToFront'),
    async close() { B.subs.delete(sub); await B.send('Target.closeTarget', { targetId }); },
  };
  if (where) await p.goto(where); return p;
}
