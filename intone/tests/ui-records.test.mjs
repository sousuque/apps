// 画面のテスト（記録）。Chrome が要る
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { B, open, close, on } from './page.mjs';
import { seed } from './seed.mjs';

before(() => open()); after(close);
const pause = ms => new Promise(r => setTimeout(r, ms));
const start = async (recs = seed(), o) => { const p = await B.open(o); if (recs.length) { await p.ev(async L => { await (await import('./store.js')).merge(L); }, recs); await p.reload(); await p.until('起動画面に出る', () => !document.querySelector('#hRecent').hidden); } return p; };
const list = p => p.ev(() => [...document.querySelectorAll('#rc .rec')].map(e => [...e.children].map(c => c.textContent).join('｜')));
const pick = (p, s, v) => p.ev((s, v) => { const e = document.querySelector(s); e.value = v; e.onchange({ target: e }); }, s, v), count = p => p.ev(async () => (await (await import('./store.js')).all()).length);
const said = (p, t) => p.until('お知らせ：' + t, t => document.querySelector('#toasts').textContent.includes(t), t);
const load = (p, text) => p.ev(t => { const d = new DataTransfer(), i = document.querySelector('#recFile'); d.items.add(new File([t], 'a.json', { type: 'application/json' })); i.files = d.files; i.onchange({ target: i }); }, text);

test('記録がないときは、次にすることを書く', async () => {
  const p = await start([]); assert.equal(await p.ev(() => document.querySelector('#hRecent').hidden), true);
  await p.click('#btnGo'); await p.key('4'); await p.until('案内', () => /まだ記録がありません/.test(document.querySelector('#rc').textContent)); assert.equal(await p.ev(() => document.querySelector('#rcOut').disabled), true);
  assert.deepEqual(p.errors, []); await p.close();
});

test('マイクをつながずに記録を開き、絞り込み、1 件を見て、消せる', async () => {
  const p = await start(); assert.equal(await p.ev(() => document.querySelectorAll('#hRecs .rec').length), 5); assert.match(await p.text('#hRecs .rec'), /^2026\.12\.26 09:45くせ診断テナーサックス全体 \+\d セント・32 音$/);
  await p.click('#hAll'); assert.equal((await list(p)).length, 13); assert.equal(await p.text('#btnRun'), '測定を始める'); assert.equal(await p.text('#micName'), 'マイクにつながっていません'); assert.equal(await p.ev(() => __asked.length), 0);
  assert.deepEqual(await p.ev(() => [...document.querySelectorAll('#rc h3')].map(e => e.textContent)), ['2026.12.26', '2026.12.24', '2026.12.22', '2026.12.20', '2026.12.19', '2026.12.15', '2026.12.12']); assert.match(await p.text('#rc'), /楽器を選ぶと、変化の線が出ます/);
  await pick(p, '#rc select', 'asax'); assert.equal((await list(p)).length, 1); await pick(p, '#rc select', 'tsax'); await p.ev(() => [...document.querySelectorAll('#rc .chip')].find(b => b.textContent === 'ロングトーン').click());
  const L = await list(p); assert.equal(L.length, 6); assert.match(L[0], /^09:30｜ロングトーン｜テナーサックス｜G4・安定度 \d\d・9\.0 秒$/);
  await p.click('#rc .rec'); assert.match(await p.text('#rc'), /安定度\d\d音程の揺れ±3\.1 セント音量の揺れ±0\.8 dBずれの平均\+4 セント終わりに向けて6 セント下がりました長さ9\.0 秒マイク：KORG CM-400/);
  assert.ok(await p.ev(() => { const c = document.querySelector('#rc canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n; }) > 500, '線が描かれている');
  await p.click('#rcDel'); assert.match(await p.text('#dlgAsk'), /「2026\.12\.26 09:30 のロングトーン（テナーサックス）」を削除します。この操作は元に戻せません。.*キャンセル削除する/); await p.click('#dlgAsk .btn'); await new Promise(r => setTimeout(r, 100)); assert.equal(await count(p), 13);
  await p.click('#rcDel'); await p.click('#dlgAsk .warn'); await p.until('一覧に戻る', () => document.querySelectorAll('#rc .rec').length === 5); assert.equal(await count(p), 12);
  await p.click('#btnHome'); await p.until('起動画面も新しくなる', () => !/ロングトーン/.test(document.querySelector('#hRecs .rec').textContent)); await p.click('#hRecs .rec'); assert.match(await p.text('#rc'), /くせ診断・テナーサックス（B♭）A＝442Hz・2026\.12\.26 09:45/);
  await p.key('Escape'); assert.equal(await p.ev(() => !!document.querySelector('#rcBack')), false); assert.deepEqual(p.errors, []); await p.close();
});

test('変化の線：1 日の中央値を結び、指すと値が出て、押すとその記録が開く', async () => {
  const p = await start(); await p.click('#hAll'); await pick(p, '#rc select', 'tsax');
  const F = await p.ev(() => [...document.querySelectorAll('.fig')].map(f => [f.querySelector('b').textContent, f.querySelectorAll('.pt').length, f.querySelectorAll('.o').length])); assert.deepEqual(F, [['全体のずれ', 5, 2], ['安定度', 4, 3]]);
  const at = await p.ev(() => { const s = document.querySelectorAll('.fig svg')[1], b = s.getBoundingClientRect(), c = s.querySelectorAll('.pt')[1]; return [b.x + +c.getAttribute('cx') + 5, b.y + 70]; });
  await p.to('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] }); await p.until('値が出る', () => /^\d+2026\.12\.15・3 回の中央値$/.test(document.querySelectorAll('.tipb')[1].textContent));
  assert.ok(await p.ev(() => { const t = document.querySelectorAll('.tipb')[1].getBoundingClientRect(), s = document.querySelectorAll('.fig svg')[1].getBoundingClientRect(), c = document.querySelectorAll('.fig svg')[1].querySelectorAll('.pt')[1].getBoundingClientRect(); return t.top >= s.top && t.bottom <= s.bottom && (t.top > c.bottom || t.bottom < c.top); }), '札はグラフの中で、点に重ならない');
  if (process.env.SHOT) await p.shot('変化');
  await p.ev(() => { const s = document.querySelector('.fig svg'); s.focus(); for (const k of ['ArrowRight', 'ArrowLeft', 'Enter']) s.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); assert.match(await p.text('#rc .cap'), /2026\.12\.24 10:00/);
  assert.deepEqual(p.errors, []); await p.close();
});

test('2 つの診断を比べる。初めは最新とその 1 つ前', async () => {
  const p = await start(); await p.click('#hAll'); await pick(p, '#rc select', 'tsax'); await p.click('#rcCmp');
  const sel = () => p.ev(() => ['#rcA', '#rcB'].map(s => document.querySelector(s).selectedOptions[0].text.slice(0, 16))); assert.deepEqual(await sel(), ['2026.12.26 09:45', '2026.12.24 10:00']); assert.equal(await p.ev(() => document.querySelector('#rcA').options.length), 6);
  const r = await p.ev(() => [...document.querySelectorAll('.cmp li')][1].textContent); assert.match(r, /^B♭3A♭2[+−]?\d+[+−]?\d+[+−]?\d+$/); assert.equal(await p.ev(() => document.querySelectorAll('.cmp i.pb:not(.sw2)').length), 32); assert.equal(await p.ev(() => document.querySelectorAll('.wrn').length), 0);
  assert.deepEqual(await p.ev(() => [...document.querySelectorAll('.cmp li:not(.hd)')].map(l => [...l.children].slice(-3).map(e => e.textContent === '—' ? null : +e.textContent.replace('−', '-'))).filter(([a, b, d]) => a !== null && b !== null && a - b !== d)), [], '差が、出ている数字の引き算と合う');
  await p.ev(() => { const s = document.querySelector('#rcB'); s.selectedIndex = s.options.length - 1; s.onchange({ target: s }); }); assert.deepEqual(await p.ev(() => [...document.querySelectorAll('.wrn')].map(e => e.textContent)), ['基準の高さが違います（442Hz と 440Hz）。ずれは、それぞれの基準からの値です。', 'マイクが違います（「KORG CM-400」と「内蔵マイク」）。']);
  if (process.env.SHOT) await p.shot('比べる');
  const n = await p.text('.nums'); await p.click('#rc .chip'); assert.equal(await p.text('.nums'), n); assert.equal(await p.ev(() => document.querySelector('#rc .chip').getAttribute('aria-pressed')), 'true');
  await p.click('#rcBack'); await p.ev(() => [...document.querySelectorAll('#rc .rec')].find(e => /くせ診断/.test(e.textContent) && /16:05/.test(e.textContent)).click()); await p.click('#rcCmp'); assert.deepEqual(await sel(), ['2026.12.19 16:05', '2026.12.15 18:00']);
  assert.deepEqual(p.errors, []); await p.close();
});

test('書き出して、別の端末で読み込むと、同じ記録と設定が出る', async () => {
  let p = await start(seed(), { store: { range: { tsax: [58, 84] }, tone: { notes: { tsax: 74 } } } }); await p.click('#hAll'); await p.click('#rcOut'); await said(p, '13 件の記録を書き出しました');
  const f = await p.ev(async () => ({ name: __files[0].name, text: await __files[0].blob.text() })); assert.match(f.name, /^intone-\d{4}-\d\d-\d\d\.json$/); const before = await list(p); await p.close();
  p = await B.open({ store: { range: { asax: [60, 70] } } }); await p.click('#btnGo'); await p.key('4'); await p.until('空', () => document.querySelector('#rcOut')?.disabled); await load(p, f.text); await said(p, '13 件の記録を読み込みました'); await p.until('一覧に出る', () => document.querySelectorAll('#rc .rec').length === 13); assert.deepEqual(await list(p), before);
  assert.deepEqual(await p.ev(() => JSON.parse(localStorage['intone.range'])), { tsax: [58, 84], asax: [60, 70] }); assert.equal(await p.text('#tNote'), 'D5');
  const half = JSON.parse(f.text); half.recs = [...half.recs.slice(0, 3), { ...half.recs[3], id: 'new' }, { id: 'x' }]; await load(p, JSON.stringify(half)); await said(p, '1 件の記録を読み込みました（3 件はすでにあります、1 件は形が合わず、飛ばしました）'); assert.equal(await count(p), 14);
  await load(p, '{"a":1}'); await said(p, '記録を読み込めませんでした（Intone で書き出したファイルを選んでください）'); await load(p, JSON.stringify({ ...half, v: 9 })); await said(p, '新しい版の Intone'); assert.equal(await count(p), 14);
  assert.deepEqual(p.errors, []); await p.close();
});

test('どの大きさでも、はみ出さない', async () => {
  const p = await start(), bad = []; await p.click('#hAll'); await pick(p, '#rc select', 'tsax');
  const look = what => p.ev(what => {
    const W = innerWidth, out = []; if (document.documentElement.scrollWidth > W) out.push('横にはみ出す ' + document.documentElement.scrollWidth);
    for (const e of [...document.querySelectorAll('#rc *, .tab')]) { const b = e.getBoundingClientRect(); if (b.width && !e.closest('svg') && (b.right > W + 1 || b.left < -1)) out.push(`${e.className || e.tagName} が ${Math.round(b.right)} まで`); }
    const tabs = [...document.querySelectorAll('.tab')].map(e => e.getBoundingClientRect()); if (tabs.some((b, i) => i && b.top !== tabs[0].top)) out.push('タブが 2 段');
    const g = document.querySelector('#rc .g'); if (g && g.getBoundingClientRect().width < 90) out.push('棒の幅が ' + Math.round(g.getBoundingClientRect().width));
    return [...new Set(out)].slice(0, 5).map(o => `${what} ${W} ${o}`);
  }, what);
  for (const [w, h, m] of [[1280, 800], [900, 1100, true], [390, 780, true], [320, 568, true], [844, 390, true]]) {
    await p.size(w, h, !!m); await pause(120); bad.push(...await look('一覧')); if (process.env.SHOT) await p.shot('記録-' + w);
    await p.click('#rcCmp'); await pause(60); bad.push(...await look('比べる')); if (process.env.SHOT) await p.shot('比べる-' + w); await p.click('#rcBack');
    for (const k of ['くせ診断', 'ロングトーン']) { await p.ev(k => [...document.querySelectorAll('#rc .rec')].find(e => e.textContent.includes(k)).click(), k); await pause(60); bad.push(...await look(k)); if (process.env.SHOT) await p.shot(`${k}-${w}`); await p.click('#rcBack'); }
  }
  assert.deepEqual(bad, []); assert.deepEqual(p.errors, []); await p.close();
});

test('測った結果が、そのまま記録に並ぶ', async () => {
  const p = await B.open(); await p.click('#btnGo'); await p.key('3'); await p.click('#ltGo'); await p.until('結果', () => document.querySelector('#ltScore b')); const v = await p.text('#ltScore b');
  await p.key('4'); await p.until('記録に出る', () => document.querySelector('#rc .rec')); assert.match((await list(p)).at(-1), new RegExp(`G4・安定度 ${v}・`)); await p.key('1'); await on(p, 'G4'); assert.deepEqual(p.errors, []); await p.close();
});
