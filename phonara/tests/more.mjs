/* オフライン・スマホ・タブの取り合い・見た目のテスト。node phonara/tests/more.mjs [組の名前…] */
import assert from 'node:assert/strict';
import { run, open, wait } from './lib.mjs';
import { b64, speech, drop, analyzed, spot, tierSpot } from './media.mjs';
const eq = assert.deepEqual, ok = assert.ok;
/* 横にはみ出すもの・画面の外に出たボタンがないか */
const fits = p => p.ev(() => { const bad = []; for (const e of [document.documentElement, ...document.querySelectorAll('#lab,#palin,#palwr,#panel,.trans')]) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) bad.push('横にはみ出す ' + e.id); for (const e of document.querySelectorAll('.abar button,.tabs3 button,#tools button,#lbl button,#lbl input')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > innerWidth + 1)) bad.push(e.id || e.textContent); } return bad; });
/* 通信（音や文字）を外へ送っていないか */
const T = {
  async offline(B) {
    const p = await open(B); await p.ev(() => navigator.serviceWorker.ready.then(() => 1)); await wait(300); await p.reload(); ok(await p.ev(() => !!navigator.serviceWorker.controller), 'サービスワーカーが働く');
    await p.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }); const srvOff = await p.ev(() => fetch('x').then(() => 1, () => 0)).catch(() => 0); eq(srvOff, 0, 'ページからの通信は CSP で止まる');
    await p.reload(); await p.ev(() => document.querySelector('#pbox [data-s="ʃ"]').click()); eq(await p.val('#text'), 'ʃ'); ok(await p.ev(() => document.fonts.load('20px "Phonara IPA"', 'ʃ').then(f => f.length === 1))); await drop(p, 'オフ.wav', b64(speech())); await analyzed(p); await p.click(...await spot(p, .4, .4)); ok((await p.text('.read')).includes('F0 120'));
    eq(await p.ev(async () => (await caches.keys()).filter(k => !k.startsWith('phonara-'))), []); eq(p.errors, []);
  },
  /* 指での操作。表が最初の画面に入り、欄に入れてコピーできる */
  async phone(B) {
    const p = await open(B, { width: 390, height: 800, mobile: true }); eq(await fits(p), []); const y = (await p.ev(() => document.querySelector('.ct .key').getBoundingClientRect().top)); ok(y < 560, `最初の記号の位置 ${y}`); await p.tap('.ct .key[data-s="b"]'); eq(await p.val('#text'), 'b'); ok(await p.ev(() => [...document.querySelectorAll('.ct .key')].every(k => k.offsetWidth >= 40 && k.offsetHeight >= 40)), '押しやすい大きさ');
    ok(await p.ev(() => document.activeElement !== document.querySelector('#text')), '端末のキーボードが開かない'); await p.shot('phone-in'); await p.ev(() => [...document.querySelectorAll('.pal .chip')].find(b => b.textContent === '母音').click()); await wait(80); eq(await fits(p), []); await p.shot('phone-v');
    ok(await p.ev(() => { const k = [...document.querySelectorAll('.vc .key')].map(b => b.getBoundingClientRect()); return k.every((a, i) => a.left >= 0 && a.right <= innerWidth && k.every((b, j) => i === j || a.right - 3 <= b.left || b.right - 3 <= a.left || a.bottom - 3 <= b.top || b.bottom - 3 <= a.top)); }), '母音のボタンが重ならない');
    await drop(p, 'スマホ.wav', b64(speech())); await analyzed(p); eq(await fits(p), []); await p.tap(await spot(p, .4, .4)); ok((await p.text('.read')).includes('F0 120'), await p.text('.read')); await p.slide(await spot(p, .9, .5), await spot(p, 1.1, .5)); ok((await p.text('.read')).startsWith('範囲 0.9'), await p.text('.read')); await p.shot('phone-look');
    await p.tab('write'); await wait(300); eq(await fits(p), []); await p.push('#lbl .btn.pri'); await p.tap('#palwr .vc .key[data-s="i"]'); const t = await p.ev(async () => (await import('/phonara/js/state.js')).D.recs[0].tiers[0]); eq(t.l.length, 3); eq(t.l[1], 'i'); await p.shot('phone-write');
    ok(await p.ev(() => { const a = document.querySelector('.cv2').getBoundingClientRect(), b = document.querySelector('#palwr').getBoundingClientRect(); return a.top > 0 && a.height > 130 && b.height > 150 && b.bottom <= innerHeight; }), '図と表が、同じ画面に見えている'); const from = await tierSpot(p, t.b[0], 0); await p.slide(from, [from[0] - 40, from[1]]); const u = await p.ev(async () => (await import('/phonara/js/state.js')).D.recs[0].tiers[0]); ok(u.b[0] < t.b[0] - .05, '指で境目を動かす'); eq(p.errors, []);
  },
  /* 2 つ目のタブで開いたら止め、移せば中身が引き継がれる */
  async tabs(B) {
    const p = await open(B); await p.click('#text'); await p.type('ひとつめ'); await p.saved(); const q = await open(B); ok(await q.ev(() => !document.querySelector('#gone').hidden)); await p.type('の続き'); await q.push('#take'); await wait(600); await q.ready(); ok(await q.ev(() => document.querySelector('#gone').hidden)); eq(await q.val('#text'), 'ひとつめの続き', '保存の途中だった分も移る'); ok(await p.ev(() => !document.querySelector('#gone').hidden)); eq([...p.errors, ...q.errors], []);
  },
  /* 明るい配色・タブレット・キーボード・メニュー */
  async look(B) {
    const p = await open(B, { width: 1280, height: 800 }); eq(await p.ev(() => getComputedStyle(document.body).backgroundColor), 'rgb(20, 22, 25)'); await drop(p, '明るい.wav', b64(speech())); await analyzed(p); await p.push('#theme'); await wait(300); eq(await p.ev(() => getComputedStyle(document.body).backgroundColor), 'rgb(236, 237, 239)'); await p.shot('light');
    await p.key('Alt+1'); eq(await p.ev(() => document.querySelector('#app').dataset.tab), 'input'); await p.key('Alt+3'); await p.key('?'); ok(await p.ev(() => document.querySelector('dialog').textContent.includes('境目を入れる'))); await p.key('Escape'); await p.menu('mhelp', 'Phonara について'); ok(await p.ev(() => document.querySelector('dialog').textContent.includes('SIL Open Font License'))); await p.key('Escape'); await p.reload(); eq(await p.ev(() => document.documentElement.dataset.theme), 'light');
    const t = await open(B, { width: 800, height: 1180, mobile: true }); await t.ev(() => document.querySelector('#take')?.click()); await wait(700); await t.ready(); for (const k of ['input', 'look', 'write']) { await t.tab(k); await wait(150); eq(await fits(t), []); await t.shot('tablet-' + k); } eq([...p.errors, ...t.errors], []);
  },
  /* 一覧ページに載っていて、押すと開く先がある */
  async list(B) {
    const p = await open(B, {}, { path: '/phonara/' }); await p.send('Page.navigate', { url: B.url + '/' }); await wait(500); eq(await p.ev(() => { const a = document.querySelector('a[href="/phonara/"]'); return [a.querySelector('span').textContent, a.querySelector('small').textContent, a.closest('.pn').id]; }), ['Phonara — 音声の分析と発音記号', 'phonara', 'a-tools']); await p.ev(() => document.querySelector('[aria-controls=a-tools]').click()); await wait(700); await p.shot('list'); eq(await p.ev(() => fetch('/phonara/').then(r => r.status)), 200);
  },
};
await run(T);
