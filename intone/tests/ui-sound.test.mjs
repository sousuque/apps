// 画面のテスト（目標・基準音・メトロノーム）。Chrome が要る
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { B, open, close, on, said } from './page.mjs';
import { instrument, plan, detect, freqOf, cents } from '../engine.js';

before(() => open()); after(close);
/* いま出ている音の高さと大きさ */
async function heard(p) {
  const { x, rate } = await p.ev(() => { const x = new Float32Array(8192); __an.getFloatTimeDomainData(x); return { x: [...x], rate: __an.context.sampleRate }; });
  return { f: detect(Float32Array.from(x), plan(instrument('other'), rate)).f, rms: Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length) };
}
const change = (p, s, v) => p.ev((s, v) => { const e = document.querySelector(s); e.value = v; e.onchange({ target: e }); }, s, v);
const pause = ms => new Promise(r => setTimeout(r, ms));

test('目標を替えると、ずれ・目標の周波数・根音が替わる。開き直すと平均律に戻る', async () => {
  const p = await B.open(); await p.click('#btnGo'); await on(p, 'G4'); // 実音 F3 を 7 セント高く吹いている
  assert.equal(await p.ev(() => document.querySelector('#capT').hidden), true);
  for (const [id, cent, text, hz] of [['M3', '+21', '長3度の目標：−14 セント／根音 E♭（実音 C♯）', '174.0'], ['m3', '−9', '短3度の目標：+16 セント／根音 E（実音 D）', '177.0'], ['P5', '+5', '完全5度の目標：+2 セント／根音 C（実音 B♭）', '175.6'], ['root', '+7', '根音の目標：±0 セント', '175.4']]) {
    await p.click(`#chTgt [data-v=${id}]`);
    await p.until(`${id} のずれが ${cent}`, c => document.querySelector('#tn').dataset.s === 'on' && document.querySelector('#cent strong').textContent === c, cent);
    assert.equal(await p.text('#capT'), text); assert.match(await p.text('#hz'), new RegExp(`目標 ${hz.replace('.', '\\.')} Hz`)); assert.equal(await p.text('#wName'), 'G4');
  }
  await p.reload(); assert.equal(await p.text('#chTgt [aria-pressed=true]'), '平均律');
  assert.deepEqual(p.errors, []); await p.close();
});

test('基準音が正しい高さで鳴り、その間は測らない', async () => {
  const p = await B.open(); await p.click('#btnGo'); await on(p, 'G4');
  assert.equal(await p.text('#toTone span'), 'C5'); assert.equal(await p.text('#tReal'), '実音 B♭3・234.1 Hz');
  await p.key('b'); await said(p, '基準音を鳴らしている間は測りません'); await pause(400);
  let h = await heard(p); assert.ok(Math.abs(cents(h.f, freqOf(58, 442))) < 1 && h.rms > .02, `${h.f}Hz 大きさ ${h.rms}`);
  await p.click('#tUp'); await p.click('#tOctU'); await change(p, '#inA4', '440'); await pause(400);
  h = await heard(p); assert.ok(Math.abs(cents(h.f, freqOf(71, 440))) < 1, `${h.f}Hz`); assert.equal(await p.text('#tNote'), 'C♯6');
  await p.click('#tAlong'); await on(p, 'G4'); await p.click('#tAlong'); await said(p, '基準音を鳴らしている間は測りません');
  await p.key('b'); await on(p, 'G4'); await pause(400); assert.equal((await heard(p)).rms, 0);
  await change(p, '#selIns', 'asax'); assert.equal(await p.text('#tNote'), 'G5'); await change(p, '#selIns', 'tsax'); assert.equal(await p.text('#tNote'), 'C♯6');
  await p.ev(() => { for (let i = 0; i < 30; i++) document.querySelector('#tUp').click(); }); assert.equal(await p.text('#tNote'), 'F♯6'); assert.equal(await p.ev(() => document.querySelector('#tUp').disabled), true);
  assert.deepEqual(p.errors, []); await p.close();
});

test('メトロノームの印が、拍の順に正しい間隔で動く。測りながらでも、測定を止めても続く', async () => {
  const p = await B.open({ store: { metro: { bpm: 150 } } }); await p.click('#btnGo'); await on(p, 'G4');
  const watch = () => p.ev(() => { window.__hit = []; window.__mo?.disconnect(); window.__mo = new MutationObserver(() => { const i = [...document.querySelectorAll('#lights i')].findIndex(e => e.classList.contains('on')); if (i >= 0 && __hit.at(-1)?.[0] !== i) __hit.push([i, performance.now()]); }); __mo.observe(document.querySelector('#lights'), { subtree: true, childList: true, attributes: true }); });
  const hits = n => p.until(n + ' 拍', n => __hit.length >= n, n).then(() => p.ev(() => __hit));
  await watch(); await p.key(' ');
  let L = await hits(9); assert.deepEqual(L.slice(0, 9).map(h => h[0]), [0, 1, 2, 3, 0, 1, 2, 3, 0]);
  const gap = (L[8][1] - L[0][1]) / 8; assert.ok(Math.abs(gap - 400) < 15, `間隔 ${gap.toFixed(0)} ミリ秒`);
  await on(p, 'G4'); // 測定は続いている
  await change(p, '#selMeter', '6/8'); assert.equal(await p.text('#toMetro span'), '♩.＝150'); assert.deepEqual(await p.ev(() => [...document.querySelectorAll('#chSub .chip')].map(b => b.textContent)), ['なし', '8分', '16分']);
  await pause(500); await watch(); L = await hits(4); assert.ok(L.every(h => h[0] < 2));
  await p.click('#btnRun'); await said(p, '測定を止めています'); await watch(); await hits(4); assert.equal(await p.ev(() => __an.context.state), 'running');
  const sound = async () => { let m = 0; for (let i = 0; i < 6; i++) { m = Math.max(m, (await heard(p)).rms); await pause(90); } return m; };
  assert.ok(await sound() > .002, '音が出ている'); await p.click('#chHow [data-v="1"]'); await pause(300); assert.equal(await sound(), 0); await watch(); await hits(3); // 光だけ
  await p.click('#toMetro'); await p.until('入力欄に入る', () => { const e = document.querySelector('#inBpm'); e.focus(); return document.activeElement === e; }); await p.key(' '); assert.equal(await p.ev(() => document.querySelector('#btnMetro').getAttribute('aria-pressed')), 'true');
  for (const [v, w] of [['999', '250'], ['5', '30'], ['', '30'], ['１２０', '120']]) { await change(p, '#inBpm', v); assert.equal(await p.ev(() => document.querySelector('#inBpm').value), w); }
  await p.ev(() => document.activeElement.blur()); await p.key(' '); assert.equal(await p.ev(() => document.querySelector('#lights .on')), null);
  await p.until('使わなくなったら、音の機能を閉じる', () => __an.context.state === 'closed');
  await p.reload(); assert.equal(await p.text('#toMetro span'), '♩.＝120'); assert.equal(await p.ev(() => document.querySelector('#chHow [aria-pressed=true]').textContent), '光だけ');
  assert.deepEqual(p.errors, []); await p.close();
});

test('分割は、拍子を替えても同じ音符のまま。音の出る先を選べる。帯の名前から設定が開く', async () => {
  const p = await B.open(); await p.click('#btnGo'); await on(p, 'G4');
  const sub = () => p.text('#chSub [aria-pressed=true]');
  await p.click('#chSub [data-v="2"]'); assert.equal(await sub(), '8分'); await change(p, '#selMeter', '9/8'); assert.equal(await sub(), '8分'); await change(p, '#selMeter', '3/4'); assert.equal(await sub(), '8分');
  await p.click('#chSub [data-v="3"]'); await change(p, '#selMeter', '6/8'); assert.equal(await sub(), 'なし');
  const L = await p.ev(() => [...document.querySelector('#selOut').options].map(o => o.text)); assert.equal(L[0], '端末で選んでいる機器');
  if (L.length > 1) { await p.click('#btnTone'); await pause(300); await p.ev(() => { const s = document.querySelector('#selOut'); s.selectedIndex = 1; s.onchange({ target: s }); }); await p.until('出る先が替わる', () => __an.context.sinkId === document.querySelector('#selOut').value); }
  await p.click('#toMetro'); await p.until('開く', () => document.querySelector('[data-acc=metro]').classList.contains('open')); await p.reload();
  assert.equal(await p.ev(() => document.querySelector('[data-acc=metro]').classList.contains('open')), true);
  assert.deepEqual(p.errors, []); await p.close();
});
