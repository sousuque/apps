// 縦書き用の字形と表
import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './load.mjs';
import { hand, handDoc } from './hand.mjs';
import { readFont, readVert } from './readfont.mjs';
const cp = c => c.codePointAt(0), hex = E.hex, B = c => E.boundsOf(c), near = (a, b, t = 1.5) => a.every((v, i) => Math.abs(v - b[i]) <= t);
const at = (x0, y0, x1, y1) => ({ c: [[{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]], src: { kind: 'hand' } }), D = E.newDoc('x');
const V = (c, g) => B(E.vertC(cp(c), g, D.def));

test('種類：句読点・小書き・かっこ・長音。ほかの字は変えない', () => {
  const k = s => [...new Set([...s].map(c => E.vertKind(cp(c))))]; assert.deepEqual(k('、。，．'), ['mark']); assert.deepEqual(k('ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶゕゖ'), ['small']); assert.deepEqual(k('「」『』（）【】…：；＝−〔〕《》'), ['turn']); assert.deepEqual(k('ー〜'), ['flip']); assert.deepEqual(k('あア漢！？・Aa1%～→○々'), [null]);
  for (const c of E.GROUPS.flatMap(g => g.cps)) if (E.isProp(c)) assert.equal(E.vertKind(c), null);
});

test('位置：左の余白を上に、下の余白を右に読み替える。余白と字幅も効く', () => {
  assert.deepEqual(V('。', at(100, -60, 300, 140)), [740, 580, 940, 780]); assert.deepEqual(V('、', at(400, 280, 600, 480)), [400, 280, 600, 480], '真ん中に書いた字は、真ん中のまま');
  assert.deepEqual(V('っ', at(200, -20, 740, 340)), [360, 230, 900, 590]); assert.deepEqual(V('。', { ...at(100, -60, 300, 140), m: { x: 50 } }), [740, 530, 940, 730]); assert.deepEqual(V('。', { ...at(100, -60, 300, 140), m: { w: 600 } }), [740, 380, 940, 580], '狭い字幅は、枠の真ん中に置いて考える'); assert.deepEqual(V('。', { ...at(100, -60, 300, 140), v: { x: 20, y: -30 } }), [760, 550, 960, 750]);
});

test('向き：かっこは回し、長音は回して裏返す。塗りの向きは変わらない', () => {
  assert.deepEqual(V('「', at(600, 300, 900, 800)), [420, -20, 920, 280]); assert.deepEqual(V('」', at(100, -40, 400, 460)), [80, 480, 580, 780]);
  /* 左の端が高い、右下がりの線：書き始めが上に来る。裏返すので、上の端は左に寄る */
  const bar = { c: E.inkShape([{ w: 60, sm: 0, p: [100, 480, .5, 900, 280, .5] }]), src: { kind: 'hand' } }, r = E.vertC(cp('ー'), bar, D.def), P = r.flatMap(c => E.flatten(c)), top = P.reduce((a, b) => b.y > a.y ? b : a), low = P.reduce((a, b) => b.y < a.y ? b : a); assert.ok(top.y > 750 && low.y < 10 && top.x < 460 && low.x > 540, JSON.stringify([top, low]));
  for (const c of '「（ー〜…っ。') for (let s = 1; s < 4; s++) { const g = hand(E, cp(c), { seed: s }), r = E.vertC(cp(c), g, D.def), A = q => Math.round(q.reduce((n, k) => n + E.polyArea(E.flatten(k)), 0)), a = A(E.cleanOf(g.c).c); assert.ok(Math.abs(A(r) - a) < Math.abs(a) * .01, c); assert.deepEqual(E.cleanOf(r).fixes.filter(f => f === 'dir'), []); assert.ok(!E.cleanOf(r).fixes.includes('over')); }
});

test('フォント：差し替えの表と縦の寸法が、形と合う', () => {
  const all = E.GROUPS.flatMap(g => g.cps), d = handDoc(E, all), f = E.fontInput(d, { now: 0 }), u = E.makeOTF(f), r = readFont(u), v = readVert(u), kinds = all.filter(E.vertKind); assert.deepEqual(r.bad, []); assert.equal(v.alt.size, kinds.length); assert.equal(r.N, 298 + kinds.length); assert.deepEqual(v.feats, ['vert→0', 'vrt2→0']); assert.deepEqual(v.scripts, ['DFLT:vert+vrt2', 'hani:vert+vrt2', 'kana:vert+vrt2', 'latn:vert+vrt2']); assert.deepEqual(v.vhea, { ver: 0x11000, asc: 500, desc: -500, max: 1000, n: r.N }); assert.equal(v.org, 880); assert.ok(v.vadv.every(a => a === 1000));
  for (const c of all) { const i = r.map.get(c), a = v.alt.get(i); assert.equal(a !== undefined, !!E.vertKind(c), hex(c)); if (a === undefined) continue; assert.equal(r.adv[a], 1000); const want = B(E.vertC(c, d.glyphs[hex(c)], d.def)), got = r.glyph(a).c; assert.deepEqual(got.map(k => k[0]), E.vertC(c, d.glyphs[hex(c)], d.def).map(k => [k[0].x, k[0].y])); assert.ok(Math.abs(v.tsb[a] - (880 - want[3])) <= 1, hex(c)); assert.ok(![...r.map.values()].includes(a), '縦書きの字形に、文字の番号は付けない'); }
  assert.deepEqual(E.fontInput(d).cps.length, all.length);
});

test('日本語の字がなければ、縦書きの表を入れない。かなだけでも壊れない', () => {
  const T = s => { const d = handDoc(E, [...s].map(cp)), u = E.makeOTF(E.fontInput(d, { now: 0 })); return [readFont(u), readVert(u)]; }; let [r, v] = T('ABC'); assert.equal(v, null); assert.ok(!r.tables.includes('GSUB') && !r.tables.includes('VORG')); [r, v] = T('あい'); assert.deepEqual(r.bad, []); assert.equal(v.alt.size, 0); assert.ok(!r.tables.includes('GSUB') && r.tables.includes('vmtx')); [r, v] = T('。'); assert.deepEqual(r.bad, []); assert.equal(v.alt.size, 1);
});

test('ずらしの保存と確かめ。元の字の印は、前の版と同じ', () => {
  const g = hand(E, cp('。')), k = (c, v) => E.checkGlyph(cp(c), { ...g, v }).v; assert.deepEqual([k('。', { x: 10, y: -900 }), k('。', { x: 0, y: 0 }), k('。', 'x'), k('あ', { x: 5, y: 5 })], [{ x: 10, y: -500 }, undefined, undefined, undefined]);
  assert.equal(E.printOf({ c: at(0, 0, 10, 10).c }), E.digest(JSON.stringify([[[[0, 0, 0, 0, 0], [10, 0, 0, 0, 0], [10, 10, 0, 0, 0], [0, 10, 0, 0, 0]]], [null, null, null, null]])), 'ずらしのない字の印は変わらない'); assert.notEqual(E.printOf({ ...g, v: { x: 1, y: 0 } }), E.printOf({ ...g }));
  const d = E.newDoc('x'); assert.equal(E.checkDoc({ ...d, test: { ...d.test, vert: true } }).doc.test.vert, true); assert.equal('vert' in E.checkDoc({ ...d, test: { ...d.test, vert: 'x' } }).doc.test, false);
});
