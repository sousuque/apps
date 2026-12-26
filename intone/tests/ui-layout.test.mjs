// 画面のテスト（画面の大きさ）。Chrome が要る
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { B, open, close, on, said } from './page.mjs';

before(() => open()); after(close);

for (const [what, w, h, m] of [['パソコン', 1280, 800], ['タブレット', 900, 1100, true], ['スマホ', 390, 780, true], ['小さなスマホ', 320, 568, true], ['スマホの横向き', 844, 390, true]]) test(`文字がはみ出したり重なったりしない（${what}）`, async () => {
  const p = await B.open({ width: w, height: h, mobile: !!m, store: { inst: 'tsax', metro: { bpm: 200, meter: '5/4' } } }); await p.click('#btnGo'); await on(p, 'G4');
  for (const [full, tgt] of [[false, 'equal'], [false, 'M3'], [true, 'M3']]) {
    await p.click(`#chTgt [data-v=${tgt}]`); if (full) await p.key('f'); await on(p, 'G4');
    const bad = await p.ev(() => {
      const W = document.querySelector('#work').getBoundingClientRect(), R = ['#wName', '#cName', '#gauge', '#cent', '#hz', '.cap', '#capT'].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return [s, b.left, b.top, b.right, b.bottom]; }).filter(r => r[3] > r[1]), out = [];
      if (document.documentElement.scrollWidth > innerWidth) out.push('横にはみ出す ' + document.documentElement.scrollWidth);
      for (const s of ['#btnRun', '#meter', '#micName', '#btnFull2', '#toTone', '#toMetro', '#lights']) { const b = document.querySelector(s).getBoundingClientRect(); if (b.width && b.right > innerWidth) out.push(s + ' が画面の右に切れる'); }
      if (document.querySelector('#micName').getBoundingClientRect().width < 110) out.push('マイクの名前が短すぎる');
      for (const [s, l, t, r, b] of R) if (l < W.left - 1 || t < W.top - 1 || r > W.right + 1 || b > W.bottom + 1) out.push(`${s} が外 ${[l, t, r, b].map(Math.round)} / ${[W.left, W.top, W.right, W.bottom].map(Math.round)}`);
      for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const [a, l, t, r, b] = R[i], [c, L, T, Q, D] = R[j]; if (a + c !== '.cap#capT' && Math.min(r, Q) - Math.max(l, L) > 2 && Math.min(b, D) - Math.max(t, T) > 4) out.push(`${a} と ${c} が重なる`); }
      return out;
    });
    if (process.env.SHOT) await p.shot(`${what}${tgt === 'M3' ? '-目標' : ''}${full ? '-大' : ''}`);
    assert.deepEqual(bad, [], `${full ? '大きく表示' : 'ふつう'} ${tgt}`);
  }
  await p.close();
});

test('くせ診断とロングトーンも、どの大きさでもはみ出したり重なったりしない', async () => {
  const p = await B.open({ width: 1280, height: 800 }); await p.click('#btnGo'); await on(p, 'G4');
  const look = (ids, what) => p.ev((ids, what) => {
    const W = document.querySelector('#work').getBoundingClientRect(), R = ids.map(s => [s, document.querySelector(s).getBoundingClientRect()]).filter(r => r[1].width), out = [];
    if (document.documentElement.scrollWidth > innerWidth) out.push('横にはみ出す');
    for (const [s, b] of R) if (b.left < W.left - 1 || b.right > W.right + 1 || b.top < W.top - 1 || b.bottom > W.bottom + 1) out.push(`${s} が外 ${Math.round(b.top)}〜${Math.round(b.bottom)} / ${Math.round(W.top)}〜${Math.round(W.bottom)}`);
    for (let i = 1; i < R.length; i++) if (R[i - 1][1].bottom - R[i][1].top > 4 && R[i - 1][1].right > R[i][1].left + 2) out.push(`${R[i - 1][0]} と ${R[i][0]} が重なる`);
    return out.map(o => `${what} ${innerWidth}×${innerHeight} ${o}`);
  }, ids, what), sizes = [[1280, 800], [900, 1100, true], [390, 780, true], [320, 568, true], [844, 390, true]], bad = [];
  await p.click('[data-tab=long]'); await p.click('#ltGo'); await p.until('結果', () => document.querySelector('#ltScore b')); await p.click('#ltGo');
  await p.until('結果が出たまま止まる', () => document.querySelector('#ltGo').textContent === '始める' && document.querySelector('#ltScore b')); // 結果が出ているときが、いちばん混み合う
  await p.click('[data-tab=diag]'); await p.click('#dgGo'); await p.until('別の音と出る', () => /いまの音：G4/.test(document.querySelector('#dgHint').textContent));
  for (const [w, h, m] of sizes) {
    await p.size(w, h, !!m); await p.ev(() => new Promise(r => setTimeout(r, 150)));
    bad.push(...await look(['#dgRun .cap', '#dgRun .nameb', '#dgRun .exbar', '#dgHint', '#dgRun .row'], 'くせ診断')); if (process.env.SHOT) await p.shot(`診断-${w}`);
    if (await p.ev(() => document.querySelector('#dgW').getBoundingClientRect().height + document.querySelector('#dgC').getBoundingClientRect().height > document.querySelector('#dgRun .nameb').getBoundingClientRect().height + 6)) bad.push(`くせ診断 ${w}×${h} 音名が入りきらない`);
    await p.click('[data-tab=long]'); assert.ok(await p.ev(() => !!document.querySelector('#ltScore b'))); await p.ev(() => new Promise(r => setTimeout(r, 150)));
    bad.push(...await look(['#lt .cap', '.lth', '.ltc', '#ltNums', '#lt .row'], 'ロングトーン')); if (process.env.SHOT) await p.shot(`長音-${w}`);
    const g = await p.ev(() => document.querySelector('.ltc').getBoundingClientRect().height); if (g < 60) bad.push(`ロングトーン ${w}×${h} 線の高さが ${Math.round(g)}`);
    await p.click('[data-tab=diag]');
  }
  assert.deepEqual(bad, []); assert.deepEqual(p.errors, []); await p.close();
});

test('起動画面と、値の出ていないときの画面', async () => {
  const p = await B.open({ width: 390, height: 780, mobile: true });
  assert.equal(await p.ev(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (process.env.SHOT) await p.shot('起動');
  await p.dark(true); await p.size(1280, 800); if (process.env.SHOT) await p.shot('起動-暗い');
  await p.click('#btnGo'); await on(p, 'G4'); await said(p, '音を待っています');
  assert.equal(await p.ev(() => getComputedStyle(document.querySelector('#wName')).visibility), 'hidden');
  if (process.env.SHOT) await p.shot('待ち-暗い');
  assert.deepEqual(p.errors, []); await p.close();
});
