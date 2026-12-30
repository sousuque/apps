// 濁点・半濁点・小書きを、元の字から作る計算
import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './load.mjs';
import { hand } from './hand.mjs';
const cp = c => c.codePointAt(0), kana = [...E.GROUPS[1].cps, ...E.GROUPS[2].cps], len = b => Math.max(b[2] - b[0], b[3] - b[1]);
const outline = g => ({ c: E.inkShape(g.src.ops), src: { kind: 'hand' } });
const outers = cs => cs.filter(c => E.polyArea(E.flatten(c)) > 0).length;
/* 2 つの形の、ふちどうしの一番近い所 */
const gapOf = (a, b) => { let d = 1e9; for (const p of E.samples(a)) for (const q of E.samples(b)) d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1])); return d; };

test('作れる字と元の字：かな 169 字のうち 73 字', () => {
  const L = kana.map(c => [c, E.originOf(c)]).filter(x => x[1]), n = k => L.filter(x => x[1].kind === k).length;
  assert.deepEqual([kana.length, L.length, n('dk'), n('hk'), n('sm')], [169, 73, 41, 10, 22]);
  const want = { が: 'dkか', ぱ: 'hkは', ば: 'dkは', っ: 'smつ', ゎ: 'smわ', ヴ: 'dkウ', ヵ: 'smカ', ヶ: 'smケ', ョ: 'smヨ', ゔ: 'dkう', ゖ: 'smけ' };
  for (const [k, v] of Object.entries(want)) { const o = E.originOf(cp(k)); assert.equal(o.kind + E.chr(o.base), v, k); }
  for (const c of 'かんゐーAé漢゛') assert.equal(E.originOf(cp(c)), null, c);
  for (const [, o] of L) assert.equal(E.originOf(o.base), null, '元の字は、それ以上分けられない');
});

test('濁点：元の字とすき間をあけ、枠の中に置く。書いた線は線のまま', () => {
  let tight = 0, kept = 0; for (const [i, c] of [...'かきくけこさしすせそたちつてとはひふへほウカクコト'].entries()) for (const kind of ['dk', 'hk']) for (const asLine of [true, false]) {
    const b = hand(E, cp(c), { w: 30 + i % 4 * 20, seed: 3 }), g = asLine ? b : outline(b), mark = E.plainMark(kind, 30 + i % 4 * 20), r = E.makeKana(kind, g, mark), box = E.boundsOf(r.c), name = c + kind + asLine;
    assert.equal(r.src.kind, asLine ? 'pen' : 'hand', name); assert.ok(box[2] <= (r.m?.w ?? 1000) - 24 && box[3] <= 867, name + box);
    if (asLine) { const n = mark.ops.length, k = r.src.ops.length - n; assert.equal(k, b.src.ops.length, name); const M = E.inkShape(r.src.ops.slice(k)), K = E.inkShape(r.src.ops.slice(0, k)), d = gapOf(K, M); assert.ok(r.tight || d >= 26, `${name} ${d}`); assert.deepEqual(r.src.ops.map(o => o.w).slice(0, k), b.src.ops.map(o => o.w), '線の太さは変えない'); }
    else if (E.boundsOf(r.c)[0] === E.boundsOf(g.c)[0] && E.boundsOf(r.c)[1] === E.boundsOf(g.c)[1] && !r.tight) { const has = new Set(r.c.map(k => JSON.stringify(k))), same = g.c.filter(k => has.has(JSON.stringify(k))).length; if (same === g.c.length) kept++; else assert.equal(same, 0, name + ' 縮めないときは、元の曲線のまま'); }
    if (r.tight) tight++; else assert.equal(outers(E.cleanOf(r.c).c), outers(E.cleanOf(g.c).c) + (kind === 'dk' ? 2 : 1), name + ' 形の数');
    const q = E.checkGlyph(cp(c), { ...r, made: E.printOf(g) }); assert.deepEqual(q.c, r.c); assert.equal(q.made, E.printOf(g));
  }
  assert.ok(tight <= 6, '置き場所のない字 ' + tight); assert.ok(kept >= 20, '元の曲線のままの字 ' + kept);
});

test('小書き：線の太さを保って縮め、枠の下寄りに置く', () => {
  for (const c of 'あいうつやゆよワ') for (const asLine of [true, false]) {
    const b = hand(E, cp(c), { w: 60 }), g = asLine ? b : outline(b), r = E.makeKana('sm', g), A = E.boundsOf(g.c), B = E.boundsOf(r.c), k = len(B) / len(A), t = E.strokeW(r.c) / E.strokeW(g.c);
    assert.ok(Math.abs(k - .76) < .03, c + k); assert.ok(Math.abs(t - .9) < .05, `${c} 太さ ${t}`); assert.ok((B[1] + B[3]) / 2 < (A[1] + A[3]) / 2, c); assert.equal(r.m, undefined);
  }
  const g = { ...hand(E, cp('つ')), m: { w: 700, x: -150 } }, r = E.makeKana('sm', g), A = E.boundsOf(g.c), B = E.boundsOf(r.c); assert.deepEqual(r.m, { w: 700 }); assert.ok(Math.abs((B[0] + B[2]) / 2 - (350 - 21 + .75 * ((A[0] + A[2]) / 2 - 150 - 350))) < 2);
});

test('ふちを広げる：点の数を変えずに、太さだけが変わる', () => {
  const ring = E.inkShape([{ w: 40, sm: 0, p: [200, 200, .5, 800, 200, .5, 800, 700, .5] }, { w: 40, sm: 0, p: [200, 200, .5, 500, 650, .5, 800, 300, .5] }]);
  for (const r of [6, -6]) { const f = E.fatten(ring, r), w0 = E.strokeW(ring), w = E.strokeW(f); assert.equal(E.countPts(f), E.countPts(ring)); assert.ok(Math.abs(w - w0 - 2 * r) < 1.2, `${w0} → ${w}`); const a = E.boundsOf(ring), b = E.boundsOf(f); a.forEach((v, i) => assert.ok(Math.abs(b[i] - v - (i < 2 ? -r : r)) <= 1.5, String([a, b]))); assert.deepEqual(E.cleanOf(f).fixes, []); }
  assert.equal(E.fatten(ring, .2), ring);
});

test('自分で書いた濁点を写す。分けられない字と、作った字からは写さない', () => {
  const body = { w: 50, sm: 30, p: [150, 650, .5, 600, 640, .5, 300, 300, .5, 650, 20, .5] }, marks = [{ w: 44, sm: 0, p: [700, 800, .5, 740, 700, .5] }, { w: 44, sm: 0, p: [800, 840, .5, 850, 740, .5] }], ops = [body, ...marks], de = { c: E.inkShape(ops), src: { kind: 'pen', ops } }, want = E.boundsOf(E.inkShape(marks));
  for (const [n, g] of [['線', de], ['輪郭', { c: de.c, src: { kind: 'sheet' } }]]) { const p = E.markFrom(cp('で'), g), b = E.boundsOf(E.partC(p)); assert.equal(p.ops.length, n === '線' ? 2 : 0, n); assert.ok(Math.abs(b[2] - b[0] - (want[2] - want[0])) <= 2 && Math.abs(b[0] + b[2]) <= 2 && Math.abs(b[1] + b[3]) <= 2, n + b); }
  assert.equal(E.markFrom(cp('で'), { ...de, made: 'x' }), null); assert.equal(E.markFrom(cp('て'), de), null); assert.equal(E.markFrom(cp('で'), { c: E.inkShape([body]), src: { kind: 'hand' } }), null);
  const far = [marks[0], marks[1], body]; assert.equal(E.markFrom(cp('で'), { c: E.inkShape(far), src: { kind: 'pen', ops: far } }), null, '最後の 2 画が濁点でない');
  const d = E.newDoc('x'); d.glyphs[E.hex(cp('て'))] = hand(E, cp('て'), { w: 80 }); assert.deepEqual(E.markList(d, 'dk').map(m => m.id), [0]); assert.ok(Math.abs(E.markList(d, 'dk')[0].part.ops[0].w - 80) < 14, '用意した形は、元の字の太さに合わせる');
  d.glyphs[E.hex(cp('で'))] = de; assert.deepEqual(E.markList(d, 'dk').map(m => m.id), [cp('で'), 0]); d.set.add = [0x309b]; const big = [{ w: 60, sm: 0, p: [200, 700, .5, 400, 200, .5] }, { w: 60, sm: 0, p: [500, 800, .5, 700, 300, .5] }]; d.glyphs['309B'] = { c: E.inkShape(big), src: { kind: 'pen', ops: big } }; const L = E.markList(d, 'dk'); assert.deepEqual(L.map(m => m.id), [0x309b, cp('で'), 0]); assert.ok(len(E.boundsOf(E.partC(L[0].part))) < 270, '大きく書いた濁点は縮める');
});

test('状態：まだ → 作った → 元の字を直した → 自分で書いた', () => {
  const d = E.newDoc('x', ['hira']), st = c => E.kanaList(d).find(q => q.cp === cp(c)).st, set = (c, g) => { d.glyphs[E.hex(cp(c))] = g; }; assert.equal(st('が'), 'lack'); const ka = hand(E, cp('か')); set('か', ka); assert.equal(st('が'), 'none');
  set('が', { ...E.makeKana('dk', ka, E.plainMark('dk', 50)), made: E.printOf(ka) }); assert.equal(st('が'), 'made'); set('か', { ...ka, flag: 1 }); assert.equal(st('が'), 'made', '印を付けただけでは変わらない'); const r = E.checkDoc(JSON.parse(JSON.stringify(d))); assert.equal(r.skip, 0); assert.equal(E.kanaList(r.doc).find(q => q.cp === cp('が')).st, 'made', '保存しても同じ');
  { const g = { ...ka, m: { x: 20, w: 900 }, c: ka.c.map(c => c.map(({ x, y, i, o, s }) => ({ s, o, i, y, x }))) }, q = E.checkGlyph(cp('か'), JSON.parse(JSON.stringify(g))); assert.notEqual(JSON.stringify(q.m), JSON.stringify(g.m)); assert.equal(E.printOf(q), E.printOf(g), '値の並び順では変わらない'); assert.notEqual(E.printOf({ ...g, m: { x: 21, w: 900 } }), E.printOf(g)); }
  set('か', hand(E, cp('か'), { seed: 9 })); assert.equal(st('が'), 'old'); set('が', E.ownG(d.glyphs[E.hex(cp('が'))])); assert.equal(st('が'), 'own'); assert.equal(E.checkGlyph(cp('が'), { c: ka.c, made: '<b>' }).made, undefined);
  d.set = { ...d.set, off: [cp('が')] }; assert.equal(E.kanaList(d).some(q => q.cp === cp('が')), false);
});

test('消した線のある字と、範囲いっぱいの字でも壊れない・73 字を 3 秒以内', () => {
  const er = [{ w: 60, sm: 0, p: [200, 300, .5, 800, 300, .5] }, { w: 200, sm: 0, e: 1, p: [700, 700, .5, 950, 820, .5] }], g = { c: E.inkShape(er), src: { kind: 'pen', ops: er } }, r = E.makeKana('dk', g, E.plainMark('dk', 60)); assert.equal(outers(r.c), 3, '前に消した所にも、濁点が残る');
  const full = [{ x: 0, y: -120 }, { x: 1000, y: -120 }, { x: 1000, y: 880 }, { x: 0, y: 880 }], f = E.makeKana('dk', { c: [full], src: { kind: 'hand' } }, E.plainMark('dk', 60)); assert.equal(f.tight, 1); assert.ok(f.c.length);
  const L = kana.map(c => E.originOf(c)).filter(Boolean).map(o => [o.kind, hand(E, o.base), o.kind === 'sm' ? null : E.plainMark(o.kind, 50)]), once = () => { const t = performance.now(); for (const a of L) E.makeKana(...a); return performance.now() - t; }, ms = Math.min(once(), once()); // ほかの仕事と重なることがあるので、2 回のうち速いほうで見る
  assert.ok(ms < 3000, ms + ' ミリ秒');
});
