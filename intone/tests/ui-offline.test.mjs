// 画面のテスト（通信なし・新しい版）。Chrome が要る
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { B, open, close, on } from './page.mjs';

before(() => open()); after(close);
const caches_ = p => p.ev(async () => (await caches.keys()).filter(k => k !== 'intone-font').sort()); // 書体の置き場は版が変わっても残す
const saved = p => p.until('ファイルを残し終える', async () => { const r = await navigator.serviceWorker.getRegistration(); return !!r?.active && !!navigator.serviceWorker.controller; });

test('1 度開けば、通信がなくても開いて測れ、記録も残る。ほかのアプリの保存には触れない', async () => {
  const p = await B.open({ query: '?sw' }); await p.ev(async () => { await (await caches.open('other-v1')).put('x', new Response('1')); await (await caches.open('intone-old')).put('x', new Response('1')); localStorage.setItem('other.key', '1'); const r = await navigator.serviceWorker.getRegistration(); await r?.unregister(); });
  await p.reload(); await saved(p); const k = await caches_(p); assert.equal(k.length, 2); assert.match(k[0], /^intone-[0-9a-f]{8}$/); assert.equal(k[1], 'other-v1');
  B.net.down = true;
  try {
    await p.reload(); assert.equal(await p.ev(() => fetch('README.md').then(() => '届く', () => '切れている')), '切れている');
    await p.click('#btnGo'); await on(p, 'G4'); await p.key('3'); await p.click('#ltGo'); await p.until('結果', () => document.querySelector('#ltScore b')); await p.reload(); await p.until('記録が残る', () => !document.querySelector('#hRecent').hidden);
    await p.key(' '); await p.click('#hAll'); await p.click('#btnMetro'); await p.until('メトロノームも動く', () => document.querySelector('#lights .on'));
  } finally { B.net.down = false; }
  assert.equal(await p.ev(() => localStorage.getItem('other.key')), '1'); await p.close();
});

test('新しい版は、測っている途中では替わらず、次に開いたときに替わる', async () => {
  const p = await B.open({ query: '?sw' }); await saved(p); await p.click('#btnGo'); await on(p, 'G4');
  B.net.edit = (f, d) => f === 'sw.js' ? Buffer.from(d.toString().replace(/const V = '\w+'/, "const V = 'abcdef01'")) : f === 'index.html' ? Buffer.from(d.toString().replace('<title>Intone</title>', '<title>Intone 2</title>')) : d;
  try {
    await p.ev(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }); await p.until('裏で用意できる', async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
    assert.equal(await p.ev(() => document.title), 'Intone'); await on(p, 'G4');
    await p.reload(); await p.until('新しい版で開き直す', () => document.title === 'Intone 2'); await p.until('お知らせ', () => /新しい版にしました/.test(document.querySelector('#toasts').textContent)); assert.deepEqual(await caches_(p), ['intone-abcdef01']);
    await p.reload(); assert.equal(await p.ev(() => document.querySelector('#toasts').textContent), ''); await p.click('#btnGo'); await on(p, 'G4');
  } finally { B.net.edit = null; }
  await p.close();
});

test('ほかのタブが開いている間は、新しい版に替えない', async () => {
  const p = await B.open({ query: '?sw' }); await saved(p);
  B.net.edit = (f, d) => f === 'sw.js' ? Buffer.from(d.toString().replace(/const V = '\w+'/, "const V = 'abcdef02'")) : d;
  try {
    await p.ev(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }); await p.until('裏で用意できる', async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
    await p.ev(() => { window.w2 = window.open(location.href); }); await p.until('もう 1 つ開く', () => w2?.document?.querySelector('#hA4')?.textContent); await new Promise(r => setTimeout(r, 3000));
    const waiting = () => p.ev(async () => !!(await navigator.serviceWorker.getRegistration()).waiting); assert.equal(await waiting(), true, '用意したまま待っている');
    await p.ev(() => w2.close()); await new Promise(r => setTimeout(r, 500)); await p.reload(); await p.until('ほかのタブを閉じて開き直すと替わる', async () => (await caches.keys()).filter(k => k !== 'intone-font').join() === 'intone-abcdef02');
  } finally { B.net.edit = null; }
  await p.close();
});
