/* 立体の組み合わせ。計算は Manifold（倍精度）に任せ、結果の三角形を元の面ごとにまとめて、四角形以上の面に戻す */
import Module from '../../vendor/manifold/manifold.js'; import { trisOf, geo, withFm, fmOf, normalsOf, faceCount } from './geo.js'; import { Refuse } from './doc.js';
let W; export const ready = async opt => (W ??= await Module(opt).then(m => { m.setup(); return m; }));
export const lib = () => W;
/* x は { name, g, m（16 個の行列）, flip }。位置は m を掛けた所で計算する */
function toM(x, pos = moved(x)) {
  const T = trisOf(x.g), t = Uint32Array.from(T.idx), id = Uint32Array.from(T.face); if (x.flip) for (let i = 0; i < t.length; i += 3) { const a = t[i]; t[i] = t[i + 1]; t[i + 1] = a; }
  const V = () => { let s = 0; const p = pos; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3]; s += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return s; }; if (V() < 0) throw new Refuse(`「${x.name}」は面が裏返っています。印刷の「修復」で直してから行ってください`);
  const m = new W.Mesh64({ numProp: 3, vertProperties: pos, triVerts: t }); m.faceID = id; m.runOriginalID = Uint32Array.of(W.Manifold.reserveIDs(1)); m.runIndex = Uint32Array.of(0, t.length); // 番号を付けないと、2 つの形の面が混ざる
  const own = m.runOriginalID[0]; let r; try { r = new W.Manifold(m); r.__id = own; } catch { r = null; } if (!r || r.status() !== 'NoError' && r.status() !== 0 && r.status().value !== 0) throw new Refuse(`「${x.name}」は閉じた形ではないので、組み合わせられません。印刷の「検査」で場所を確かめ、「修復」で直してください`); return r;
}
const moved = ({ g, m: e }) => { const p = g.pos, o = new Float64Array(p.length); if (!e) { o.set(p); return o; } for (let i = 0; i < p.length; i += 3) for (let j = 0; j < 3; j++) o[i + j] = e[j] * p[i] + e[4 + j] * p[i + 1] + e[8 + j] * p[i + 2] + e[12 + j]; return o; };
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

/* 対称な 3×3 の行列の、固有値と固有ベクトル（ヤコビ法） */
function eigen(a) { const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; for (let n = 0; n < 30; n++) { let p = 0, q = 1; for (const [i, j] of [[0, 2], [1, 2]]) if (Math.abs(a[i][j]) > Math.abs(a[p][q])) { p = i; q = j; } if (Math.abs(a[p][q]) < 1e-15) break; const h = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = (Math.sign(h) || 1) / (Math.abs(h) + Math.sqrt(h * h + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c; for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; } for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; } for (let k = 0; k < 3; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; } } return [0, 1, 2].map(i => [a[i][i], [v[0][i], v[1][i], v[2][i]]]); }
/** すべての面を、外へ d だけ平行に動かした位置。頂点は、まわりの面がどれも d だけ動く所に置く。細かすぎて面が裏返るときは null */
export function swell(g, pos, flip, d) {
  const w = { ...g, pos }, N = normalsOf(w), F = faceCount(g), nv = pos.length / 3, M = new Float64Array(nv * 9), big = new Float64Array(nv), k0 = flip ? -1 : 1, at = Array.from({ length: nv }, () => []);
  for (let f = 0; f < F; f++) { const l = Math.hypot(N[f * 3], N[f * 3 + 1], N[f * 3 + 2]); if (!l) continue; const n = [N[f * 3] / l * k0, N[f * 3 + 1] / l * k0, N[f * 3 + 2] / l * k0]; for (let i = g.off[f]; i < g.off[f + 1]; i++) { const L = at[g.idx[i]]; if (!L.some(m => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 1 - 1e-9)) L.push(n); } }
  const o = pos.slice(); for (let v = 0; v < nv; v++) { const L = at[v]; if (!L.length) continue; const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0]; for (const n of L) for (let i = 0; i < 3; i++) { b[i] += n[i]; for (let j = 0; j < 3; j++) A[i][j] += n[i] * n[j]; } const E = eigen(A), top = Math.max(...E.map(e => e[0])), x = [0, 0, 0]; for (const [l, u] of E) if (l > top * 1e-3) { const c = (u[0] * b[0] + u[1] * b[1] + u[2] * b[2]) / l; for (let i = 0; i < 3; i++) x[i] += u[i] * c; } if (Math.hypot(...x) > 6) return null; for (let i = 0; i < 3; i++) o[v * 3 + i] += x[i] * d; }
  const Z = normalsOf({ ...g, pos: o }); for (let f = 0; f < F; f++) if (Math.hypot(N[f * 3], N[f * 3 + 1], N[f * 3 + 2]) > 0 && !(N[f * 3] * Z[f * 3] + N[f * 3 + 1] * Z[f * 3 + 1] + N[f * 3 + 2] * Z[f * 3 + 2] > 0)) return null; return o;
}
/* 隙間の分だけ太らせた形。面を動かす方法で作れないときは、球でなぞった形（角は丸くなる）にする */
function fat(x, d) { const pos = moved(x), A = toM(x, pos), o = swell(x.g, pos, x.flip, d); if (o) { const B = toM(x, o), L = A.subtract(B), ok = L.volume() < A.volume() * 1e-9; L.delete(); if (ok) { A.delete(); return B; } B.delete(); } if (A.numTri() > 4000) { A.delete(); throw new Refuse(`「${x.name}」は細かすぎて、この隙間を付けられません。隙間を小さくしてください`); } const s = W.Manifold.sphere(d / Math.cos(Math.PI / 16), 16), r = A.minkowskiSum(s); A.delete(); s.delete(); const q = r.asOriginal(); r.delete(); return q; }
/** 立体の組み合わせ。list の 1 つ目が基になる。gap は、引く物のまわりに空ける隙間（メートル）。inv は、結果に掛ける行列（基になる物の中の位置に戻す） */
export function bool(op, list, { gap = 0, inv = null } = {}) {
  const L = [], from = []; let R = null; try {
    for (const [i, x] of list.entries()) { L.push(op === 'cut' && i && gap > 0 ? fat(x, gap) : toM(x)); from.push([L.at(-1).__id ?? L.at(-1).originalID(), x]); } const M = W.Manifold; if (op === 'cut') { const T = L.length > 2 ? M.union(L.slice(1)) : L[1]; R = L[0].subtract(T); if (L.length > 2) L.push(T); } else R = op === 'and' ? M.intersection(L) : M.union(L);
    if (R.isEmpty() || !(R.volume() > 0)) throw new Refuse(op === 'and' ? '重なっている所がありません' : '何も残りません'); const volume = R.volume(), m = R.getMesh64(), G = new Map(); for (let r = 0; r < m.runOriginalID.length; r++) for (let i = m.runIndex[r] / 3; i < m.runIndex[r + 1] / 3; i++) { const k = m.runOriginalID[r] + ':' + m.faceID[i]; (G.get(k) ?? G.set(k, []).get(k)).push([m.triVerts[i * 3], m.triVerts[i * 3 + 1], m.triVerts[i * 3 + 2]]); }
    const to = new Map(); if (m.mergeFromVert) for (let i = 0; i < m.mergeFromVert.length; i++) to.set(m.mergeFromVert[i], m.mergeToVert[i]); const np = m.numProp, src = m.vertProperties, map = new Map(), pos = [], raw = np === 3 ? src : Float64Array.from({ length: src.length / np * 3 }, (_, i) => src[Math.floor(i / 3) * np + i % 3]);
    const fm = [], who = new Map(from), faces = [...G].flatMap(([k, l]) => { const [id, f] = k.split(':'), x = who.get(+id), r = rebuild(l.map(t => t.map(v => to.get(v) ?? v)), raw), s = x ? x.skins?.[fmOf(x.g, +f)] ?? 0 : 0; for (const _ of r) fm.push(s); return r; }).map(f => f.map(v => { let w = map.get(v); if (w === undefined) { map.set(v, w = map.size); pos.push(raw[v * 3], raw[v * 3 + 1], raw[v * 3 + 2]); } return w; })); let g = geo(pos, faces); if (inv) { const e = inv, det = e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5]), at = moved({ g, m: inv }); g = det < 0 ? geo(at, faces.map(f => [...f].reverse())) : { ...g, pos: at }; } return { g: withFm(g, fm), volume };
  } finally { for (const x of L) x.delete(); R?.delete(); }
}
/** すべて足した体積。閉じていない物があれば null */
export function unionVolume(list) { const L = []; try { for (const x of list) L.push(toM(x)); const R = W.Manifold.union(L), v = R.volume(); R.delete(); return v; } catch { return null; } finally { for (const x of L) x.delete(); } }
/** 2 つの物の、いちばん近い所の距離（メートル）。far より遠ければ far */
export function minGap(a, b, far) { const A = toM(a), B = toM(b); try { return A.minGap(B, far); } finally { A.delete(); B.delete(); } }
