// 記録の計算のテスト。仕様書（SPEC.md）の §10 を確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import { days, trend, compare, pack, unpack, check, dayOf, when, fileName, score } from '../records.js';

const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).getTime();
let id = 0;
const diag = (t, c, o = {}) => ({ id: 'd' + ++id, kind: 'diag', at: t, inst: 'tsax', a4: 442, mic: 'KORG CM-400', from: 58, to: 57 + c.length, notes: c.map((v, i) => v === null ? null : { m: 58 + i, c: v, lo: v - 1, hi: v + 1, n: 75 }).filter(Boolean), ...o });
const long = (t, sp, o = {}) => ({ id: 'l' + ++id, kind: 'long', at: t, inst: 'tsax', a4: 442, mic: 'KORG CM-400', m: 67, dur: 5, mean: 3, sp, sv: 1, drift: -2, tr: { dt: .05, c: [10, null, 30], l: [-200, null, -210] }, ...o });
const newest = L => [...L].sort((a, b) => b.at - a.at);

test('日付ごとに、新しい順でまとめる', () => {
  const L = newest([diag(at(1), [0]), long(at(3, 9), 2), diag(at(3, 21), [4]), long(at(2, 23, 59), 1)]);
  assert.deepEqual(days(L).map(d => [d.day, d.recs.length]), [['2026.12.03', 2], ['2026.12.02', 1], ['2026.12.01', 1]]); assert.deepEqual(days([]), []);
  assert.equal(when(at(3, 9, 5)), '2026.12.03 09:05'); assert.equal(dayOf(at(3)), '2026.12.03'); assert.equal(fileName(at(26)), 'intone-2026-12-26.json');
});

test('変化は、楽器と種類ごとに、1 日の中央値を古い順に並べる', () => {
  const L = newest([diag(at(1), [10, 12, 8]), diag(at(5, 9), [2, 2]), diag(at(5, 10), [6, 6]), diag(at(5, 11), [40, 40]), diag(at(6), [1], { inst: 'asax' }), long(at(5), 2), long(at(8), 0, { sv: 0 })]);
  const d = trend(L, 'tsax', 'diag'); assert.deepEqual(d.map(p => [p.day, p.v, p.all.map(a => a.v)]), [['2026.12.01', 10, [10]], ['2026.12.05', 6, [2, 6, 40]]]); assert.ok(d[0].at < d[1].at);
  const l = trend(L, 'tsax', 'long'); assert.deepEqual(l.map(p => p.v), [score(L.find(r => r.kind === 'long' && r.sp === 2)), 100]); assert.deepEqual(trend(L, 'flute', 'diag'), []);
});

test('2 つの診断を比べる。片方だけにある音も出し、条件の違いを知らせる', () => {
  const a = diag(at(5), [10, 20, null, 0]), b = diag(at(1), [4, 8, 6], { a4: 440, mic: '内蔵マイク' }), c = compare(a, b);
  assert.deepEqual([c.a, c.b], [10, 6]); assert.deepEqual(c.rows.map(r => [r.m, r.a?.c, r.b?.c]), [[58, 10, 4], [59, 20, 8], [60, undefined, 6], [61, 0, undefined]]);
  assert.equal(c.rows[1].a.h, 10); assert.equal(c.rows[1].b.h, 2);
  assert.deepEqual(c.warn, ['基準の高さが違います（442Hz と 440Hz）。ずれは、それぞれの基準からの値です', 'マイクが違います（「KORG CM-400」と「内蔵マイク」）']); assert.deepEqual(compare(a, a).warn, []);
});

test('書き出したものを読むと、同じ記録と設定に戻る', () => {
  const recs = [diag(at(1), [1.5, null, -3]), long(at(2), 2.34)], cfg = { range: { tsax: [58, 84] }, notes: { tsax: 72, asax: 79 } }, r = unpack(pack(recs, cfg, at(3)));
  assert.deepEqual(r, { recs, bad: 0, cfg });
});

test('形の合わないファイルと、新しすぎる版は、理由を返す', () => {
  for (const s of ['', 'こんにちは', '[]', 'null', '{"app":"audios","v":1,"recs":[]}', '{"app":"intone","recs":[]}', '{"app":"intone","v":1}']) assert.throws(() => unpack(s), /Intone で書き出したファイル/, s);
  assert.throws(() => unpack('{"app":"intone","v":2,"recs":[]}'), /新しい版/);
});

test('壊れた記録は飛ばし、知らない項目は捨てる', () => {
  const ok = diag(at(1), [1, 2]), l = long(at(1), 1), bad = [null, 5, {}, { ...ok, id: '' }, { ...ok, inst: 'kazoo' }, { ...ok, a4: 500 }, { ...ok, notes: [] }, { ...ok, notes: [...ok.notes].reverse() }, { ...ok, notes: [{ ...ok.notes[0], c: 'x' }] }, { ...ok, to: 200 }, { ...ok, at: null }, { ...ok, kind: 'x' }, { ...l, tr: null }, { ...l, tr: { dt: .05, c: [1], l: [] } }, { ...l, tr: { dt: .05, c: ['<b>'], l: [1] } }, { ...l, sp: -1 }];
  for (const b of bad) assert.equal(check(b), null, JSON.stringify(b)?.slice(0, 80));
  assert.deepEqual(check({ ...ok, html: '<img onerror=1>', notes: ok.notes.map(n => ({ ...n, x: 1 })) }), ok);
  const r = unpack(JSON.stringify({ app: 'intone', v: 1, recs: [ok, ok, ...bad], cfg: { range: { tsax: [1, 'x'], kazoo: [1, 2], flute: [60, 72] }, notes: { __proto__: 1, tuba: 46, horn: 999 } } }));
  assert.equal(r.recs.length, 1); assert.equal(r.bad, bad.length + 1); assert.deepEqual(r.cfg, { range: { flute: [60, 72] }, notes: { tuba: 46 } });
});
