/* 立体の組み合わせ。計算は Manifold（倍精度）に任せ、結果の三角形を元の面ごとにまとめて、四角形以上の面に戻す */
import Module from '../../vendor/manifold/manifold.js'; import { triangulate } from './tri.js';
let W; export const ready = async opt => (W ??= await Module(opt).then(m => { m.setup(); return m; }));
export const lib = () => W;
function toM({ pos, faces }) {
  const t = [], id = []; faces.forEach((f, k) => { for (const x of triangulate(f, pos)) { t.push(...x); id.push(k); } });
  const m = new W.Mesh64({ numProp: 3, vertProperties: Float64Array.from(pos), triVerts: Uint32Array.from(t) }); m.faceID = Uint32Array.from(id);
  m.runOriginalID = Uint32Array.of(W.Manifold.reserveIDs(1)); m.runIndex = Uint32Array.of(0, t.length); // 番号を付けないと、2 つの形の面が混ざる
  return new W.Manifold(m);
}
/* 同じ面から来た三角形を、1 つながりの辺で接しているものどうしでまとめる。穴のある面は、いくつかの面に分かれる */
export function joinTris(tris) {
  const poly = tris.map(t => [...t]), own = new Map(), root = tris.map((_, i) => i), find = i => root[i] === i ? i : (root[i] = find(root[i])), pairs = [];
  tris.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], j = own.get(b + ',' + a); if (j !== undefined) pairs.push([i, j]); own.set(a + ',' + b, i); } });
  for (let go = true; go;) { go = false; for (const [x, y] of pairs) {
    const i = find(x), j = find(y); if (i === j) continue; const A = poly[i], B = poly[j], inB = new Set(B), s = A.filter(v => inB.has(v)).length, n = A.length;
    let st = A.findIndex((v, k) => inB.has(v) && !inB.has(A[(k + n - 1) % n])); if (st < 0) continue; let c = 0; while (c < n && inB.has(A[(st + c) % n])) c++; if (c !== s || c < 2) continue;
    const a = A[st], z = A[(st + c - 1) % n], m = B.length, bz = B.indexOf(z); let ok = true; for (let k = 0; k < c; k++) if (B[(bz + k) % m] !== A[(st + c - 1 - k + n) % n]) ok = false; if (!ok) continue;
    const out = []; for (let k = c - 1; k < n; k++) out.push(A[(st + k) % n]); const ba = B.indexOf(a); for (let k = 0; B[(ba + k) % m] !== z; k++) out.push(B[(ba + k) % m]);
    poly[i] = out; root[j] = i; go = true;
  } }
  return poly.filter((_, i) => root[i] === i);
}
/* 平らな面はまとめる。平らでない面は、まとめ直すと形がわずかに変わるので、触れられていない四角形だけを元の対角線のまま戻し、切られた所は三角形で残す */
function rebuild(l, pos) {
  if (l.length === 1) return l;
  const p = v => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], N = [0, 0, 0]; let size = 0;
  for (const t of l) { const [a, b, c] = t.map(p), u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]); size = Math.max(size, Math.hypot(...u), Math.hypot(...w)); N[0] += u[1] * w[2] - u[2] * w[1]; N[1] += u[2] * w[0] - u[0] * w[2]; N[2] += u[0] * w[1] - u[1] * w[0]; }
  const len = Math.hypot(...N) || 1, d = l.flat().map(v => p(v).reduce((s, x, k) => s + x * N[k] / len, 0)), flat = Math.max(...d) - Math.min(...d) <= size * 1e-9;
  if (flat) return joinTris(l); if (l.length > 2) return l;
  const q = joinTris(l); if (q.length !== 1 || q[0].length !== 4) return l;
  const i = q[0].findIndex(v => l[0].includes(v) && l[1].includes(v)); return [[...q[0].slice(i), ...q[0].slice(0, i)]];
}
export function combine(op, a, b) {
  const T = {}; let t = performance.now(); const lap = k => { const n = performance.now(); T[k] = Math.round(n - t); t = n; };
  const A = toM(a), B = toM(b); lap('渡す'); const R = A[{ add: 'add', cut: 'subtract', and: 'intersect' }[op]](B), volume = R.volume(), m = R.getMesh64 ? R.getMesh64() : R.getMesh(); lap('計算');
  const g = new Map(); for (let r = 0; r < m.runOriginalID.length; r++) for (let i = m.runIndex[r] / 3; i < m.runIndex[r + 1] / 3; i++) { const k = m.runOriginalID[r] + ':' + m.faceID[i]; let l = g.get(k); if (!l) g.set(k, l = []); l.push([m.triVerts[i * 3], m.triVerts[i * 3 + 1], m.triVerts[i * 3 + 2]]); }
  const merge = new Map(); for (let i = 0; i < m.mergeFromVert.length; i++) merge.set(m.mergeFromVert[i], m.mergeToVert[i]);
    const np = m.numProp, src = m.vertProperties, pos = np === 3 ? Array.from(src) : Array.from({ length: src.length / np * 3 }, (_, i) => src[Math.floor(i / 3) * np + i % 3]);
  const faces = [...g.values()].flatMap(l => rebuild(l.map(t => t.map(v => merge.get(v) ?? v)), pos)); lap('面に戻す');
  const tri = m.triVerts.length / 3, double = src instanceof Float64Array; for (const x of [A, B, R]) x.delete(); return { pos, faces, volume, tri, double, T };
}
