// 形。頂点の位置（倍精度、メートル、Z が上）と、頂点の番号で表した面。四角形以上の面もそのまま持つ
// { pos: Float64Array, idx: Int32Array（面をつないだ番号）, off: Int32Array（面 f は idx[off[f]]〜off[f+1]） }。作ったら書き換えない
import { triangulate } from './tri.js';
import { emptyBox, grow } from './math.js';
export function geo(pos, faces) {
  const off = new Int32Array(faces.length + 1); let n = 0; faces.forEach((f, i) => { n += f.length; off[i + 1] = n; });
  const idx = new Int32Array(n); n = 0; for (const f of faces) for (const v of f) idx[n++] = v; return { pos: Float64Array.from(pos), idx, off };
}
export const faceCount = g => g.off.length - 1;
export const faceOf = (g, f) => g.idx.subarray(g.off[f], g.off[f + 1]);
export const facesOf = g => Array.from({ length: faceCount(g) }, (_, f) => [...faceOf(g, f)]);
const memo = f => { const w = new WeakMap(); return g => { let v = w.get(g); if (v === undefined) w.set(g, v = f(g)); return v; }; };
export const boxOf = memo(g => grow(emptyBox(), used(g)));
/* どの面にも使われていない頂点を除いた位置 */
const used = g => { const u = new Uint8Array(g.pos.length / 3); let n = 0; for (const v of g.idx) if (!u[v]) { u[v] = 1; n++; } if (n === u.length) return g.pos; const o = new Float64Array(n * 3); let k = 0; for (let v = 0; v < u.length; v++) if (u[v]) { o.set(g.pos.subarray(v * 3, v * 3 + 3), k); k += 3; } return o; };
/** 三角形 { idx, face }。画面・書き出し・計算のどれも、必ずこれを使う */
export const trisOf = memo(g => {
  const F = faceCount(g), n = g.idx.length - 2 * F, idx = new Uint32Array(n * 3), face = new Uint32Array(n); let k = 0;
  for (let f = 0; f < F; f++) { const l = faceOf(g, f); if (l.length === 3) { idx.set(l, k * 3); face[k++] = f; } else for (const t of triangulate(l, g.pos)) { idx.set(t, k * 3); face[k++] = f; } }
  return { idx, face };
});
/** 面の辺（重なりを除く） */
export const edgesOf = memo(g => {
  const N = g.pos.length / 3, F = faceCount(g), key = new Float64Array(g.idx.length); let k = 0;
  for (let f = 0; f < F; f++) for (let a = g.off[f], e = g.off[f + 1], i = a; i < e; i++) { const v = g.idx[i], w = g.idx[i + 1 < e ? i + 1 : a]; key[k++] = v < w ? v * N + w : w * N + v; }
  key.sort(); const o = []; for (let i = 0; i < k; i++) if (i === 0 || key[i] !== key[i - 1]) o.push(Math.floor(key[i] / N), key[i] % N); return Uint32Array.from(o);
});
export const normalsOf = memo(g => { // 面の向き（長さは面積の 2 倍）
  const F = faceCount(g), o = new Float64Array(F * 3), p = g.pos;
  for (let f = 0; f < F; f++) { const s = g.off[f], e = g.off[f + 1], z = g.idx[s] * 3; let x0 = 0, y0 = 0, z0 = 0;
    for (let i = s + 1; i < e - 1; i++) { const a = g.idx[i] * 3, b = g.idx[i + 1] * 3, ux = p[a] - p[z], uy = p[a + 1] - p[z + 1], uz = p[a + 2] - p[z + 2], vx = p[b] - p[z], vy = p[b + 1] - p[z + 1], vz = p[b + 2] - p[z + 2]; x0 += uy * vz - uz * vy; y0 += uz * vx - ux * vz; z0 += ux * vy - uy * vx; }
    o[f * 3] = x0; o[f * 3 + 1] = y0; o[f * 3 + 2] = z0; }
  return o;
});
/** 描くための並び。となりの面との角度が deg より小さい所は、なめらかにつなぐ。頂点は、位置と向きが同じものをまとめる */
export function buffers(g, deg = 30) {
  const T = trisOf(g), N = normalsOf(g), nv = g.pos.length / 3, F = faceCount(g), unit = new Float64Array(N.length); for (let f = 0; f < F; f++) { const l = Math.hypot(N[f * 3], N[f * 3 + 1], N[f * 3 + 2]) || 1; for (let k = 0; k < 3; k++) unit[f * 3 + k] = N[f * 3 + k] / l; }
  const head = new Int32Array(nv + 1); for (const v of g.idx) head[v + 1]++; for (let v = 0; v < nv; v++) head[v + 1] += head[v]; const at = head.slice(), list = new Int32Array(g.idx.length);
  for (let f = 0; f < F; f++) for (let i = g.off[f]; i < g.off[f + 1]; i++) list[at[g.idx[i]]++] = f;
  const cos = Math.cos(deg * Math.PI / 180) - 1e-9, seen = new Map(), P = [], M = [], from = [], out = new Uint32Array(T.idx.length);
  for (let i = 0; i < T.idx.length; i++) {
    const v = T.idx[i], f = T.face[Math.floor(i / 3)], ux = unit[f * 3], uy = unit[f * 3 + 1], uz = unit[f * 3 + 2]; let x = 0, y = 0, z = 0; const a = head[v], b = head[v + 1];
    if (deg > 0 && b - a <= 256) for (let j = a; j < b; j++) { const q = list[j] * 3; if (unit[q] * ux + unit[q + 1] * uy + unit[q + 2] * uz >= cos) { x += N[q]; y += N[q + 1]; z += N[q + 2]; } }
    let l = Math.hypot(x, y, z); if (!l) { x = ux; y = uy; z = uz; l = Math.hypot(x, y, z); if (!l) { z = 1; l = 1; } } x = Math.fround(x / l); y = Math.fround(y / l); z = Math.fround(z / l);
    const k = v + '|' + Math.round(x * 1e5) + '|' + Math.round(y * 1e5) + '|' + Math.round(z * 1e5); let n = seen.get(k); if (n === undefined) { seen.set(k, n = from.length); from.push(v); M.push(x, y, z); P.push(g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]); } out[i] = n;
  }
  return { position: Float32Array.from(P), normal: Float32Array.from(M), index: out, face: T.face };
}
export function volumeOf(g) { const t = trisOf(g).idx, p = g.pos; let s = 0; for (let i = 0; i < t.length; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3; s += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return s / 6; }
/** 同じ位置の頂点をまとめる。つぶれた三角形は捨てる。tris は 3 つずつの番号 */
export function weld(pos, tris) {
  const n = pos.length / 3, map = new Int32Array(n), out = []; let size = 16; while (size < n * 2) size *= 2; const tab = new Int32Array(size).fill(-1), f = new Float64Array(3), u = new Uint32Array(f.buffer);
  for (let v = 0; v < n; v++) { f[0] = pos[v * 3] + 0; f[1] = pos[v * 3 + 1] + 0; f[2] = pos[v * 3 + 2] + 0; let h = 0; for (let k = 0; k < 6; k++) h = Math.imul(h ^ u[k], 0x9e3779b1) ^ h >>> 15; h &= size - 1;
    for (;;) { const w = tab[h]; if (w < 0) { tab[h] = map[v] = out.length / 3; out.push(f[0], f[1], f[2]); break; } if (out[w * 3] === f[0] && out[w * 3 + 1] === f[1] && out[w * 3 + 2] === f[2]) { map[v] = w; break; } h = h + 1 & size - 1; } }
  const k = new Int32Array(tris.length); let m = 0, lost = 0; for (let i = 0; i + 2 < tris.length; i += 3) { const a = map[tris[i]], b = map[tris[i + 1]], c = map[tris[i + 2]]; if (a === b || b === c || c === a) { lost++; continue; } k[m++] = a; k[m++] = b; k[m++] = c; }
  const off = new Int32Array(m / 3 + 1); for (let i = 0; i < off.length; i++) off[i] = i * 3; return { g: { pos: Float64Array.from(out), idx: k.slice(0, m), off }, lost };
}
/* ---------- 保存の形：'VXG1'、頂点の数、面の数、番号の数、位置、面の切れ目、番号 ---------- */
export function pack(g) { const v = g.pos.length / 3, f = faceCount(g), b = new ArrayBuffer(16 + g.pos.byteLength + g.off.byteLength + g.idx.byteLength); new Uint32Array(b, 0, 4).set([0x31475856, v, f, g.idx.length]); new Float64Array(b, 16, v * 3).set(g.pos); new Int32Array(b, 16 + v * 24, f + 1).set(g.off); new Int32Array(b, 20 + v * 24 + f * 4).set(g.idx); return b; }
export function unpack(b) {
  if (b.byteLength < 16) throw new Error('形のデータが壊れています'); const [m, v, f, n] = new Uint32Array(b, 0, 4); if (m !== 0x31475856 || b.byteLength !== 20 + v * 24 + f * 4 + n * 4) throw new Error('形のデータが壊れています');
  const g = { pos: new Float64Array(b.slice(16, 16 + v * 24)), off: new Int32Array(b.slice(16 + v * 24, 20 + v * 24 + f * 4)), idx: new Int32Array(b.slice(20 + v * 24 + f * 4)) };
  let ok = g.off[0] === 0 && g.off[f] === n; for (let i = 0; i < f && ok; i++) if (g.off[i + 1] - g.off[i] < 3) ok = false; for (let i = 0; i < n && ok; i++) if (g.idx[i] < 0 || g.idx[i] >= v) ok = false; for (let i = 0; i < g.pos.length && ok; i++) if (!Number.isFinite(g.pos[i])) ok = false;
  if (!ok) throw new Error('形のデータが壊れています'); return g;
}
/** 中身から作る名前。同じ形は 1 つだけ保存する */
export async function nameOf(g) { const h = await crypto.subtle.digest('SHA-256', pack(g)); return [...new Uint8Array(h, 0, 16)].map(x => x.toString(16).padStart(2, '0')).join(''); }
