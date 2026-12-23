import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const M = load(['10-glyphs.js', '20-model.js', '40-layout.js', '50-render.js'], 'GLYPHS,newScore,writeNotes,demoScore,layoutScore,pageSVG,fileSVG,writePDF,attrs,buildIndex,xAt,locate,makeTuplet,INST,TEMPLATES,setBarAttr,setTimeSig,addSpan,LAYOUT0,PPQ');
const text = L => JSON.stringify(L.pages.map(p => p.items.map(i => i.ops)));
const finite = L => { const s = text(L); assert.ok(!/null|NaN/.test(s.replace(/"[^"]*"/g, '')), '数でない値'); };

test('見本：全音符に位置があり、ページに収まる', () => {
  const S = M.demoScore(), L = M.layoutScore(S); finite(L); assert.equal(L.pages.length, 1);
  for (const id of M.buildIndex(S).map.keys()) { const b = L.ev.get(id); assert.ok(b, 'id ' + id); assert.ok(b.box[0] > 10 && b.box[2] < 200, JSON.stringify(b.box)); }
  for (const s of L.sys) { if (s.i < L.sys.length - 1) assert.ok(Math.abs(s.x1 - 195) < .1, '右端 ' + s.x1); assert.ok(s.bot < 297 - 10); }
  assert.ok(M.pageSVG(L.pages[0], 'mincho').includes('data-e'));
});
test('組段の中で音符は左から右へ進み、柱の間が空く', () => {
  const S = M.newScore({ insts: ['flute'], bars: 4 }); M.writeNotes(S, 0, 0, 0, 0, 'c#5/16 d#5/16 e#5/16 f#5/16 g5/8. a5/16 b5/4 c5/4 | c5+d5+e5/8 f5/8 g5/2.'); const L = M.layoutScore(S); finite(L);
  for (const s of L.sys) { let p = 0; for (const b of s.bars) for (const c of b.cols) { assert.ok(c.x > p + 2, `${c.x} ${p}`); p = c.x; } }
});
test('すべての楽器・調・音部記号で組める', () => {
  for (const id in M.INST) for (const key of [-7, 0, 5]) { const S = M.newScore({ insts: [id], bars: 3, key }); M.writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/8 e5/8 f5/2'); finite(M.layoutScore(S)); finite(M.layoutScore(S, { concert: true })); }
  for (const [n, insts] of M.TEMPLATES) finite(M.layoutScore(M.newScore({ insts, title: n }), { scroll: true }));
});
test('反復・調や拍子の変更・連符・線・歌詞・コードを含めて組める。段は重ならない', () => {
  const S = M.newScore({ insts: ['voice', 'clarinet', 'piano'], bars: 40, key: 2, title: 'テスト' }), ids = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4 e5/4 f5/4 | c7/1 | a3/1~ | a3/1');
  M.writeNotes(S, 0, 0, 1, 0, 'c4/2 d4/2'); const E = i => M.buildIndex(S).map.get(ids[i]).e; Object.assign(E(0), { ly: [{ t: 'さ', h: 1 }, { t: 'long' }], ch: 'F#m7b5/A', dy: 'sfz', ar: ['stacc', 'accent', 'fermata', 'trill', 'arpeggio', 'breath'], tx: 'dolce' });
  M.addSpan(S, 'slur', ids); M.addSpan(S, 'cresc', ids.slice(0, 4)); M.makeTuplet(S, ids[1], 3); Object.assign(S.measures[1], { rs: true, reh: 'B', mark: 'segno' }); Object.assign(S.measures[2], { vo: [1], re: 2 }); S.measures[3].vo = [2]; S.measures[5].jump = 'dscoda';
  M.setBarAttr(S, 6, 'key', -3); M.setTimeSig(S, 10, { n: 6, d: 8 }); S.measures[12].st[S.parts[2].id][0].clef = 'F'; S.measures[8].brk = 'page';
  const L = M.layoutScore(S); finite(L); assert.ok(L.pages.length >= 2);
  for (const p of L.pages.keys()) { const q = L.sys.filter(s => s.page === p); q.forEach((s, i) => { if (i) assert.ok(s.top >= q[i - 1].bot - .01, '組段の重なり'); s.ys.forEach((y, k) => k && assert.ok(y - s.ys[k - 1] >= 10 * L.sp)); }); }
  finite(M.layoutScore(S, { parts: [1] })); assert.equal(M.layoutScore(S, { parts: [1] }).F.length, 1);
});
test('点から場所を求められる', () => {
  const S = M.demoScore(), L = M.layoutScore(S), id = [...M.buildIndex(S).map.keys()][0], b = L.ev.get(id), h = b.heads[0].box, q = M.locate(L, 0, (h[0] + h[2]) / 2, (h[1] + h[3]) / 2);
  assert.equal(q.mi, 0); assert.equal(q.w.p, 36); assert.ok(Math.abs(M.xAt(L, 0, 0).x - b.x) < .01);
});
test('PDF の形が正しい', async () => {
  const S = M.newScore({ insts: ['violin'], bars: 60, title: '' }); S.parts[0].name = ''; S.layout.nums = 0; S.measures[0].tempo = undefined; const L = M.layoutScore(S); for (const p of L.pages) for (const i of p.items) i.ops = i.ops.filter(o => o[0] !== 't');
  const u = Buffer.from(await (await M.writePDF(L.pages.map(pg => ({ pg, fam: 'mincho' })), '題')).arrayBuffer()), s = u.toString('latin1'); assert.ok(s.startsWith('%PDF-1.5')); const x = +/startxref\n(\d+)/.exec(s)[1]; assert.equal(s.slice(x, x + 4), 'xref');
  for (const m of s.slice(x).matchAll(/^(\d{10}) 00000 n/gm)) assert.match(s.slice(+m[1], +m[1] + 12), /^\d+ 0 obj/);
});
test('大きな楽譜でも速い（10 パート 100 小節）', () => {
  const S = M.newScore({ insts: Array(10).fill('violin'), bars: 100 }); for (let p = 0; p < 10; p++) M.writeNotes(S, p, 0, 0, 0, Array(100).fill('c5/8 d5/8 e5/8 f5/8 g5/4 a5/4').join('|'));
  M.layoutScore(S); const t = performance.now(); M.layoutScore(S); const d = performance.now() - t; console.log('組版 ' + d.toFixed(0) + 'ms'); assert.ok(d < 1500);
});
