// 画面のテスト（くせ診断・ロングトーン）。Chrome が要る。
// テナーサックスの記譜音 B♭3・B3・C4・C♯4 を、決まった分だけずらして 2.9 秒ずつ吹き、1.2 秒休む、をくり返し聞かせる
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { B, openWith, close } from './page.mjs';
import { join, sing } from './synth.mjs';
import { freqOf, instrument, toConcert } from '../engine.js';

const T = instrument('tsax'), OFF = [12, -8, 20, 3], RATE = 48000;
const blow = (w, c, sec = 2.9) => sing({ sec, f: () => freqOf(toConcert(w, T), 442, c), amp: t => .1 * Math.min(1, t / .03, (sec - t) / .03) });
before(() => openWith('practice', join(...OFF.flatMap((c, i) => [blow(58 + i, c), new Float32Array(RATE * .3)]), new Float32Array(Math.round(RATE * 1.2))))); after(close);
const saved = p => p.ev(async () => (await import('./store.js')).all());
const change = (p, s, v) => p.ev((s, v) => { const e = document.querySelector(s); e.value = v; e.onchange({ target: e }); }, s, v);
const shown = (p, s) => p.ev(s => document.querySelector(s).getClientRects().length > 0, s);

test('くせ診断：範囲を決めて測り、結果を出して保存する', async () => {
  const p = await B.open(); await p.click('#btnGo'); await p.key('2');
  assert.equal(await p.text('#dgPlan'), 'テナーサックス（B♭）・33 音・およそ 2 分（実音 A♭2〜E5）');
  await change(p, '#dgTo', 61); assert.match(await p.text('#dgPlan'), /4 音/); await p.click('#dgGo');
  await p.until('始まる', () => document.querySelector('#dgW').textContent === 'B♭3'); assert.equal(await p.text('#dgNo'), '1 / 4 音'); assert.equal(await p.text('#dgC'), '実音A♭2');
  assert.equal(await p.ev(() => document.querySelector('#selIns').disabled && document.querySelector('#inA4').disabled), true);
  assert.equal(await shown(p, '#cent') || await shown(p, '#gauge'), false, '測っている間は、ずれを見せない');
  await p.until('次の音へ進む', () => document.querySelector('#dgW').textContent === 'B3'); if (process.env.SHOT) await p.shot('診断中');
  await p.until('結果が出る', () => !document.querySelector('#dgRes').hidden);
  const rows = await p.ev(() => [...document.querySelectorAll('.bars li:not(.hd)')].map(l => [l.children[0].textContent, l.children[1].textContent, l.children[3].textContent]));
  assert.deepEqual(rows, [['B♭3', 'A♭2', '+12'], ['B3', 'A2', '−8'], ['C4', 'B♭2', '+20'], ['C♯4', 'B2', '+3']]);
  // 中央値は 7.5。くせは +4.5、−15.5、+12.5、−4.5
  assert.match(await p.text('#dgRes'), /全体のずれ\+[78] セント/); assert.match(await p.text('#dgRes'), /高くなりやすい音（くせ）C4（\+1[23]）、B♭3（\+[45]）低くなりやすい音（くせ）B3（−1[56]）、C♯4（−[45]）/);
  await p.click('#dgRes .chip'); assert.match(await p.ev(() => document.querySelectorAll('.bars li')[3].children[3].textContent), /^\+1[23]$/); assert.equal(await p.ev(() => document.querySelector('#dgRes .chip').getAttribute('aria-pressed')), 'true');
  const [r] = await saved(p); assert.deepEqual([r.kind, r.inst, r.a4, r.from, r.to, r.notes.length], ['diag', 'tsax', 442, 58, 61, 4]); r.notes.forEach((n, i) => assert.ok(Math.abs(n.c - OFF[i]) < 1, `${n.c}`)); assert.ok(r.id && r.at && /Fake/.test(r.mic));
  assert.equal(await p.ev(() => document.querySelector('#selIns').disabled), false);
  await p.click('#dgRes .btn'); assert.match(await p.text('#dgPlan'), /4 音/);
  assert.deepEqual(p.errors, []); await p.close();
});

test('くせ診断：飛ばす・戻る・途中で結果を出す・止める', async () => {
  const p = await B.open({ store: { range: { tsax: [58, 62] } } }); await p.click('#btnGo'); await p.click('[data-tab=diag]'); await p.click('#dgGo');
  await p.until('始まる', () => !document.querySelector('#dgRun').hidden); const w = () => p.text('#dgW');
  assert.equal(await p.ev(() => document.querySelector('#dgBack').disabled && document.querySelector('#dgEnd').disabled), true);
  await p.key('ArrowRight'); assert.equal(await w(), 'B3'); await p.key('ArrowLeft'); assert.equal(await w(), 'B♭3');
  await p.until('1 音測れた', () => document.querySelector('#dgW').textContent !== 'B♭3'); await p.click('[data-tab=tune]'); await p.click('[data-tab=diag]'); assert.notEqual(await w(), 'B♭3'); // ほかの画面を見ても続きから
  await p.click('#dgStop'); assert.match(await p.text('#dlgAsk'), /測った \d 音は保存しません/); await p.click('#dlgAsk .btn'); assert.equal(await p.ev(() => document.querySelector('#dgRun').hidden), false);
  await p.click('#dgEnd'); await p.until('結果が出る', () => !document.querySelector('#dgRes').hidden);
  const v = await p.ev(() => [...document.querySelectorAll('.bars li:not(.hd)')].map(l => l.children[3].textContent)); assert.equal(v.length, 5); assert.equal(v[0], '+12'); assert.equal(v[4], '—');
  await p.click('#dgRes .btn'); await p.click('#dgGo'); await p.until('始まる', () => !document.querySelector('#dgRun').hidden); await p.click('#dgStop'); await p.until('始める前に戻る', () => !document.querySelector('#dgIdle').hidden || document.querySelector('#dlgAsk').open);
  assert.equal((await saved(p)).length, 1); assert.deepEqual(p.errors, []); await p.close();
});

test('ロングトーン：自動で始まって終わり、安定度を出して保存する', async () => {
  const p = await B.open(); await p.click('#btnGo'); await p.key('3'); await p.click('#ltGo');
  await p.until('測っている', () => document.querySelector('#ltSt').textContent === '測っています'); if (process.env.SHOT) { await new Promise(r => setTimeout(r, 1200)); await p.shot('のばしている'); }
  await p.until('結果が出る', () => document.querySelector('#ltScore b')); assert.ok(+await p.text('#ltScore b') >= 90, await p.text('#ltScore'));
  const [r] = await saved(p); assert.equal(r.kind, 'long'); assert.ok(r.m >= 58 && r.m <= 61 && Math.abs(r.mean - OFF[r.m - 58]) < 1.5, JSON.stringify([r.m, r.mean])); assert.ok(r.dur > 2.6 && r.dur < 3.1 && r.tr.c.length > 40);
  await p.click('#ltGo'); assert.equal(await p.text('#ltGo'), '始める'); const n = (await saved(p)).length; await new Promise(r => setTimeout(r, 3500)); assert.equal((await saved(p)).length, n, '止めたあとは測らない');
  if (process.env.SHOT) await p.shot('ロングトーン');
  assert.equal(await p.ev(() => document.querySelector('[data-acc=tgt]').hidden), true); assert.deepEqual(p.errors, []); await p.close();
});

test('マイクが外れたら、くせ診断の上にも知らせ、つなぎ直すと続きから測る', async () => {
  const p = await B.open({ store: { range: { tsax: [58, 61] } } }); await p.click('#btnGo'); await p.key('2'); await p.click('#dgGo');
  await p.until('1 音測れた', () => document.querySelector('#dgW').textContent === 'B3');
  await p.ev(() => __streams.at(-1).getTracks()[0].dispatchEvent(new Event('ended'))); assert.match(await p.text('#alert'), /マイクが外れました/); assert.equal(await shown(p, '#alert'), true);
  await p.click('#alert .btn'); await p.until('知らせが消える', () => document.querySelector('#alert').hidden); assert.equal(await p.text('#dgW'), 'B3'); await p.until('続きを測る', () => document.querySelector('#dgW').textContent !== 'B3');
  assert.deepEqual(p.errors, []); await p.close();
});
