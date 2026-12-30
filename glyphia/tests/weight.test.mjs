// 太さ違い
import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './load.mjs';
import { hand, handDoc } from './hand.mjs';
import { readFont } from './readfont.mjs';
const cp = c => c.codePointAt(0), all = E.GROUPS.flatMap(g => g.cps), area = cs => cs.reduce((s, c) => s + E.polyArea(E.flatten(c)), 0), outs = cs => cs.filter(c => E.polyArea(E.flatten(c)) > 0).length, line = (w, ...p) => ({ w, sm: 0, p: p.flatMap((v, i) => i % 2 ? [v, .5] : [v]) });

/* x = 500 での縦の太さ */
const thick = cs => { const Y = []; for (const c of cs) { const P = E.flatten(c, .1); P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if ((a.x <= 500) !== (b.x <= 500)) Y.push(a.y + (b.y - a.y) * (500 - a.x) / (b.x - a.x)); }); } return Math.max(...Y) - Math.min(...Y); };
test('線の太さが、決めた割合になる。点の数と向きは変わらない', () => {
  for (const w of [30, 60, 100]) for (const k of [.5, .7, .9, 1.15, 1.45, 1.7]) { const c = E.inkShape([line(w, 150, 400, 850, 420)]), r = E.weighC(c, k), t = thick(r) / thick(c); assert.ok(Math.abs(t - k) < .04 * k + 1.2 / w, `${w} × ${k} → ${t}`); assert.equal(E.countPts(r), E.countPts(c)); assert.deepEqual(E.cleanOf(r).fixes, []); const a = E.boundsOf(c), b = E.boundsOf(r); assert.ok(Math.abs((a[1] + a[3]) - (b[1] + b[3])) <= 3, '真ん中は動かない'); }
  const c = E.inkShape([line(60, 100, 100, 900, 900)]); assert.equal(E.weighC(c, 1), c); assert.deepEqual(E.weighC([], .7), []);
});

test('いろいろな字：細くしても線が切れず、太くしても裏返らない', () => {
  let n = 0, off = 0; const apart = { .5: 0, .7: 0 }; for (const c of all.filter((_, i) => i % 3 === 0)) { const s = E.cleanOf(hand(E, c, { w: 30 + c % 5 * 15, seed: c % 7 }).c).c, t0 = E.strokeW(s); for (const k of [.5, .7, 1.45, 1.7]) { const r = E.weighC(s, k), z = E.cleanOf(r).c, t = E.strokeW(z) / t0; n++; if (Math.abs(t / k - 1) > .15) off++; assert.ok(k < 1 ? t > k * .85 && t < 1 : t > 1 && t < k * 1.2, `${E.chr(c)} ${k} → ${t}`); if (k < 1) { if (outs(z) !== outs(s)) apart[k]++; } else assert.ok(outs(z) <= outs(s)); assert.ok(k < 1 ? area(z) < area(s) : area(z) > area(s)); assert.ok(z.every(q => q.length >= 2 && q.every(p => Number.isInteger(p.x) && Number.isInteger(p.y)))); } }
  /* 端がわずかに触れているだけの線は、細くすると離れる。それより多く分かれるのは、線が切れている */
  assert.ok(apart[.7] <= 2 && apart[.5] <= 5, JSON.stringify(apart)); assert.ok(off < n * .1, `割合から 15% より外れたもの ${off} / ${n}`);
});

test('太くしても、せまいすき間は 4 割残す。穴はつぶれない', () => {
  const two = E.inkShape([line(60, 200, 400, 800, 400), line(60, 200, 490, 800, 490)]), r = E.weighC(two, 1.7); assert.equal(outs(E.cleanOf(r).c), 2); const b = r.map(c => E.boundsOf([c])).sort((x, y) => x[1] - y[1]); assert.ok(b[1][1] - b[0][3] >= 30 * .4 - 2, String(b[1][1] - b[0][3]));
  const ring = []; for (let i = 0; i <= 24; i++) ring.push(500 + 45 * Math.cos(i * Math.PI / 12), 400 + 45 * Math.sin(i * Math.PI / 12)); const o = E.inkShape([line(50, ...ring)]); assert.equal(o.length, 2); const f = E.cleanOf(E.weighC(o, 1.7)).c; assert.equal(f.length, 2, '穴が残る'); const h = f.find(c => E.polyArea(E.flatten(c)) < 0), h0 = o.find(c => E.polyArea(E.flatten(c)) < 0), W = c => { const b = E.boundsOf([c]); return b[2] - b[0]; }; assert.ok(W(h) >= W(h0) * .38);
});

test('フォントの名前と印：Light と Bold が、同じ名前の仲間になる', () => {
  const d = handDoc(E, [cp('あ'), cp('A')]); d.info = { ...d.info, family: '手書き', ascii: 'Tegaki Test' }; const F = w => readFont(E.makeOTF(E.fontInput(d, { now: 0, ...(w ? { w } : {}) }))), r = F(''), l = F('l'), b = F('b'); for (const x of [r, l, b]) assert.deepEqual(x.bad, []);
  assert.deepEqual([r.names.en1, r.names.en2, r.names.en4, r.names.en6, r.names.en16, r.wt, r.sel, r.mac], ['Tegaki Test', 'Regular', 'Tegaki Test', 'TegakiTest-Regular', undefined, 400, 0x40, 0]); assert.deepEqual([l.names.en1, l.names.en2, l.names.en4, l.names.en6, l.names.en16, l.names.en17, l.wt, l.sel, l.mac, l.ps], ['Tegaki Test Light', 'Regular', 'Tegaki Test Light', 'TegakiTest-Light', 'Tegaki Test', 'Light', 300, 0x40, 0, 'TegakiTest-Light']); assert.deepEqual([b.names.en1, b.names.en2, b.names.en4, b.names.en6, b.names.en16, b.wt, b.sel, b.mac, b.ps], ['Tegaki Test', 'Bold', 'Tegaki Test Bold', 'TegakiTest-Bold', undefined, 700, 0x20, 1, 'TegakiTest-Bold']); assert.deepEqual([l.names.ja1, l.names.ja16, b.names.ja1, b.names.ja4], ['手書き Light', '手書き', '手書き', '手書き Bold']);
  d.info = { ...d.info, family: 'あ'.repeat(31), ascii: 'A'.repeat(27) }; const m = F('l'); assert.ok(m.names.en1.length <= 31 && m.names.ja1.length <= 31); assert.equal(m.names.en16, 'A'.repeat(27));
});

test('作品の設定：はじめの値なら持たない。前の版の作品の印は変わらない', () => {
  const d = handDoc(E, [cp('あ')]), ck = wt => E.checkDoc({ ...JSON.parse(JSON.stringify(d)), wt }).doc.wt; assert.deepEqual([ck(undefined), ck({ l: 70, b: 145 }), ck({ l: 60 }), ck({ l: 5, b: 999 }), ck('x')], [undefined, undefined, { l: 60, b: 145 }, { l: 50, b: 170 }, undefined]); assert.deepEqual(E.wtOf({}), { l: 70, b: 145 });
  const f = E.fontInput(d, { now: 0 }), { ver, ...names } = f.names; void ver; assert.equal(E.fontMark(d), E.digest(JSON.stringify([f.glyphs, f.kern, names]))); assert.ok(!('style' in names)); assert.notEqual(E.fontMark({ ...d, wt: { l: 60, b: 145 } }), E.fontMark(d)); assert.deepEqual(E.checkDoc({ ...d, test: { ...d.test, wt: 'b' } }).doc.test.wt, 'b'); assert.equal('wt' in E.checkDoc({ ...d, test: { ...d.test, wt: 'zz' } }).doc.test, false);
});
