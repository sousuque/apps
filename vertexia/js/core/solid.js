/* 立体の組み合わせ。計算は Manifold（倍精度）に任せ、結果の三角形を元の面ごとにまとめて、四角形以上の面に戻す */
import Module from '../../vendor/manifold/manifold.js'; import { trisOf, geo, withFm, fmOf, faceOf, cornerUv, takeUv, flipFaces } from './geo.js'; import { Refuse } from './doc.js'; import { swell } from './offset.js';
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

/* 隙間の分だけ太らせた形。面を動かす方法で作れないときは、球でなぞった形（角は丸くなる）にする */
function fat(x, d) { const pos = moved(x), A = toM(x, pos), o = swell(x.g, pos, x.flip, d); if (o) { const B = toM(x, o), L = A.subtract(B), ok = L.volume() < A.volume() * 1e-9; L.delete(); if (ok) { A.delete(); return B; } B.delete(); } if (A.numTri() > 4000) { A.delete(); throw new Refuse(`「${x.name}」は細かすぎて、この隙間を付けられません。隙間を小さくしてください`); } const s = W.Manifold.sphere(d / Math.cos(Math.PI / 16), 16), r = A.minkowskiSum(s); A.delete(); s.delete(); const q = r.asOriginal(); r.delete(); return q; }
/* 計算の結果を、元の面ごとにまとめた形に戻す。from は [番号, 渡した物] の並び */
function draw(R, from, inv) {
    const volume = R.volume(), m = R.getMesh64(), G = new Map(); for (let r = 0; r < m.runOriginalID.length; r++) for (let i = m.runIndex[r] / 3; i < m.runIndex[r + 1] / 3; i++) { const k = m.runOriginalID[r] + ':' + m.faceID[i]; (G.get(k) ?? G.set(k, []).get(k)).push([m.triVerts[i * 3], m.triVerts[i * 3 + 1], m.triVerts[i * 3 + 2]]); }
    const to = new Map(); if (m.mergeFromVert) for (let i = 0; i < m.mergeFromVert.length; i++) to.set(m.mergeFromVert[i], m.mergeToVert[i]); const np = m.numProp, src = m.vertProperties, map = new Map(), pos = [], raw = np === 3 ? src : Float64Array.from({ length: src.length / np * 3 }, (_, i) => src[Math.floor(i / 3) * np + i % 3]);
    const fm = [], uvs = [], who = new Map(from), hasUv = !!from[0]?.[1].g.uv, at0 = new Map(), P0 = x => { if (!at0.has(x)) at0.set(x, moved(x)); const p = at0.get(x); return v => { const i = (-1 - v) * 3; return [p[i], p[i + 1], p[i + 2]]; }; }, faces = [...G].flatMap(([k, l]) => { const [id, f] = k.split(':'), x = who.get(+id), r = rebuild(l.map(t => t.map(v => to.get(v) ?? v)), raw), s = x ? x.skins?.[fmOf(x.g, +f)] ?? 0 : 0; for (const q of r) { fm.push(s); if (hasUv) uvs.push(...(x?.g.uv ? takeUv(P0(x), [...faceOf(x.g, +f)].map(v => -1 - v), cornerUv(x.g, +f), q, v => [raw[v * 3], raw[v * 3 + 1], raw[v * 3 + 2]]) : q.map(() => [0, 0])).flat()); } return r; }).map(f => f.map(v => { let w = map.get(v); if (w === undefined) { map.set(v, w = map.size); pos.push(raw[v * 3], raw[v * 3 + 1], raw[v * 3 + 2]); } return w; })); let g = geo(pos, faces), turned = false; if (inv) { const e = inv, det = e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5]), at = moved({ g, m: inv }); turned = det < 0; g = turned ? geo(at, faces.map(f => [...f].reverse())) : { ...g, pos: at }; } g = withFm(g, fm); if (hasUv) { g.uv = Float32Array.from(uvs); if (turned) { const q = flipFaces({ ...g, idx: Int32Array.from(faces.flat()) }); g.uv = q.uv; } } return { g, volume };
}
/** 閉じた形の殻。外へ up、内へ dn（どちらもメートル）の所を、球でなぞって作る。面を平行に動かす方法で作れないときに使う（遅い） */
export function hollow(x, up, dn) { const A = toM(x), L = [A], ball = r => { const s = W.Manifold.sphere(r / .97, 12); L.push(s); return s; }; let R = null; try { if (A.numTri() > 1000) throw new Refuse('厚みに対して、面が細かすぎます。厚みを小さくするか、「厚み付け」を「ねじり」などより先に置いてください'); let O = A, I = A; if (up > 0) L.push(O = A.minkowskiSum(ball(up))); if (dn > 0) { L.push(I = A.minkowskiDifference(ball(dn))); if (I.isEmpty()) throw new Refuse('厚みが大きすぎて、中の空洞がなくなります。厚みを小さくしてください'); } if (up < 0) L.push(O = A.minkowskiDifference(ball(-up))); if (dn < 0) L.push(I = A.minkowskiSum(ball(-dn))); R = O.subtract(I); return draw(R, [[A.__id, x]], null).g; } finally { for (const q of L) q.delete(); R?.delete(); } }
/** 立体の組み合わせ。list の 1 つ目が基になる。gap は、引く物のまわりに空ける隙間（メートル）。inv は、結果に掛ける行列（基になる物の中の位置に戻す） */
export function bool(op, list, { gap = 0, inv = null } = {}) {
  const L = [], from = []; let R = null; try {
    for (const [i, x] of list.entries()) { L.push(op === 'cut' && i && gap > 0 ? fat(x, gap) : toM(x)); from.push([L.at(-1).__id ?? L.at(-1).originalID(), x]); } const M = W.Manifold; if (op === 'cut') { const T = L.length > 2 ? M.union(L.slice(1)) : L[1]; R = L[0].subtract(T); if (L.length > 2) L.push(T); } else R = op === 'and' ? M.intersection(L) : M.union(L);
    if (R.isEmpty() || !(R.volume() > 0)) throw new Refuse(op === 'and' ? '重なっている所がありません' : '何も残りません'); return draw(R, from, inv);
  } finally { for (const x of L) x.delete(); R?.delete(); }
}
/** すべて足した体積。閉じていない物があれば null */
export function unionVolume(list) { const L = []; try { for (const x of list) L.push(toM(x)); const R = W.Manifold.union(L), v = R.volume(); R.delete(); return v; } catch { return null; } finally { for (const x of L) x.delete(); } }
/** 2 つの物の、いちばん近い所の距離（メートル）。far より遠ければ far */
export function minGap(a, b, far) { const A = toM(a), B = toM(b); try { return A.minGap(B, far); } finally { A.delete(); B.delete(); } }
