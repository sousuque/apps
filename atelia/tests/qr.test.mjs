// QR コードの作り方が規格どおりかを確かめる。読み取りは、作る側とは別に書いた手順で行う
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './util.mjs';

const { QR } = load(['QR']);
const hex = a => a.map(v => v.toString(16).padStart(2, '0')).join(' ');

test('規格の例と同じ符号になる', () => {
  // ISO/IEC 18004 の例（01234567、1-M）
  const a = QR.codewords('01234567', 'M');
  assert.equal(a.v, 1);
  const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
  assert.equal(hex(QR.rs(data, QR.gen(10))), 'a5 24 d4 c1 ed 36 c7 87 2c 55');
  // よく知られた例（HELLO WORLD、1-M）
  const b = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(QR.rs(b, QR.gen(10)), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  assert.deepEqual(QR.codewords('HELLO WORLD', 'Q').data.slice(0, 13), b.slice(0, 13));
});

test('入る量の表が規格どおり', () => {
  const want = { 1: [19, 16, 13, 9], 5: [108, 86, 62, 46], 7: [156, 124, 88, 66], 10: [274, 216, 154, 122], 25: [1276, 1000, 718, 538], 40: [2956, 2334, 1666, 1276] };
  for (const v in want) assert.deepEqual([...'LMQH'].map(l => QR.cap(+v, l)), want[v], v);
});

/* ---------- 読み取り ---------- */
const EXP = [], LOG = [];
{ let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x *= 2; if (x > 255) x ^= 0x11d; } }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
const syndromes = (block, ne) => Array.from({ length: ne }, (_, i) => block.reduce((s, b) => mul(s, EXP[i]) ^ b, 0));
const MASKS = [(i, j) => (i + j) % 2 === 0, i => i % 2 === 0, (i, j) => j % 3 === 0, (i, j) => (i + j) % 3 === 0, (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0, (i, j) => (i * j) % 2 + (i * j) % 3 === 0, (i, j) => ((i * j) % 2 + (i * j) % 3) % 2 === 0, (i, j) => ((i + j) % 2 + (i * j) % 3) % 2 === 0];
const CENTERS = { 1: [], 2: [6, 18], 5: [6, 30], 7: [6, 22, 38], 14: [6, 26, 46, 66], 32: [6, 34, 60, 86, 112, 138], 40: [6, 30, 58, 86, 114, 142, 170] };
function decode(m, blocks) {
  const n = m.length, v = (n - 17) / 4;
  // 位置を知らせる四角
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) assert.equal(m[r + i][c + j], i === 0 || i === 6 || j === 0 || j === 6 || (i > 1 && i < 5 && j > 1 && j < 5) ? 1 : 0);
  // 形式の情報（2 か所が同じで、BCH 符号の余りが 0）
  const A = [], B = [];
  for (const [r, c] of [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]) A.push(m[r][c]);
  for (let i = 0; i < 7; i++) B.push(m[n - 1 - i][8]);
  for (let i = 0; i < 8; i++) B.push(m[8][n - 8 + i]);
  assert.deepEqual(A, B); assert.equal(m[n - 8][8], 1);
  const fmt = parseInt(A.join(''), 2) ^ 0b101010000010010;
  let rem = fmt; for (let i = 14; i >= 10; i--) if (rem >> i & 1) rem ^= 0b10100110111 << (i - 10);
  assert.equal(rem, 0);
  const level = 'MLHQ'[fmt >> 13], mask = MASKS[fmt >> 10 & 7];
  if (v >= 7) {
    let a = 0, b = 0; for (let i = 17; i >= 0; i--) { a = a * 2 + m[Math.floor(i / 3)][n - 11 + i % 3]; b = b * 2 + m[n - 11 + i % 3][Math.floor(i / 3)]; }
    assert.equal(a, b); assert.equal(a >> 12, v); let r = a; for (let i = 17; i >= 12; i--) if (r >> i & 1) r ^= 0b1111100100101 << (i - 12); assert.equal(r, 0);
  }
  const C = CENTERS[v], used = (r, c) => {
    if (r === 6 || c === 6 || (r < 9 && c < 9) || (r < 9 && c >= n - 8) || (r >= n - 8 && c < 9)) return true;
    if (v >= 7 && ((r < 6 && c >= n - 11) || (c < 6 && r >= n - 11))) return true;
    return C.some(a => C.some(b => !((a === 6 && b === 6) || (a === 6 && b === C.at(-1)) || (a === C.at(-1) && b === 6)) && Math.abs(r - a) <= 2 && Math.abs(c - b) <= 2));
  };
  const bits = []; let up = true;
  for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (let k = 0; k < n; k++) { const r = up ? n - 1 - k : k; for (const q of [c, c - 1]) if (!used(r, q)) bits.push(m[r][q] ^ (mask(r, q) ? 1 : 0)); } up = !up; }
  const cw = []; for (let i = 0; i + 8 <= bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  assert.equal(cw.length, Math.floor(QR.raw(v) / 8));
  // ブロックに分け直し、誤り訂正の余りがすべて 0 か
  const { nb } = blocks(v, level), total = cw.length, data = QR.cap(v, level), ne = (total - data) / nb, long = data % nb, short = Math.floor(data / nb), D = Array.from({ length: nb }, () => []);
  let k = 0; for (let i = 0; i <= short; i++) for (let b = 0; b < nb; b++) if (i < short || b >= nb - long) D[b].push(cw[k++]);
  const E = Array.from({ length: nb }, () => []); for (let i = 0; i < ne; i++) for (let b = 0; b < nb; b++) E[b].push(cw[k++]);
  D.forEach((d, b) => assert.ok(syndromes([...d, ...E[b]], ne).every(s => s === 0), '誤り訂正'));
  const S = D.flat().flatMap(x => [...x.toString(2).padStart(8, '0')].map(Number)); let p = 0; const take = q => { const r = parseInt(S.slice(p, p + q).join('') || '0', 2); p += q; return r; };
  const mode = take(4), t = v < 10 ? 0 : v < 27 ? 1 : 2;
  if (mode === 4) { const len = take([8, 16, 16][t]), b = []; for (let i = 0; i < len; i++) b.push(take(8)); return { text: new TextDecoder().decode(new Uint8Array(b)), v, level }; }
  if (mode === 1) { let len = take([10, 12, 14][t]), s = ''; while (len > 0) { const w = Math.min(3, len); s += String(take(w * 3 + 1)).padStart(w, '0'); len -= w; } return { text: s, v, level }; }
  const AN = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'; let len = take([9, 11, 13][t]), s = ''; while (len > 1) { const q = take(11); s += AN[Math.floor(q / 45)] + AN[q % 45]; len -= 2; } if (len) s += AN[take(6)]; return { text: s, v, level };
}
// ブロックの数は、規格の表から（使う版だけ）
const NB = { 1: '1111', 2: '1111', 5: [1, 2, 4, 4], 7: [2, 4, 6, 5], 14: [4, 9, 16, 16], 32: [17, 33, 45, 54], 40: [25, 49, 68, 81] };
const blocks = (v, l) => ({ nb: +NB[v]['LMQH'.indexOf(l)] });

test('作ったものを読むと、元の文字に戻る', () => {
  const cases = [['https://a.jp/', 'L'], ['日本語の文字', 'M'], ['0123456789012345', 'H'], ['HTTPS://APPS.EXAMPLE.COM/A', 'Q'], ['x'.repeat(80), 'M'], ['あ'.repeat(40), 'M'], ['y'.repeat(350), 'M'], ['z'.repeat(1900), 'L'], ['w'.repeat(2900), 'L'], ['7'.repeat(3000), 'H']];
  const seen = new Set();
  for (const [s, l] of cases) {
    const r = QR.make(s, l); assert.ok(r, s.slice(0, 10)); if (!NB[r.v]) continue; seen.add(r.v);
    const d = decode(r.m, blocks); assert.equal(d.text, s); assert.equal(d.v, r.v); assert.equal(d.level, r.l); assert.ok('LMQH'.indexOf(d.level) >= 'LMQH'.indexOf(l));
  }
  // 位置合わせの印が変わる版（1・2・5・7・14・32・40）を、長さを選んで必ず通す
  for (const v of [1, 2, 5, 7, 14, 32, 40]) for (const l of 'LMQH') { const s = 'k'.repeat(QR.cap(v, l) - (v < 10 ? 2 : 3)), r = QR.make(s, l); assert.equal(r.v, v, v + l); assert.equal(decode(r.m, blocks).text, s); }
  assert.ok(seen.size >= 3);
});

test('入りきらない長さは null を返す', () => { assert.equal(QR.make('a'.repeat(3000), 'H'), null); });
