// Brotli の圧縮と WOFF2。別の実装（Node の zlib）で読み戻して確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { E } from './load.mjs';
import { handDoc } from './hand.mjs';
import { readFont, readVert } from './readfont.mjs';
const back = (b, cuts) => { const z = E.brotli(b, cuts), d = zlib.brotliDecompressSync(z); assert.equal(Buffer.compare(d, Buffer.from(b)), 0, '中身が違う'); return z.length; };
/* mulberry32。種を決めて、毎回同じ並びにする */
let s = 20261230; const rnd = n => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % n; }, bytes = (n, k = 256) => Uint8Array.from({ length: n }, () => rnd(k));
const T = t => new TextEncoder().encode(t), all = E.GROUPS.flatMap(g => g.cps);
/* WOFF2 をほどいて、表を取り出す */
function readWoff2(u) {
  const d = new DataView(u.buffer, u.byteOffset, u.byteLength), n = d.getUint16(12), T = {}; assert.equal(d.getUint32(0), 0x774f4632); assert.equal(d.getUint32(8), u.length); assert.equal(u.length % 4, 0); let p = 48; const L = [];
  for (let i = 0; i < n; i++) { const f = u[p++]; assert.equal(f >> 6, 0, '変形はしない'); let t = E.W2TAGS[f & 63]; if ((f & 63) === 63) { t = String.fromCharCode(...u.subarray(p, p + 4)); p += 4; } let v = 0, b; assert.notEqual(u[p], 0x80); do { b = u[p++]; v = v * 128 + (b & 127); } while (b & 128); L.push([t, v]); }
  const z = u.subarray(p, p + d.getUint32(20)); assert.ok(u.length - p - z.length < 4); assert.ok(u.subarray(p + z.length).every(b => !b)); const body = zlib.brotliDecompressSync(z); let q = 0; for (const [t, l] of L) { T[t] = body.subarray(q, q + l); q += l; } assert.equal(q, body.length); return { tables: T, order: L.map(x => x[0]), flavor: d.getUint32(4), sfnt: d.getUint32(16), n };
}

test('短いもの・くり返し・かたより：どれも元に戻る', () => {
  for (const b of [[], [0], [1, 2], [1, 2, 3, 4, 5], T('aaaa'), T('a'.repeat(1000)), T('abcabcabcabcabcabcd'), T('いろはにほへと ちりぬるを '.repeat(4)), Uint8Array.from({ length: 256 }, (_, i) => i), Uint8Array.from({ length: 512 }, (_, i) => i >> 1), bytes(300, 5), bytes(300, 6)]) back(Uint8Array.from(b));
  assert.ok(back(new Uint8Array(70000)) < 100); assert.ok(back(T('0123456789'.repeat(3000))) < 120); const r = bytes(65536); assert.ok(back(r) < 65536 * 1.01, '縮まないものも、ほとんど増えない'); back(bytes(65537, 16)); back(Uint8Array.from([...bytes(5000), ...new Uint8Array(5000), ...r.subarray(0, 5000), ...r.subarray(0, 5000)]));
});

test('でたらめな並び 200 通り（途中で種類が変わるものも）', () => {
  for (let i = 0; i < 200; i++) { const n = [rnd(40), rnd(400), rnd(3000)][i % 3], k = [2, 3, 5, 17, 256][rnd(5)], b = new Uint8Array(n); for (let p = 0; p < n;) if (p > 4 && !rnd(3)) { const d = 1 + rnd(rnd(2) ? p : Math.min(p, 20)); for (let l = 2 + rnd(60); l-- && p < n; p++)b[p] = b[p - d]; } else b[p++] = rnd(k) * 37; back(b, rnd(3) ? [] : [rnd(n + 2), rnd(n + 2)]); }
});

test('桁の上限を超える、かたよった回数でも符号になる', () => {
  const H = new Uint32Array(256); let a = 1, b = 1; for (let i = 0; i < 30; i++) { H[i] = a; [a, b] = [b, a + b]; } for (const m of [15, 5]) { const L = E.huffLens(m === 5 ? H.slice(0, 18) : H, m), sum = L.reduce((n, l) => n + (l ? 2 ** -l : 0), 0); assert.ok(Math.max(...L) <= m); assert.equal(sum, 1); } let n = 0; const L = []; for (let i = 0, x = 1, y = 1; i < 22; i++) { for (let k = 0; k < x; k++)L.push(i); [x, y] = [y, x + y]; n += x; } for (let i = L.length - 1; i > 0; i--) { const j = rnd(i + 1); [L[i], L[j]] = [L[j], L[i]]; } back(Uint8Array.from(L));
});

test('WOFF2：表の中身が OTF と同じ。大きさは、本家の一番強い設定の 1.03 倍まで', () => {
  const d = handDoc(E, all); d.kern = [[0x41, 0x56, -80], [0x3042, 0x3044, -30]]; const f = E.fontInput(d, { now: 0 }), otf = E.makeOTF(f), keep = otf.slice(), t = performance.now(), w = E.woff2Of(otf), ms = performance.now() - t, r = readWoff2(w); assert.deepEqual(otf, keep, '元の OTF は変えない');
  const v = new DataView(otf.buffer), n = v.getUint16(4), D = []; for (let i = 0; i < n; i++) D.push([String.fromCharCode(...otf.subarray(12 + i * 16, 16 + i * 16)), v.getUint32(20 + i * 16), v.getUint32(24 + i * 16)]); assert.deepEqual(r.order, D.map(x => x[0])); assert.deepEqual([r.n, r.flavor, r.sfnt], [n, 0x4f54544f, otf.length]);
  for (const [t, at, l] of D) { const a = otf.slice(at, at + l), b = Uint8Array.from(r.tables[t]); if (t === 'head') { assert.equal(b[16] << 8 | b[17], (a[16] << 8 | a[17]) | 0x800); a.fill(0, 8, 12); b.fill(0, 8, 12); b[16] = a[16]; b[17] = a[17]; } assert.deepEqual(b, a, t); }
  /* 表を並べ直すと、検査値まで正しい OTF になる */
  const u = otf.slice(), h = D.find(x => x[0] === 'head'); u.set(r.tables.head, h[1]); const sum = (a, l) => { let s = 0; for (let i = a; i < a + l; i += 4)s = (s + ((u[i] << 24 | u[i + 1] << 16 | u[i + 2] << 8 | u[i + 3]) >>> 0)) >>> 0; return s; }; const w2 = new DataView(u.buffer); { const x = u.slice(h[1] + 8, h[1] + 12); u.fill(0, h[1] + 8, h[1] + 12); w2.setUint32(12 + D.indexOf(h) * 16 + 4, sum(h[1], 56)); u.set(x, h[1] + 8); } assert.deepEqual(readFont(u).bad, []); assert.equal(readVert(u).alt.size, f.vert.length);
  const q = zlib.brotliCompressSync(otf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length; assert.ok(w.length < q * 1.03, `${w.length} / ${q}`); assert.ok(w.length < otf.length * .62); assert.ok(ms < 8000, ms + ' ミリ秒');
});

test('1 字だけ・英数字だけ・空でも、読める WOFF2 になる。同じ中身なら同じファイル', () => {
  for (const c of [[0x3042], E.GROUPS[0].cps, []]) { const b = E.makeOTF(E.fontInput(handDoc(E, c), { now: 0 })), w = E.woff2Of(b); assert.ok(readWoff2(w).tables['CFF '].length); assert.deepEqual(w, E.woff2Of(b)); }
});
