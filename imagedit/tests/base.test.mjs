// 今までの形式（可逆の CR3・CR2・PEF・JPEG の撮影情報）の、展開した値と速さが、C-RAW を足す前の版と変わらないか。
// `node --test imagedit/tests/base.test.mjs`。実物でも比べるときは PHOTOS=(フォルダかファイル。; で並べる) を付ける
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { worker, PHOTOS, bytes } from './lib.mjs';
import { makeCr3 } from './cr3file.mjs';
import { makeCr2, makePef } from './rawfile.mjs';

const now = worker(), old = worker(true), buf = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.length);
const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 64, 0, 96, ...Array(120).fill(0));
const noise = Float32Array.from({ length: 4096 }, (_, i) => (Math.imul(i + 7, 0x9e3779b9) >>> 0) / 2 ** 32 - .5);
const scene = (x0, y0, dark) => (x, y) => (x < x0 || y < y0 ? dark + (x * 7 + y * 13) % 5 - 2 : Math.max(0, Math.min(16383, Math.round(dark + 2500 * (1 + Math.sin(x / 40) * Math.cos(y / 30)) + 70 * noise[x * 31 + y * 17 & 4095]))));
const open = (X, b, cr3) => (cr3 ? X.developCr3(b, X.readCr3(b)) : X.decodeRaw(b, ''));
function same(name, a, b) {
  assert.ok(a.cfaData.length === b.cfaData.length && Buffer.compare(Buffer.from(a.cfaData.buffer), Buffer.from(b.cfaData.buffer)) === 0, name + '：展開した値');
  assert.deepEqual(JSON.stringify({ ...a, cfaData: 0 }), JSON.stringify({ ...b, cfaData: 0 }), name + '：大きさ・黒・白・色・撮影情報');
}
const W = 360, H = 220, crop = [40, 12, 351, 211], raw = scene(40, 12, 2048);
const made = {
  '可逆の CR3': [makeCr3({ W, H, crop, raw, jpeg }), true], '可逆の CR3（タイル 2 枚）': [makeCr3({ W, H, tile: 180, crop, raw, jpeg }), true], '可逆の CR3（縦・BGGR）': [makeCr3({ W, H, crop, raw, jpeg, layout: 3, orientation: 6 }), true],
  'CR2': [makeCr2({ W, H, crop, raw }), false], 'CR2（3 つの帯）': [makeCr2({ W, H, crop, raw, slices: [2, 100, 160] }), false], 'PEF': [makePef({ W, H, raw: scene(0, 0, 512) }), false]
};
for (const [name, [u, cr3]] of Object.entries(made)) test('中で作った ' + name, () => {
  const b = buf(u), a = open(now, b, cr3); same(name, a, open(old, b, cr3));
  // 作った側の値にも戻る（作り方の間違いで、両方が同じように違うのを見逃さないため）
  const f = name === 'PEF' ? scene(0, 0, 512) : raw, [x0, y0] = name === 'PEF' ? [0, 0] : crop;
  if (name !== 'PEF') assert.deepEqual([a.width, a.height], [312, 200]);
  if (!name.includes('BGGR')) for (let y = 0; y < a.height; y += 3) for (let x = 0; x < a.width; x++) assert.equal(a.cfaData[y * a.width + x], f(x + (name === 'PEF' ? W - a.width : x0), y + (name === 'PEF' ? H - a.height : y0)), `${name} (${x}, ${y})`);
});

for (const f of PHOTOS.filter(f => !/jpe?g$/i.test(f))) test('実物 ' + path.basename(f), t => {
  const b = bytes(f), cr3 = /cr3$/i.test(f); let ref; try { ref = open(old, b, cr3); } catch (e) { if (/C-RAW/.test(e.message)) return t.skip('前の版では開けない C-RAW'); throw e; }
  same(path.basename(f), open(now, b, cr3), ref);
  // 速さは、交互に測って、いちばん速かった回どうしで比べる（ほかの仕事で遅れた回を除くため）
  const best = [Infinity, Infinity]; for (let i = 0; i < 4; i++) for (const k of i & 1 ? [1, 0] : [0, 1]) { const t0 = performance.now(); open([old, now][k], b, cr3); best[k] = Math.min(best[k], performance.now() - t0); }
  console.log(`${path.basename(f)}  ${ref.width}×${ref.height}  前 ${Math.round(best[0])} ms → 今 ${Math.round(best[1])} ms`); assert.ok(best[1] < best[0] * 1.3 + 30, '遅くなった ' + best);
});
