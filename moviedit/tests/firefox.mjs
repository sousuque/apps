// Firefox を動かして、同じテストを使えるようにする（WebDriver BiDi）。BROWSER=firefox node moviedit/tests/run.mjs base のように使う。
// ドラッグ＆ドロップ（dnd）と、端末のまねは使えない
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { serve, PRE, OUT, TMP, wait } from './lib.mjs';
const FIREFOX = [process.env.FIREFOX, 'C:/Program Files/Mozilla Firefox/firefox.exe', '/Applications/Firefox.app/Contents/MacOS/firefox', '/usr/bin/firefox'].find(p => p && fs.existsSync(p));
const PREFS = { 'network.dns.localDomains': 'fonts.googleapis.com,fonts.gstatic.com', 'network.captive-portal-service.enabled': false, 'network.connectivity-service.enabled': false, // フォントの通信を止める（途中で字の形が変わらないように）
  'media.autoplay.default': 0, 'media.navigator.permission.disabled': true, 'media.navigator.streams.fake': true, 'media.volume_scale': '0.0', 'browser.shell.checkDefaultBrowser': false, 'browser.startup.page': 0, 'datareporting.policy.dataSubmissionEnabled': false, 'app.update.enabled': false, 'browser.aboutwelcome.enabled': false, 'dom.disable_beforeunload': true, 'remote.active-protocols': 1, 'browser.dom.window.dump.enabled': false, 'dom.min_background_timeout_value': 4, 'ui.primaryPointerCapabilities': 6, 'ui.allPointerCapabilities': 6, 'layers.acceleration.force-enabled': false };
const K = { ' ': ' ', Space: ' ', Left: '\uE012', Up: '\uE013', Right: '\uE014', Down: '\uE015', Enter: '\uE007', Escape: '\uE00C', Tab: '\uE004', Delete: '\uE017', Backspace: '\uE003', Home: '\uE011', End: '\uE010', Shift: '\uE008', Ctrl: '\uE009', Alt: '\uE00A', ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['F' + (i + 1), String.fromCharCode(0xE031 + i)])) };

export async function start() {
  if (!FIREFOX) throw new Error('Firefox が見つかりません');
  const srv = await serve(), dir = fs.mkdtempSync(path.join(TMP, 'firefox-'));
  fs.writeFileSync(path.join(dir, 'user.js'), Object.entries(PREFS).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
  const proc = spawn(FIREFOX, ['--headless', '--no-remote', '--profile', dir, '--remote-debugging-port=0', '--width=1440', '--height=900', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const url = await new Promise((res, rej) => { let s = ''; const f = d => { s += d; const m = s.match(/WebDriver BiDi listening on (ws:\/\/\S+)/); if (m) res(m[1]); }; proc.stderr.on('data', f); proc.stdout.on('data', f); proc.on('exit', c => rej(new Error('Firefox が終わりました ' + c + s.slice(0, 500)))); setTimeout(() => rej(new Error('Firefox が起動しません ' + s.slice(0, 500))), 60000); });
  const sock = new WebSocket(url + '/session'), jobs = new Map(), subs = new Set(); let id = 0;
  await new Promise((r, j) => { sock.onopen = r; sock.onerror = () => j(new Error('Firefox につながりません')); });
  sock.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id != null) { const p = jobs.get(m.id); jobs.delete(m.id); m.type === 'error' ? p[1](new Error(`${p[2]}: ${m.message}`)) : p[0](m.result); } else for (const f of subs) f(m); };
  const send = (method, params = {}) => new Promise((res, rej) => { jobs.set(++id, [res, rej, method]); sock.send(JSON.stringify({ id, method, params })); });
  await send('session.new', { capabilities: { alwaysMatch: { acceptInsecureCerts: true, unhandledPromptBehavior: { default: 'accept' } } } });
  await send('session.subscribe', { events: ['log.entryAdded'] });
  await send('script.addPreloadScript', { functionDeclaration: `() => { ${PRE} }` });
  const stop = async () => { try { await Promise.race([send('browser.close'), wait(4000)]); } catch { } try { proc.kill(); } catch { } srv.close(); for (let i = 0; i < 20; i++) { try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { await wait(300); } } };
  process.on('exit', () => { try { proc.kill(); } catch { } });
  return { url: srv.url, send, subs, stop, firefox: true, open: (p, o) => openPage({ url: srv.url, send, subs }, p, o) };
}
async function openPage(B, pathname, { width = 1440, height = 900 } = {}) {
  const { context } = await B.send('browsingContext.create', { type: 'tab' }), errors = [];
  await B.send('browsingContext.setViewport', { context, viewport: { width, height } });
  const sub = m => { if (m.method === 'log.entryAdded' && m.params.source.context === context && m.params.level === 'error') errors.push(m.params.text + ' ' + (m.params.stackTrace?.callFrames || []).slice(0, 3).map(f => `${f.functionName}:${f.lineNumber}:${f.columnNumber}`).join(' < ')); };
  B.subs.add(sub);
  const val = r => (r.type === 'undefined' || r.type === 'null' ? null : JSON.parse(r.value));
  const act = actions => B.send('input.performActions', { context, actions });
  const mouse = l => act([{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: l }]), held = m => [m & 1 && 'Alt', m & 2 && 'Ctrl', m & 8 && 'Shift'].filter(Boolean);
  const withMods = async (m, fn) => { const k = held(m || 0); if (k.length) await act([{ type: 'key', id: 'kb', actions: k.map(x => ({ type: 'keyDown', value: K[x] })) }]); try { await fn(); } finally { if (k.length) await act([{ type: 'key', id: 'kb', actions: k.map(x => ({ type: 'keyUp', value: K[x] })) }]); } };
  const go = (x, y) => ({ type: 'pointerMove', x: Math.round(x), y: Math.round(y) }), btn = o => (o?.button === 'right' ? 2 : 0);
  const p = {
    errors, url: B.url, firefox: true,
    async ev(fn, ...args) {
      const src = typeof fn === 'function' ? `(${fn})(${args.map(a => JSON.stringify(a) ?? 'undefined').join(',')})` : fn;
      const r = await B.send('script.evaluate', { expression: `(async () => JSON.stringify(await (window.__e || eval)(${JSON.stringify(src)})))()`, target: { context }, awaitPromise: true, userActivation: true });
      if (r.type === 'exception') throw new Error((r.exceptionDetails.text || '') + ' ' + (r.exceptionDetails.stackTrace?.callFrames || []).slice(0, 4).map(f => `${f.functionName}:${f.lineNumber}`).join(' < ') + '\n  ← ' + src.slice(0, 200));
      return val(r.result);
    },
    async until(fn, ...args) { for (const t0 = Date.now(); ;) { const v = await p.ev(fn, ...args); if (v) return v; if (Date.now() - t0 > 60000) throw new Error('待っても成り立ちません：' + String(fn).slice(0, 300) + ' ' + errors.slice(0, 4).join('\n')); await wait(80); } },
    async goto(u) { await B.send('browsingContext.navigate', { context, url: B.url + u, wait: 'complete' }); for (let i = 0; i < 300; i++) { try { if (await p.ev(() => !!window.__e || !location.pathname.includes('moviedit'))) return; } catch { } await wait(100); } throw new Error('開けません ' + u + ' ' + errors.join('\n')); },
    move: (x, y) => mouse([go(x, y)]),
    async click(x, y, o = {}) { if (typeof x === 'string') [x, y, o] = [...await p.center(x), y || {}]; await withMods(o.mods, () => mouse([go(x, y), { type: 'pointerDown', button: btn(o) }, { type: 'pointerUp', button: btn(o) }])); await wait(30); },
    async dbl(x, y, o = {}) { if (typeof x === 'string') [x, y] = await p.center(x); const d = [{ type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]; await mouse([go(x, y), ...d, ...d]); await wait(30); },
    async drag(a, b, o = {}) { if (typeof a === 'string') a = await p.center(a); if (typeof b === 'string') b = await p.center(b); const n = o.steps || 8; await withMods(o.mods, async () => { await mouse([go(...a), { type: 'pointerDown', button: 0 }]); for (let i = 1; i <= n; i++) await mouse([go(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)]); await wait(60); if (o.hold) await o.hold(p); await mouse([{ type: 'pointerUp', button: 0 }]); }); await wait(60); },
    async dnd() { throw new Error('Firefox では、ドラッグ＆ドロップを動かせません'); },
    async wheel(x, y, dy) { await act([{ type: 'wheel', id: 'wh', actions: [{ type: 'scroll', x: Math.round(x), y: Math.round(y), deltaX: 0, deltaY: dy }] }]); await wait(50); },
    async key(chord, how = 'press') { const parts = chord === '+' ? ['+'] : chord.split('+'), k = parts.pop() || '+', v = K[k] || (k.length === 1 && !parts.includes('Shift') ? k.toLowerCase() : k), all = [...parts.map(x => K[x]), v]; await act([{ type: 'key', id: 'kb', actions: [...(how !== 'up' ? all.map(value => ({ type: 'keyDown', value })) : []), ...(how !== 'down' ? all.reverse().map(value => ({ type: 'keyUp', value })) : [])] }]); await wait(30); },
    async type(text) { await act([{ type: 'key', id: 'kb', actions: [...String(text)].flatMap(value => [{ type: 'keyDown', value }, { type: 'keyUp', value }]) }]); },
    async fill(sel, v) { await p.click(sel); await p.key('Ctrl+A'); if (String(v)) await p.type(String(v)); else await p.key('Delete'); await p.key('Tab'); await wait(40); },
    async box(sel) { const r = await p.ev(s => { const e = document.querySelector(s); if (!e) return null; const b0 = e.getBoundingClientRect(), at = document.elementFromPoint(b0.x + b0.width / 2, b0.y + b0.height / 2); if (!at || !(e.contains(at) || at.contains(e) && at.getBoundingClientRect().height <= b0.height + 40)) e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }, sel); if (!r) throw new Error('ありません：' + sel); return r; },
    async center(sel) { const b = await p.box(sel); return [b.x + b.w / 2, b.y + b.h / 2]; },
    async shot(name) { const { data } = await B.send('browsingContext.captureScreenshot', { context }), f = path.join(OUT, 'ff-' + name + '.png'); fs.writeFileSync(f, Buffer.from(data, 'base64')); return f; },
    front: () => B.send('browsingContext.activate', { context }),
    async close() { B.subs.delete(sub); await B.send('browsingContext.close', { context }); },
  };
  if (pathname) await p.goto(pathname);
  return p;
}
