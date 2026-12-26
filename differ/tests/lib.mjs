/* 画面のテストの土台。Chrome の動かし方は moviedit/tests/lib.mjs のものを使う */
import { execFileSync } from 'node:child_process';
import * as chrome from '../../moviedit/tests/lib.mjs';
export const { wait } = chrome;

export async function open(B, size = {}, hash = '') {
  const p = await B.open(null, size);
  /* CSP で eval が使えないので、ページの中の処理は直接渡す */
  p.ev = async (fn, ...args) => {
    const r = await p.send('Runtime.evaluate', { expression: `(${fn})(${args.map(a => JSON.stringify(a) ?? 'undefined').join(',')})`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  ← ' + String(fn).slice(0, 160));
    return r.result.value;
  };
  p.ready = async () => { for (let i = 0; i < 800; i++) { try { if (await p.ev(() => document.documentElement.dataset.ready === '1')) return; } catch { } await wait(25); } throw new Error('開けません ' + p.errors.join('\n')); };
  p.load = async () => { await p.send('Page.navigate', { url: B.url + '/differ/' + hash }); await p.ready(); };
  p.reload = async () => { await p.send('Page.reload'); await wait(80); await p.ready(); };
  p.text = s => p.ev(s => document.querySelector(s).textContent, s);
  p.texts = s => p.ev(s => [...document.querySelectorAll(s)].map(e => e.textContent), s);
  p.push = async s => { await p.ev(s => { const b = document.querySelector(s); if (!b || b.disabled) throw new Error('押せない：' + s); b.click(); }, s); await wait(20); };
  p.menu = async (id, label) => { await p.push(id === 'export' ? '#export' : `[data-menu=${id}]`); await p.ev(l => { const b = [...document.querySelectorAll('.menu .mi')].find(x => x.firstChild.textContent === l); if (!b || b.disabled) throw new Error('押せない：' + l); b.click(); }, label); await wait(40); };
  /* 貼り付けたのと同じように入れる */
  p.put = (side, text) => p.ev((id, t) => { const e = document.getElementById(id); e.value = t; e.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste', bubbles: true })); }, 't' + side, text);
  p.see = async v => { await p.push(`[data-view=${v}]`); await p.until(() => /違い|同じ/.test(document.querySelector('#now').textContent)); };
  p.both = async (a, b, v = 'side') => { await p.put('a', a); await p.put('b', b); await p.see(v); };
  p.saved = () => p.until(() => document.querySelector('#state').textContent === '保存済み');
  p.done = () => p.ev(async () => { document.querySelector('[data-view=done]').click(); await new Promise(r => setTimeout(r, 30)); return document.querySelector('#done').textContent; });
  /* 書き出したファイル */
  p.made = () => p.ev(async () => { const f = window.__made.at(-1); return f && [f.name, await f.text()]; });
  await p.load();
  return p;
}
/* Chrome を動かし、最後に自分が動かした分だけを確実に止める */
export async function run(fn) {
  const B = await chrome.start(), pid = (await B.send('SystemInfo.getProcessInfo')).processInfo.find(x => x.type === 'browser').id;
  try { await fn(B); } finally {
    await Promise.race([B.stop(), wait(1500)]);
    try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }) : process.kill(pid, 'SIGKILL'); } catch { }
  }
}
