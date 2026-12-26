// 画面のテスト（マイク）。Chrome が要る
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { B, open, close, on, said } from './page.mjs';

before(() => open(7)); after(close); // 静かな状態を 2 秒測るので、静けさを長くする

test('マイクを選び直せる。前回のマイクがないときは知らせ、覚えた名前は消さない', async () => {
  const p = await B.open({ store: { mic: { id: 'ない番号', label: 'KORG CM-400' } } });
  assert.equal(await p.text('#hMic'), 'KORG CM-400');
  await p.click('#btnGo'); await on(p, 'G4');
  assert.match(await p.text('#note'), /前回のマイク「KORG CM-400」が見つかりません。「.*Fake.*」で測っています/);
  assert.equal(await p.ev(() => JSON.parse(localStorage['intone.mic']).label), 'KORG CM-400');
  const L = await p.ev(() => [...document.querySelector('#selMic').options].map(o => o.text)); assert.ok(L.length >= 2, L.join());
  const pickd = await p.ev(() => { const s = document.querySelector('#selMic'); s.selectedIndex = s.options.length - 1; const t = s.selectedOptions[0].text; s.onchange({ target: s }); return t; });
  await p.until('選んだ名前', t => document.querySelector('#micName').textContent === t, pickd); await on(p, 'G4');
  assert.equal(await p.text('#note'), ''); assert.equal(await p.ev(() => JSON.parse(localStorage['intone.mic']).label), pickd);
  assert.deepEqual(p.errors, []); await p.close();
});

test('マイクが外れたら止めて知らせ、つなぎ直せる', async () => {
  const p = await B.open(); await p.click('#btnGo'); await on(p, 'G4');
  await p.ev(() => __streams.at(-1).getTracks()[0].dispatchEvent(new Event('ended')));
  await said(p, 'マイクが外れました'); assert.equal(await p.text('#btnRun'), '測定を始める');
  await p.click('#say .btn'); await on(p, 'G4'); await p.close();
});

test('マイクを使えないときは、理由と次の手を出す', async () => {
  const p = await B.open();
  for (const [why, text] of [['NotAllowedError', 'マイクを許可してください'], ['NotFoundError', 'マイクが見つかりません'], ['NotReadableError', 'ほかのアプリを閉じてください']]) {
    await p.ev(w => { window.__deny = w; document.querySelector('#btnGo').click(); }, why); await said(p, text); await p.click('#btnHome');
  }
  await p.ev(() => { window.__deny = ''; document.querySelector('#btnGo').click(); }); await on(p, 'G4'); await p.close();
});

test('静かな状態を測ると、無視する大きさが決まり、マイクごとに覚える', async () => {
  const p = await B.open(); await p.click('#btnGo'); await on(p, 'G4'); await said(p, '音を待っています');
  await p.ev(() => new Promise(r => setTimeout(r, 200))); await p.click('#btnQuiet');
  await p.until('結果のお知らせ', () => document.querySelector('#toasts').textContent.includes('無視する大きさを'));
  const v = await p.ev(() => +document.querySelector('#rgGate').value); assert.ok(v <= -55 && v >= -70, `${v}dB`);
  const g = await p.ev(() => JSON.parse(localStorage['intone.gate'])); assert.deepEqual(Object.values(g), [v]);
  await on(p, 'G4'); await p.click('#btnQuiet'); await p.until('大きすぎるお知らせ', () => document.querySelector('#toasts').textContent.includes('音が大きくて測れませんでした'));
  assert.equal(await p.ev(() => +document.querySelector('#rgGate').value), v); await p.close();
});
