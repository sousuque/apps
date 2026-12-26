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
