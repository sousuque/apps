// PSD の読み取りの単体テスト。公開された仕様のとおりに小さなファイルを組み立てて、いろいろな色の形式・深さ・圧縮と、壊れたファイルを確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './util.mjs';
import { be, cat, make, val } from './psdmake.mjs';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hexToRgb = h => { const n = parseInt(h.slice(1), 16); return { r: n >> 16, g: n >> 8 & 255, b: n & 255 }; };
const names = ['PSD_BROKEN', 'PsdBin', 'psdDesc', 'psdValue', 'psdEngine', 'PSD_MODES', 'PSB_BIG', 'readPsd', 'psdBlocks', 'psdPlane', 'inflateSome', 'psdSize', 'psdChannel', 'psdColors', 'psdTree', 'PRINT', 'PR_Q', 'printXYZ', 'PR_WHITE', 'PR_BLACK', 'printRel', 'srgbLin', 'srgbEnc', 'cmykRgb', 'CMYK_BACK', 'cmykBack', 'cmykToRgba', 'psdRgba', 'packBits', 'PsdOut', 'F_', 'engineOut'];
const M = load(names, { clamp, hexToRgb, offload: async (f, n, a) => f[0](...a) });

test('8・16・32 ビット、4 とおりの圧縮、PSD と PSB の画素を、正しく読む', async () => {
  for (const depth of [8, 16, 32]) for (const comp of [0, 1, 2, 3]) for (const big of [false, true]) {
    if (depth === 32 && comp === 1) continue; const D = M.readPsd(make({ depth, comp, big, val }));
    assert.equal(D.layers.length, 1); assert.equal(D.layers[0].name, 'Layer 1'); const p = await M.psdChannel(D, D.layers[0], 1);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) { const t = val(1, x, y), want = depth === 32 ? M.srgbEnc(t) * 255 : t * 255; assert.ok(Math.abs(p[y * 7 + x] - want) <= 1, `${depth} ビット 圧縮 ${comp} PSB ${big} (${x}, ${y}) ${p[y * 7 + x]} ${want}`); }
  }
});
test('グレー・CMYK・Lab を、画面の色に直す', async () => {
  const one = async (mode, v) => { const D = M.readPsd(make({ mode, val: c => v[c] / 255 })), l = D.layers[0], P = []; for (let i = 0; i < M.psdColors(D); i++) P.push(await M.psdChannel(D, l, i)); return [...(await M.psdRgba(D, P, null, 35)).slice(0, 4)]; };
  assert.deepEqual(await one(1, [90]), [90, 90, 90, 255]);
  // PSD の CMYK は、0 が 100% のインク
  const w = await one(4, [255, 255, 255, 255]), r = await one(4, [255, 0, 0, 255]), k = await one(4, [255, 255, 255, 0]); assert.ok(w.every(v => v === 255), String(w)); assert.ok(r[0] > 210 && r[1] < 40 && r[2] < 50, String(r)); assert.ok(k.slice(0, 3).every(v => v < 45), String(k));
  const lab = await one(9, [Math.round(53.24 * 2.55), 128 + 80, 128 + 67]); assert.ok(lab[0] > 245 && lab[1] < 30 && lab[2] < 30, '赤 ' + lab);
});
test('グループの入れ子と、日本語の名前', () => {
  const sect = t => [['lsct', be(t, 4)]], D = M.readPsd(make({ val, names: ['a', 'end', 'b', 'end2', 'c', 'G2', 'G1'], extra: [[], sect(3), [], sect(3), [], sect(1), sect(2)] })), show = k => k.map(x => x.l.name + (x.kids ? `(${show(x.kids)})` : '')).join(' '); assert.equal(show(M.psdTree(D)), 'a G1(b G2(c))');
});
test('途中で切れたファイルと、でたらめに変えたファイルで、止まらずに理由を返す', async () => {
  const src = make({ val, names: ['a', 'b', 'c'], comp: 1, extra: [[['lfx2', cat(be(0, 4), be(16, 4), be(1, 4), be(0, 2), be(0, 4), 'null', be(0, 4))]]] }); let seed = 7; const rnd = n => (seed = seed * 48271 % 2147483647) % n; let ok = 0, ng = 0;
  const run = async b => { const t = process.cpuUsage(); try { const D = M.readPsd(b); for (const l of D.layers) { if ((l.r - l.l) * (l.b - l.t) > 1e6) continue; for (const c of l.ch) await M.psdChannel(D, l, c.id); } M.psdTree(D); ok++; } catch (e) { assert.ok(e instanceof Error && e.message && !/undefined|not a function|Cannot read/.test(e.message), e.stack); ng++; } assert.ok(process.cpuUsage(t).user / 1000 < 3000, '時間がかかりすぎます'); };
  for (let n = 0; n < src.length; n += 5) await run(src.slice(0, n));
  for (let i = 0; i < 1500; i++) { const b = src.slice(); for (let k = 0; k < 1 + rnd(4); k++) b[rnd(b.length)] = rnd(256); await run(b); }
  assert.ok(ok > 100 && ng > 100, `${ok} ${ng}`); assert.throws(() => M.readPsd(new Uint8Array(100)), /PSD ファイルではありません/);
});
test('EngineData と RLE を、書いて読み戻すと同じになる', async () => {
  const o = { Text: '日本語 (丸かっこ) \\ と\r改行', N: 3, F: new Number(.5), B: true, L: [new Number(1), new Number(-.25)], D: { S: 'x', A: [{ K: 1 }, { K: 2 }] } }, r = M.psdEngine(M.engineOut(o)); assert.deepEqual(r, { Text: o.Text, N: 3, F: .5, B: true, L: [1, -.25], D: { S: 'x', A: [{ K: 1 }, { K: 2 }] } });
  for (const [w, h] of [[1, 1], [300, 3], [129, 7], [2, 40]]) { const d = Uint8Array.from({ length: w * h }, (_, i) => i % 11 < 6 ? 9 : i * 37 & 255), b = M.packBits(d, w, h); assert.deepEqual(await M.psdPlane(b.subarray(2), 1, w, h, 8, false), d); }
});
