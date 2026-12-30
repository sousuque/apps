// 2 つの作品の字を 1 つにまとめる計算
import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './load.mjs';
import { hand, handDoc } from './hand.mjs';
const cp = c => c.codePointAt(0), K = c => E.hex(cp(c)), cps = s => [...s].map(cp), st = (L, c) => L.find(q => q.cp === cp(c)), freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
const doc = (s, o = {}) => handDoc(E, cps(s), { groups: ['hira'], ...o });

test('字の分けかた：足す・形が違う・同じ', () => {
  const a = doc('あいう'), b = doc('うえお', { seed: 2 }); b.glyphs[K('い')] = structuredClone(a.glyphs[K('い')]); b.glyphs[K('あ')] = { ...structuredClone(a.glyphs[K('あ')]), m: { x: 30 } }; const L = E.mergeList(freeze(a), freeze(b));
  assert.deepEqual(['え', 'お', 'う', 'い', 'あ'].map(c => [st(L, c).st, st(L, c).use]), [['add', true], ['add', true], ['diff', false], ['same', false], ['diff', false]]); assert.equal(L.length, 5);
  const c = structuredClone(a); c.set.off = [cp('い')]; assert.equal(st(E.mergeList(c, b), 'い').st, 'add', '範囲から外した字は、足す字'); const d = structuredClone(b); d.set.off = [cp('え')]; assert.equal(st(E.mergeList(a, d), 'え'), undefined, '相手の範囲にない字は見ない');
});

test('はじめの選びかた：自分で書いた字と、「直す」でない字を優先する', () => {
  const a = doc('かが'), b = doc('かが', { seed: 5 }), use = (x, y) => { const p = structuredClone(a), q = structuredClone(b); p.glyphs[K('が')] = { ...p.glyphs[K('が')], ...x }; q.glyphs[K('が')] = { ...q.glyphs[K('が')], ...y }; return st(E.mergeList(p, q), 'が').use; };
  assert.deepEqual([use({}, {}), use({ made: 'a1' }, {}), use({}, { made: 'a1' }), use({ made: 'a1' }, { made: 'a2' }), use({ flag: 1 }, {}), use({}, { flag: 1 }), use({ made: 'a1' }, { flag: 1 })], [false, true, false, false, true, false, true]);
});

test('まとめる：選んだ字だけを替え、元の作品はどちらも変えない。何も失わない', () => {
  const a = doc('あいう'), b = doc('うえお', { seed: 2 }); a.info.by = 'わたし'; b.info.by = 'べつ'; const im = { img: 'ab'.repeat(16), x: 1, y: 2, mg: 40, th: .4, blur: 1, d: 0, sm: 50 }; b.glyphs[K('え')] = { c: b.glyphs[K('え')].c, src: { kind: 'sheet', im }, m: { w: 900, x: 5 }, flag: 1 }; freeze(a); freeze(b);
  const m = E.mergeOf(a, b, cps('えう')), d = { ...a, glyphs: { ...a.glyphs, ...m.glyphs }, set: m.set, kern: m.kern }; assert.deepEqual(d.glyphs[K('え')], b.glyphs[K('え')]); assert.equal(d.glyphs[K('う')], b.glyphs[K('う')]); assert.equal(d.glyphs[K('あ')], a.glyphs[K('あ')]); assert.equal(d.glyphs[K('お')], undefined); assert.deepEqual(E.imgsOf(d), [im.img]); assert.equal(m.set, a.set, '範囲が同じなら変えない');
  const r = E.checkDoc(JSON.parse(JSON.stringify(d))); assert.equal(r.skip, 0); assert.deepEqual(r.doc.glyphs, d.glyphs); assert.equal(r.doc.info.by, 'わたし'); assert.ok(E.makeOTF(E.fontInput(r.doc)));
});

test('範囲：ない組は相手の範囲のまま足し、足した字と外した字も合わせる', () => {
  const a = doc('あ'), b = doc('アイ漢', { groups: ['hira', 'kata'], seed: 2 }); b.set.add = [cp('漢'), cp('字')]; b.set.off = [cp('ヴ'), cp('ア')]; a.set.off = [cp('ゑ'), cp('ヰ')]; b.glyphs[K('ゑ')] = hand(E, cp('ゑ'));
  const m = E.mergeOf(a, b, cps('イ漢ゑ')), L = new Set(E.charsOf(m.set)); assert.deepEqual(m.set.groups, ['hira', 'kata']); assert.deepEqual(['イ', 'ウ', '漢', 'ゑ', 'ヰ', '字', 'ヴ', 'ア'].map(c => L.has(cp(c))), [true, true, true, true, true, false, false, false]);
  const n = E.mergeOf(a, b, cps('漢')); assert.deepEqual(n.set.groups, ['hira'], '字を取り込まない組は増やさない'); assert.deepEqual(E.mergeOf(doc('あ', { groups: [] }), doc('い'), cps('い')).set.groups, ['hira']);
  const big = doc('あ'); big.set.add = Array.from({ length: 3917 }, (_, i) => 0x4e00 + i); assert.equal(E.charsOf(big.set).length, 4000); assert.equal(E.mergeOf(big, b, cps('漢')), null, '4,000 字を超える'); assert.equal(E.mergeOf(big, b, cps('イ')), null);
});

test('字間：両方の字が相手の字になる組だけ', () => {
  const a = doc('あいう'), b = doc('あいうえお', { seed: 2 }); for (const c of 'あい') b.glyphs[K(c)] = structuredClone(a.glyphs[K(c)]); const k = (x, y, v) => [cp(x), cp(y), v]; a.kern = [k('あ', 'い', -10), k('う', 'う', -20), k('い', 'う', -30)]; b.kern = [k('あ', 'い', -50), k('い', 'あ', -60), k('う', 'う', -70), k('え', 'お', -80), k('え', 'う', -90), k('い', 'え', 5), k('い', 'う', -35)]; freeze(a); freeze(b);
  const g = (m, x, y) => m.kern.find(q => q[0] === cp(x) && q[1] === cp(y))?.[2], m = E.mergeOf(a, b, cps('えお')); assert.deepEqual([g(m, 'あ', 'い'), g(m, 'い', 'あ'), g(m, 'う', 'う'), g(m, 'え', 'お'), g(m, 'え', 'う'), g(m, 'い', 'え'), m.n], [-10, -60, -20, -80, undefined, 5, 3]);
  const n = E.mergeOf(a, b, cps('えおう')); assert.deepEqual([g(n, 'う', 'う'), g(n, 'え', 'う'), g(n, 'い', 'う'), g(n, 'あ', 'い')], [-70, -90, -35, -10], '替えた字の組は、相手の値にする'); const z = E.mergeOf(a, b, cps('えお'), { kern: false }); assert.equal(z.kern, a.kern); assert.equal(z.n, 0);
  const full = { ...a, kern: Array.from({ length: E.KMAX }, (_, i) => [0x4e00 + i, 0x4e00, 1]) }; assert.equal(E.mergeOf(full, b, cps('えお')).kern.length, E.KMAX);
});

test('元の字から作った字：元の字が違えば、作り直しの候補になる', () => {
  const ka = hand(E, cp('か')), kb = hand(E, cp('か'), { seed: 7 }), mk = E.plainMark('dk', 50), a = E.newDoc('a', ['hira']), b = E.newDoc('b', ['hira']); a.glyphs[K('か')] = ka; b.glyphs[K('か')] = kb; b.glyphs[K('が')] = { ...E.makeKana('dk', kb, mk), made: E.printOf(kb) };
  const got = t => { const m = E.mergeOf(a, b, cps(t)); return E.kanaList({ ...a, glyphs: { ...a.glyphs, ...m.glyphs }, set: m.set }).find(q => q.cp === cp('が')).st; }; assert.equal(got('が'), 'old'); assert.equal(got('かが'), 'made');
});

test('用紙の記録：番号の重なるものは残し、上限を守る', () => {
  const s = (id, c) => ({ id, kind: 0, chars: [cp(c)], made: 1 }), a = { sheets: [s(300, 'あ'), s(301, 'い')] }, b = { sheets: [s(301, 'う'), s(302, 'え')] }; assert.deepEqual(E.sheetsWith(a, b).map(q => [q.id, E.chr(q.chars[0])]), [[302, 'え'], [300, 'あ'], [301, 'い']]); assert.equal(E.sheetsWith(a, { sheets: [s(300, 'お')] }), a.sheets);
  const many = { sheets: Array.from({ length: E.LIM.sheets }, (_, i) => s(1000 + i, 'あ')) }; assert.deepEqual(E.sheetsWith(many, b), many.sheets);
});
test('漢字：足した字どうしは 1 字ずつ、相手に組があれば組ごと入る。今の作品で足した漢字は消えない', () => {
  const a = doc('あ漢'), b = doc('字漢'); a.set.add = [cp('漢'), cp('犇')]; b.set.add = cps('字漢'); assert.deepEqual(E.mergeOf(a, b, cps('字')).set, { groups: ['hira'], add: cps('漢犇字'), off: [] });
  const c = doc('字', { groups: ['hira', 'joyo'] }); c.set.off = cps('漢亜'); const m = E.mergeOf(a, c, cps('字')), L = new Set(E.charsOf(m.set)); assert.deepEqual(m.set.groups, ['hira', 'joyo']); assert.deepEqual([...'漢犇字哀亜'].map(x => L.has(cp(x))), [true, true, true, true, false]); assert.equal(L.size, E.charsOf(m.set).length);
});
