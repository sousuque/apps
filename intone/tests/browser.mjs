// 画面のテストの土台。追加のパッケージは使わず、ヘッドレスの Chrome に WAV を仮のマイクとして聞かせる
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
export const TMP = path.join(os.tmpdir(), 'intone-test'), wait = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(TMP, { recursive: true });
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));

export function wav(name, x, rate = 48000) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF'); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
  const f = path.join(TMP, name + '.wav'); fs.writeFileSync(f, b); return f;
}

// ページより先に動かすもの。書き出したファイルは、保存せずに __files に残す。
// マイクを頼んだ条件を残し、つながった流れに触れるようにする。鳴らした音は __an で横から取り出す
const PRE = `window.__asked = []; window.__streams = []; window.__files = [];
{ const mk = URL.createObjectURL, click = HTMLAnchorElement.prototype.click, m = new Map(); URL.createObjectURL = b => { const u = mk.call(URL, b); m.set(u, b); return u; };
  HTMLAnchorElement.prototype.click = function () { if (this.download) __files.push({ name: this.download, blob: m.get(this.href) }); else click.call(this); }; }
{ const m = navigator.mediaDevices, get = m?.getUserMedia.bind(m);
  if (m) m.getUserMedia = async c => { __asked.push(c.audio); if (window.__deny) throw new DOMException('x', window.__deny); const s = await get(c); __streams.push(s); return s; }; }
{ const con = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...a) { if (d instanceof AudioDestinationNode && !this.numberOfInputs) con.call(this, window.__an = new AnalyserNode(this.context, { fftSize: 8192 })); return con.call(this, d, ...a); }; }`;

export async function browser(file) {
  for (const d of fs.readdirSync(TMP)) if (d.startsWith('chrome-') && Date.now() - fs.statSync(path.join(TMP, d)).mtimeMs > 6e5) try { fs.rmSync(path.join(TMP, d), { recursive: true, force: true }); } catch { }
  const net = { down: false, edit: null }; // down で通信を切り、edit(ファイル, 中身) で配る中身を変える
  const srv = http.createServer((q, r) => {
    if (net.down) return q.socket.destroy();
    const p = new URL(q.url, 'http://x').pathname, f = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p);
    try { let d = fs.readFileSync(f); if (net.edit) d = net.edit(path.relative(ROOT, f), d); r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end(); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/`, dir = fs.mkdtempSync(path.join(TMP, 'chrome-'));
  const proc = spawn(CHROME, ['--headless=new', `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--mute-audio', '--disable-accelerated-2d-canvas',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${file}`, ...(process.env.WEBFONT ? [] : ['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9,MAP fonts.gstatic.com 127.0.0.1:9']), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  process.on('exit', () => proc.kill());
  const ws = await new Promise((res, rej) => { let s = ''; proc.stderr.on('data', d => { const m = (s += d).match(/ws:\/\/\S+/); if (m) res(m[0]); }); proc.on('exit', c => rej(new Error('Chrome が終わりました ' + c))); setTimeout(() => rej(new Error('Chrome が起動しません')), 30000).unref(); });
  const sock = new WebSocket(ws), calls = new Map(), subs = new Set(); let id = 0;
  await new Promise(r => sock.onopen = r);
  sock.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const [ok, ng] = calls.get(m.id); calls.delete(m.id); m.error ? ng(new Error(m.error.message)) : ok(m.result); } else for (const f of subs) f(m); };
  const send = (method, params = {}, sessionId) => new Promise((a, b) => { calls.set(++id, [a, b]); sock.send(JSON.stringify({ id, method, params, sessionId })); });
  const pages = new Set();
  async function open({ width = 1280, height = 800, mobile = false, store = {}, query = '' } = {}) {
    for (const q of pages) await q.close(); // 失敗したテストのページが残っていたら閉じる
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }), to = (m, p) => send(m, p, sessionId), errors = [];
    const sub = m => { if (m.sessionId !== sessionId) return; if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && /error|warning/.test(m.params.type)) errors.push(m.params.args.map(a => a.description || a.value).join(' ')); };
    subs.add(sub);
    await to('Page.enable'); await to('Runtime.enable'); await to('Emulation.setFocusEmulationEnabled', { enabled: true });
    const p = {
      errors, to,
      size: (w, h, m = false) => Promise.all([to('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: m }), to('Emulation.setTouchEmulationEnabled', { enabled: m, maxTouchPoints: 5 })]),
      async ev(fn, ...a) { const r = await to('Runtime.evaluate', { expression: `(${fn})(${a.map(v => JSON.stringify(v)).join(',')})`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
      async until(what, fn, ...a) { for (const t = Date.now(); ;) { if (await p.ev(fn, ...a)) return; if (Date.now() - t > 15000) throw new Error(`待っても成り立ちません：${what}\n  画面: ${await p.ev(() => document.querySelector('#tn').innerText.replace(/\s+/g, ' ') + ' / ' + document.querySelector('#note').textContent)}\n  ${errors.join('\n')}`); await wait(50); } },
      text: s => p.ev(s => document.querySelector(s).textContent, s),
      click: s => p.ev(s => document.querySelector(s).click(), s),
      async key(k) { for (const type of ['keyDown', 'keyUp']) await to('Input.dispatchKeyEvent', { type, key: k, ...(type === 'keyDown' && k.length === 1 && { text: k }), ...(k === 'Escape' && { code: 'Escape', windowsVirtualKeyCode: 27 }) }); await wait(50); },
      dark: on => to('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: on ? 'dark' : 'light' }] }),
      async shot(name) { const { data } = await to('Page.captureScreenshot', { format: 'png' }), f = path.join(TMP, name + '.png'); fs.writeFileSync(f, Buffer.from(data, 'base64')); return f; },
      async close() { pages.delete(p); subs.delete(sub); await send('Target.closeTarget', { targetId }).catch(() => { }); },
    };
    pages.add(p);
    await p.size(width, height, mobile);
    await to('Page.addScriptToEvaluateOnNewDocument', { source: PRE });
    const go = async () => { const ready = new Promise(r => { const f = m => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') { subs.delete(f); r(); } }; subs.add(f); }); await to('Page.navigate', { url: url + query }); await ready; };
    await to('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes: 'all' }); // 前のテストの記録と設定を消す（このテストの Chrome の中だけ）
    p.reload = go; await go();
    if (Object.keys(store).length) { await p.ev(s => { for (const k in s) localStorage.setItem('intone.' + k, JSON.stringify(s[k])); }, store); await go(); }
    return p;
  }
  // 負荷が高いと、終わらせた Chrome が OS からなかなか消えない。待たずに終わり、残ったフォルダは次のときに消す
  const close = async () => {
    try { await Promise.race([send('Browser.close'), wait(1500)]); } catch { }
    sock.close(); proc.kill(); proc.stderr.destroy(); proc.unref(); srv.close(); srv.closeAllConnections();
  };
  return { open, close, net };
}
