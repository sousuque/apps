// C-RAW（ウェーブレットを使う非可逆の CR3）の展開。`node --test imagedit/tests/craw.test.mjs`
// 実物も調べるときは PHOTOS=(フォルダかファイル) を付ける（リポジトリには入れない）
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { worker, PHOTOS, bytes } from './lib.mjs';
import { makeCr3, encodeBand, encodeTable, stepOf, CRAW_V2 } from './cr3file.mjs';

const X = worker(), buf = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.length), rnd = seed => () => (seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 2 ** 32;
const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 64, 0, 96, ...Array(120).fill(0)), ONE = Array(10).fill(4);

test('細かさの帯が、元の値に戻る', () => {
  const r = rnd(9), pics = {
    '雑音': () => Math.floor(r() * 4000) - 2000, 'すべて 0': () => 0, 'まばら': () => (r() < .03 ? Math.floor(r() * 9) - 4 : 0), '小さい値': () => Math.floor(r() * 3) - 1, '急に大きい': () => (r() < .01 ? (r() < .5 ? -1 : 1) * 60000 : 0),
    '行の最後だけ': (x, y, w) => (x === w - 1 && y & 1 ? 3 : 0), '最後の 1 つ手前': (x, y, w) => (x === w - 2 && y % 3 ? -2 : 0), 'まとまり': (x, y) => (Math.floor(x / 9) + Math.floor(y / 4) & 1 ? Math.floor(r() * 40) - 20 : 0), '長い続き': (x, y) => (y === 7 && x === 1200 ? 5 : 0)
  };
  for (const [name, f] of Object.entries(pics)) for (const [w, h] of [[97, 41], [2, 2], [3, 9], [300, 6], [1500, 9]]) {
    const v = new Int32Array(w * h).map((_, i) => f(i % w, Math.floor(i / w), w)), e = encodeBand((x, y) => v[y * w + x], w, h), u = new Uint8Array(e.length + 16); u.set(e);
    const out = new Int32Array(w * h * 4), q = X.crxBand(u, 0, e.length, w, h, out, 0, w * 2, 3); assert.equal(q, e.length, `${name} ${w}×${h} 読んだ長さ`);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) assert.equal(out[y * w * 2 + x * 2], v[y * w + x] * 3, `${name} ${w}×${h} (${x}, ${y})`);
  }
});

test('量子化の幅', () => { for (let q = 0; q < 80; q++) assert.equal(X.crxStep(q), stepOf(q), '番号 ' + q); assert.deepEqual([4, 16, 22, 26, 32].map(X.crxStep), [1, 4, 8, 12, 25]); });

const r0 = rnd(3), noise = Float32Array.from({ length: 4096 }, () => r0() - .5);
const scene = (x, y) => Math.max(0, Math.min(16383, Math.round(5000 + 4500 * Math.sin(x / 19) * Math.cos(y / 13) + noise[(x * 31 + y * 17) & 4095] * (x > 90 && x < 200 ? 3000 : 6))));
test('新しい記録方式の、量子化の表が元に戻る', () => {
  const r = rnd(21), pics = { '同じ値': () => 30, '実物に近い': (x, y) => [26, 30, 33][Math.floor(x / 7 + y / 5) % 3], '雑音': () => 10 + Math.floor(r() * 50), '大きく跳ぶ': (x, y) => (x + y & 3 ? 20 : 78) };
  for (const [name, f] of Object.entries(pics)) for (const [w, h] of [[1, 1], [2, 3], [33, 20], [387, 40]]) {
    const v = Int32Array.from({ length: w * h }, (_, i) => f(i % w, Math.floor(i / w))), e = encodeTable((x, y) => v[y * w + x], w, h), q = X.crxTable(e, 0, e.length, w, h);
    assert.ok(q, `${name} ${w}×${h} 長さ`); assert.deepEqual([...q], [...v], `${name} ${w}×${h}`); assert.equal(X.crxTable(e, 0, e.length + 1, w, h), null, '長さが違えば使わない');
  }
});

const decode = o => { const b = buf(makeCr3({ raw: scene, jpeg, ...o })); return X.decodeCrx(new Uint8Array(b), X.readCr3(b).raw).raw; };
const diff = (a, W, f = scene) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - f(i % W, Math.floor(i / W)))); return m; };

test('量子化しなければ、タイルの継ぎ目も端も、元の値とまったく同じになる', () => {
  // 幅は、タイルの幅を 8 で割った余りがいろいろになるように。140 = 面で 70、132 = 66、148 = 74、150 = 75（奇数）
  for (const [W, H, tile] of [[256, 120, 256], [256, 122, 128], [264, 126, 132], [280, 124, 140], [440, 82, 148], [516, 130, 260], [300, 98, 150], [402, 96, 134], [400, 70, 100]]) for (const levels of [1, 2, 3]) for (const layout of [0, 3]) assert.equal(diff(decode({ W, H, tile, levels, layout, qs: ONE }), W), 0, `${W}×${H} タイル ${tile} 段 ${levels} 並び ${layout}`);
});

test('量子化しても、ずれは幅に見合う小ささで、継ぎ目だけ大きくならない', () => {
  const W = 528, H = 200, a = decode({ W, H, tile: 264, levels: 3 }); let all = 0, seam = 0, m = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.abs(a[y * W + x] - scene(x, y)); all += d; m = Math.max(m, d); if (x >= 260 && x < 268) seam += d; }
  all /= W * H; seam /= H * 8; assert.ok(m < 40 && all < 6 && seam < all * 1.6 + 1, JSON.stringify({ m, all, seam }));
});

test('新しい記録方式：量子化しなければ元の値と同じ、すれば幅に見合うずれ', () => {
  for (const [W, H] of [[256, 120], [264, 126], [300, 98], [402, 70]]) for (const levels of [1, 2, 3]) assert.equal(diff(decode({ W, H, levels, codec: 0x200, rate: Array(10).fill([0, 1]) }), W), 0, `${W}×${H} 段 ${levels}`);
  // 番号が場所で大きく変わる表。掛ける場所を 1 つでも間違えると、ずれが何倍にもなる
  const W = 520, H = 240, qp = (x, y) => (Math.floor(x / 3) + Math.floor(y / 9) & 1 ? 14 : 44), a = decode({ W, H, levels: 3, codec: 0x200, qp, rate: CRAW_V2 }), fine = [0, 0], rough = [0, 0];
  for (let y = 40; y < H - 40; y++) for (let x = 48; x < W - 48; x++) { const px = Math.floor(x / 16), py = Math.floor(y / 4), t = [-1, 0, 1].flatMap(i => [-4, -2, 0, 2, 4].map(j => qp(px + i, py + j))), k = t.every(v => v === 14) ? fine : t.every(v => v === 44) ? rough : null; if (k) { k[0]++; k[1] += Math.abs(a[y * W + x] - scene(x, y)); } }
  const f = fine[1] / fine[0], g = rough[1] / rough[0]; assert.ok(fine[0] > 500 && rough[0] > 500 && f < 3 && g > f * 4 && g < 60, JSON.stringify({ fine, rough, f, g }));
});

test('新しい機種の黒レベル：左のほうの別の値や、右端の光のもれに引かれない', () => {
  const W = 512, H = 160, crop = [168, 12, 511, 155], raw = (x, y) => (x < 60 ? 465 + (x & 3) : x < 146 ? 510 + (x * 7 + y * 3) % 5 : x < 160 ? 900 + (y & 1) * 900 : y < 12 ? 512 : 512 + scene(x, y) / 2), b = buf(makeCr3({ W, H, crop, raw, jpeg, levels: 3, codec: 0x200, rate: Array(10).fill([0, 1]), model: 'Canon EOS R50' }));
  assert.ok(X.developCr3(b, X.readCr3(b)).black.every(v => Math.abs(v - 512) < .6), String(X.developCr3(b, X.readCr3(b)).black));
});

test('白とび・黒つぶれでも、0〜16383 をはみ出さず、折り返さない', () => {
  const f = (x, y) => ((Math.floor(x / 14) + Math.floor(y / 10)) & 1 ? 16383 : 0), W = 256, a = decode({ W, H: 120, tile: 128, levels: 3, raw: f }); assert.ok(diff(a, W, f) < 60, String(diff(a, W, f)));
});

test('CR3 → 現像に渡す値', () => {
  const W = 256, H = 120, crop = [40, 12, 247, 115], raw = (x, y) => (x < 40 || y < 12 ? 2048 + ((x * 7 + y * 13) % 5) - 2 : scene(x, y)), b = buf(makeCr3({ W, H, tile: 128, crop, raw, jpeg, levels: 3, qs: ONE, model: 'Canon EOS R' })), d = X.developCr3(b, X.readCr3(b));
  assert.deepEqual([d.width, d.height, d.bps, d.known, ...d.cfa], [208, 104, 14, true, 0, 1, 1, 2]); assert.ok(d.black.every(v => Math.abs(v - 2048) < 1), '黒レベル ' + d.black); assert.deepEqual([...d.wb].map(v => +v.toFixed(4)), [1.9531, 1, 1.5625]);
  for (let y = 0; y < 104; y++) for (let x = 0; x < 208; x++) assert.equal(d.cfaData[y * 208 + x], raw(x + 40, y + 12));
});

for (const [name, o] of [['', { tile: 128 }], ['（新しい記録方式）', { codec: 0x200, qp: (x, y) => 26 + (x + y) % 9 }]]) test('壊れたファイルは、崩れた絵を出さずに理由を出し、止まらない' + name, () => {
  const u = makeCr3({ W: 256, H: 128, raw: scene, jpeg, levels: 3, model: 'Canon EOS R', ...o }), t = X.readCr3(buf(u)).raw, r = rnd(11), slow = []; let caught = 0; const N = 400;
  const head = new DataView(buf(u)).getUint32(t.cmp + 28);
  for (let i = 0; i < N; i++) {
    const c = u.slice(), at = t.off + (i % 4 ? head + Math.floor(r() * (t.size - head - 40)) : Math.floor(r() * head)), n = [1, 4, 40, 600][i & 3]; for (let j = 0; j < n && at + j < t.off + t.size; j++) c[at + j] = i % 3 ? Math.floor(r() * 256) : i % 2 ? 0 : 255;
    const t0 = performance.now(); try { const b = buf(c); X.developCr3(b, X.readCr3(b)); } catch (e) { caught++; assert.match(e.message, /C-RAW$/, e.stack); } slow.push(performance.now() - t0);
  }
  // 値の下の桁だけが変わったときは、長さが合うので開く（小さな傷ですむ）。ほとんどは見つかる
  assert.ok(caught > N * .75, '見つけた数 ' + caught); assert.ok(Math.max(...slow) < 1500, '遅い ' + Math.max(...slow));
  for (const cut of [t.off + t.size - 1, t.off + head + 900, t.off + 30]) { const b = buf(u.subarray(0, cut)), q = X.readCr3(b); assert.equal(q.raw, null); assert.throws(() => X.developCr3(b, q), /RAW の入っていない/); }
  // 本体の長さの記録だけが残って、中身が 0 で埋まっている（コピーの失敗など）
  const z = u.slice(); z.fill(0, t.off + head + 3000, t.off + t.size); assert.throws(() => { const b = buf(z); X.developCr3(b, X.readCr3(b)); }, /C-RAW$/);
});

for (const f of PHOTOS.filter(f => /cr3$/i.test(f))) test('実物 ' + path.basename(f), t => {
  const b = bytes(f), r = X.readCr3(b); if (!(new Uint8Array(b)[r.raw.cmp + 26] & 15)) return t.skip('C-RAW ではない');
  const t0 = performance.now(), d = X.developCr3(b, r), ms = performance.now() - t0, a = d.cfaData, { width: w, height: h } = d; if (r.best) assert.deepEqual([w, h], [r.best.w, r.best.h]);
  assert.ok(Math.max(...d.black) - Math.min(...d.black) < 1.5, '黒レベルが色でそろう ' + d.black);
  // となりの同じ色とのなめらかさを、列ごとに見る。タイルの継ぎ目と左右の端が、まわりより荒くない
  const dv = new DataView(b), tile = dv.getUint32(r.raw.cmp + 16), W = dv.getUint32(r.raw.cmp + 8), left = dv.getUint16(r.raw.iad + 20), col = x => { let s = 0; for (let y = 0; y < h; y += 2) s += Math.abs(2 * a[y * w + x] - a[y * w + x - 2] - a[y * w + x + 2]); return s * 2 / h; };
  const near = (at, xs) => { const q = xs.map(col), m = Array.from({ length: 120 }, (_, i) => col(Math.max(2, Math.min(w - 3, at - 60 + i)))).sort((x, y) => x - y); return Math.max(...q) / m[60]; };
  for (let x = tile - left; x < w && tile < W; x += tile) { const k = near(x, [-4, -3, -2, -1, 0, 1, 2, 3].map(i => x + i)); assert.ok(k < 1.5, `継ぎ目 ${x}：まわりの ${k.toFixed(2)} 倍`); }
  // 明るさの分布を、カメラの JPEG ではなく自分の中で見る：0 と最大に張り付いた画素が、遮光部の外でほとんどない
  let zero = 0; for (let i = 0; i < a.length; i += 7) if (!a[i]) zero++; assert.ok(zero / (a.length / 7) < .001);
  console.log(`${path.basename(f)}  ${d.info.model}  版 ${dv.getUint16(r.raw.cmp + 4).toString(16)}  ${w}×${h}  ${Math.round(ms)} ms  黒 ${d.black.map(v => v.toFixed(1))}`);
});
