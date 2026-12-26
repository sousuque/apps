// 画面のテスト（測る）。Chrome が要る
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { B, open, close, on, said } from './page.mjs';

before(() => open()); after(close);

test('測定を始めると、記譜音・実音・ずれ・周波数が正しく出る', async () => {
  const p = await B.open();
  assert.match(await p.text('#hIns'), /テナーサックス/); assert.equal(await p.text('#hA4'), 'A＝442Hz');
  await p.click('#btnGo'); await on(p, 'G4');
  await p.until('ずれが +7', () => document.querySelector('#cent strong').textContent === '+7');
  assert.equal(await p.text('#cName'), '実音F3'); assert.match(await p.text('#cent span'), /高い/); assert.match(await p.text('#hz'), /^17[56]\.\d Hz（目標 175\.4 Hz）$/);
  assert.deepEqual(await p.ev(() => __asked.at(-1)), { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } });
  assert.equal(await p.text('#iFix'), 'すべて切れています'); assert.match(await p.text('#micName'), /Fake/);
  await p.until('入力の大きさ', () => /−\d\d dB/.test(document.querySelector('#iLv').textContent));
  await said(p, '音を待っています');
  await p.until('読み上げの文', () => document.querySelector('#live').textContent === 'G4、7セント高い');
  assert.deepEqual(p.errors, []); await p.close();
});

test('楽器と基準の高さを、測りながら替えられる。次に開いたときも覚えている', async () => {
  const p = await B.open(); await p.click('#btnGo'); await on(p, 'G4');
  await p.ev(() => { const s = document.querySelector('#selIns'); s.value = 'asax'; s.onchange({ target: s }); }); await on(p, 'D4');
  await p.ev(() => { const s = document.querySelector('#inA4'); s.value = '４４０'; s.onchange({ target: s }); });
  await p.until('ずれが +15', () => document.querySelector('#cent strong').textContent === '+15');
  await p.ev(() => { const s = document.querySelector('#selIns'); s.value = 'flute'; s.onchange({ target: s }); });
  await said(p, '検出中'); // F3 はフルートの音域より低い
  await p.ev(() => { const s = document.querySelector('#selIns'); s.value = 'tuba'; s.onchange({ target: s }); }); await on(p, 'F3');
  assert.equal(await p.ev(() => document.querySelector('#cName').hidden), true); assert.equal(await p.text('#wCap'), '実音');
  for (const [v, w] of [['999', '450'], ['1', '430'], ['あ', '430']]) assert.equal(await p.ev(v => { const s = document.querySelector('#inA4'); s.value = v; s.onchange({ target: s }); return s.value; }, v), w);
  await p.reload(); assert.match(await p.text('#hIns'), /テューバ/); assert.equal(await p.text('#hA4'), 'A＝430Hz'); assert.match(await p.text('#hMic'), /Fake/);
  assert.deepEqual(p.errors, []); await p.close();
});

test('止める・始め直す・起動画面に戻ると、マイクを放す', async () => {
  const p = await B.open(), live = () => p.ev(() => __streams.filter(s => s.getTracks().some(t => t.readyState === 'live')).length);
  await p.click('#btnGo'); await on(p, 'G4'); assert.equal(await live(), 1);
  await p.click('#btnRun'); assert.equal(await live(), 0); await said(p, '測定を止めています'); assert.equal(await p.text('#micName'), 'マイクにつながっていません'); assert.equal(await p.text('#btnRun'), '測定を始める');
  await p.click('#btnRun'); await on(p, 'G4'); assert.equal(await live(), 1);
  await p.click('#btnRun'); await p.click('#btnRun'); await p.click('#btnRun'); // つなぐ途中で止める
  await p.until('頼んだ分がすべてつながり、すべて放された', () => __asked.length === __streams.length && __streams.every(s => s.getTracks().every(t => t.readyState === 'ended')));
  await p.click('#btnRun'); await on(p, 'G4'); await p.click('#btnHome'); assert.equal(await live(), 0); assert.equal(await p.ev(() => document.querySelector('#home').hidden), false);
  assert.deepEqual(p.errors, []); await p.close();
});

test('大きく表示しても、マイクの名前と大きさは残る', async () => {
  const p = await B.open(); await p.click('#btnGo'); await on(p, 'G4');
  const see = s => p.ev(s => document.querySelector(s).getClientRects().length > 0, s);
  await p.key('f'); assert.deepEqual([await see('.abar'), await see('#panel'), await see('#micName'), await see('#meter')], [false, false, true, true]);
  await p.key('Escape'); await p.until('元に戻る', () => !document.querySelector('#ed').classList.contains('bare')); assert.equal(await see('.abar'), true);
  await p.key('?'); assert.equal(await p.ev(() => document.querySelector('#dlgKeys').open), true); await p.close();
});
