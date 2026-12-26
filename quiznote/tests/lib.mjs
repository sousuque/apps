/* 画面のテストの土台。Chrome の動かし方は moviedit/tests/lib.mjs のものを使う */
import { execFileSync } from 'node:child_process';
import * as chrome from '../../moviedit/tests/lib.mjs';
import * as C from '../js/core.js';
export const { wait } = chrome;
export { C };

/* CSP で eval が使えないので、ページの中の処理は直接渡す */
const wire = p => { p.ev = async (fn, ...args) => {
    const r = await p.send('Runtime.evaluate', { expression: `(${fn})(${args.map(a => JSON.stringify(a) ?? 'undefined').join(',')})`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  ← ' + String(fn).slice(0, 160));
    return r.result.value;
  };
  p.texts = s => p.ev(s => [...document.querySelectorAll(s)].map(e => e.textContent), s);
  return p; };
/* quizstudio を開く。list を渡すと、メインの一覧にそれを入れておく */
export async function studio(B, { hash = '', size = {}, list } = {}) {
  const p = wire(await B.open(null, size));
  p.load = async (h = '') => { await p.send('Page.navigate', { url: 'about:blank' }); await wait(30); await p.send('Page.navigate', { url: B.url + '/quizstudio/' + h }); for (let i = 0; i < 1200; i++) { try { if (await p.ev(() => document.readyState !== 'loading' && !!document.querySelector('#list-rows')?.children.length)) return; } catch { } await wait(25); } throw new Error('quizstudio を開けません ' + p.errors.join('\n')); };
  p.main = () => p.ev(() => JSON.parse(localStorage.getItem('quiz-manager-data-v1') ?? '[]'));
  p.inbox = () => p.ev(() => JSON.parse(localStorage.getItem('quizstudio.quiznote') ?? '{"items":[]}').items);
  p.push = (sel, text) => p.ev((sel, text) => { const b = [...document.querySelectorAll(sel)].find(e => !text || e.textContent.includes(text)); if (!b) throw new Error('ない：' + sel + ' ' + text); b.click(); }, sel, text);
  /* CSV を読み込む。null なら、最後に書き出したファイル。そのあと p.pick(開き方) で決める */
  p.csv = async files => { await p.ev(async files => { const d = new DataTransfer(); for (const f of files ? Object.entries(files).map(([n, t]) => new File([t], n)) : [window.__made.at(-1)]) d.items.add(f); const i = document.querySelector('#file-input'); i.files = d.files; i.dispatchEvent(new Event('change')); }, files); await p.until(() => document.querySelector('.qm-modal')); };
  p.pick = async mode => { if (mode) await p.push(`[name=import-mode][value=${mode}]`); await p.push('[data-action=modal-confirm]'); };
  await p.load(hash);
  if (list) { await p.ev(l => localStorage.setItem('quiz-manager-data-v1', JSON.stringify(l)), list); await p.load(hash); }
  return p;
}
export async function open(B, hash = '', size = {}, before) {
  const p = wire(await B.open(null, size));
  if (before) await before(p);
  p.load = async (h = '') => { await p.send('Page.navigate', { url: B.url + '/quiznote/' + h }); await p.ready(); };
  p.ready = async () => { for (let i = 0; i < 1200; i++) { try { if (await p.ev(() => document.documentElement.dataset.ready === '1')) return; } catch { } await wait(25); } throw new Error('開けません ' + p.errors.join('\n')); };
  p.saved = () => p.until(() => document.querySelector('#state').textContent === '保存済み');
  p.all = () => p.ev(() => new Promise((res, rej) => { const r = indexedDB.open('quiznote', 1); r.onsuccess = () => { const g = r.result.transaction('questions').objectStore('questions').getAll(); g.onsuccess = () => { r.result.close(); res(g.result); }; }; r.onerror = () => rej(r.error); }));
  /* 用意した問題を入れてから開き直す */
  p.seed = async list => {
    await p.saved();
    await p.ev(list => new Promise((res, rej) => { const r = indexedDB.open('quiznote', 1); r.onsuccess = () => { const t = r.result.transaction('questions', 'readwrite'); list.forEach(q => t.objectStore('questions').put(q)); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = () => rej(t.error); }; }), list);
    await p.send('Page.reload'); await wait(60); await p.ready();
  };
  p.tapSel = async sel => p.tap(sel);
  await p.load(hash);
  return p;
}
export const q = o => ({ ...C.fresh(''), ...o });
export const sample = () => {
  const t = Date.now(), s = [{ title: '国土地理院', url: 'https://www.gsi.go.jp/', checked: '2026-12-26' }];
  return [
    { memo: '将棋の「と金」、裏は何と書いてある？' }, { memo: '五輪マークの真ん中の色' }, { memo: 'サックスを作った人' },
    { stage: 'draft', memo: '富士山の別名', question: '日本で一番高い山は何でしょう？', answer: '富士山', genre: '地理', level: 1, point: 7 },
    { stage: 'draft', question: 'イタリア語で「だんだん強く」という意味の音楽用語は何でしょう？', answer: 'クレッシェンド', genre: '音楽', level: 2 },
    { stage: 'draft', question: 'イタリア語で「だんだん弱く」という意味の音楽用語は何でしょう？', answer: 'デクレッシェンド', genre: '音楽', level: 2 },
    { stage: 'checked', question: '『坊っちゃん』『吾輩は猫である』などの小説で知られる作家は誰でしょう？', answer: '夏目漱石', yomi: 'なつめそうせき', genre: '文学', level: 1, sources: s },
    { stage: 'done', question: '「吾輩は猫である」「坊っちゃん」などの作品で知られる小説家は誰でしょう？', answer: '夏目 漱石', yomi: 'なつめそうせき', altsChecked: true, genre: '文学', level: 1, sources: s, point: 18 },
    { stage: 'done', question: 'オーケストラでチューニングの基準の音を出す、2枚のリードを使う木管楽器は何でしょう？', answer: 'オーボエ', altsChecked: true, genre: '音楽', level: 3, sources: s, alts: ['オーボー'] },
  ].map((o, i) => q({ ...o, created: t - i * 6e4, updated: t - i * 6e4 }));
};

/* Chrome を動かし、最後に自分が動かした分だけを確実に止める */
export async function run(fn) {
  const B = await chrome.start(), pid = (await B.send('SystemInfo.getProcessInfo')).processInfo.find(x => x.type === 'browser').id;
  try { await fn(B); } finally {
    await Promise.race([B.stop(), wait(1500)]);
    try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }) : process.kill(pid, 'SIGKILL'); } catch { }
  }
}
export async function clear(B) {
  const { targetInfos } = await B.send('Target.getTargets'), pages = targetInfos.filter(t => t.type === 'page');
  const { targetId } = await B.send('Target.createTarget', { url: 'about:blank' });
  for (const t of pages) await B.send('Target.closeTarget', { targetId: t.targetId }).catch(() => { });
  const { sessionId } = await B.send('Target.attachToTarget', { targetId, flatten: true });
  await B.send('Storage.clearDataForOrigin', { origin: B.url, storageTypes: 'all' }, sessionId);
}
