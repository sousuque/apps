// 形。頂点の位置（倍精度、メートル、Z が上）と、頂点の番号で表した面。四角形以上の面もそのまま持つ
// { pos: Float64Array, idx: Int32Array（面をつないだ番号）, off: Int32Array（面 f は idx[off[f]]〜off[f+1]） }。作ったら書き換えない
// fm（なくてもよい、Uint8Array）は、面ごとの質感の番号。0 は物そのものの質感
// uv（なくてもよい、Float32Array）は、展開の座標。面の角（idx の並び）ごとに 2 つ。左下が 0、右上が 1
// sm（なくてもよい、Uint8Array）は、切れ目の印。角 i から次の角への辺が切れ目なら 1
import { triangulate } from './tri.js';
import { emptyBox, grow } from './math.js';
export function geo(pos, faces, fm) {
  const off = new Int32Array(faces.length + 1); let n = 0; faces.forEach((f, i) => { n += f.length; off[i + 1] = n; });
  const idx = new Int32Array(n); n = 0; for (const f of faces) for (const v of f) idx[n++] = v; const g = { pos: Float64Array.from(pos), idx, off }; return withFm(g, fm);
}
/** 面の質感の番号を付ける。すべて 0 なら付けない */
export function withFm(g, fm) { if (!fm || !fm.some(x => x)) { if (!g.fm) return g; const { fm: _, ...r } = g; return r; } return { ...g, fm: Uint8Array.from(fm) }; }
/** 面を作り直したあとの質感の番号。いちばん多くの頂点を共有する、元の面から受け継ぐ。to は、元の頂点の番号 → 今の番号 */
export function inheritFm(g, faces, to = v => v) { if (!g.fm) return undefined; const at = new Map(); for (let f = 0; f < faceCount(g); f++) for (const v of new Set([...faceOf(g, f)].map(to))) (at.get(v) ?? at.set(v, []).get(v)).push(f); return faces.map(l => { const c = new Map(); let best = 0, m = 0; for (const v of l) for (const f of at.get(v) ?? []) { const n = (c.get(f) ?? 0) + 1; c.set(f, n); if (n > best) { best = n; m = g.fm[f]; } } return m; }); }
/* 面の上の場所 p での、展開の座標。面の 3 つの角から、まっすぐに延ばして求める */
function uvAt(P, l, uv) { let best = null, top = 0; const p = l.map(P); for (let i = 1; i + 1 < l.length; i++) { const u = p[i].map((x, k) => x - p[0][k]), v = p[i + 1].map((x, k) => x - p[0][k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], a = n[0] ** 2 + n[1] ** 2 + n[2] ** 2; if (a > top) { top = a; best = { u, v, i }; } } if (!best) return () => uv[0]; const { u, v, i } = best, a = u[0] ** 2 + u[1] ** 2 + u[2] ** 2, b = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], c = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, D = a * c - b * b || 1; return q => { const w = q.map((x, k) => x - p[0][k]), d = w[0] * u[0] + w[1] * u[1] + w[2] * u[2], e = w[0] * v[0] + w[1] * v[1] + w[2] * v[2], s = (d * c - e * b) / D, t = (e * a - d * b) / D; return [0, 1].map(k => uv[0][k] + s * (uv[i][k] - uv[0][k]) + t * (uv[i + 1][k] - uv[0][k])); }; }
/** 元の面（頂点の並び l、位置を返す P、角の座標 uv）から、新しい面 f の角の座標を作る。同じ頂点はそのまま、ほかは面を延ばして求める */
export function takeUv(P, l, uv, f, Q = P) { let far = null; return f.map(v => { const i = l.indexOf(v); return i >= 0 ? uv[i] : (far ??= uvAt(P, l, uv))(Q(v)); }); }
export const cornerUv = (g, f) => { const r = []; for (let i = g.off[f]; i < g.off[f + 1]; i++) r.push([g.uv[i * 2], g.uv[i * 2 + 1]]); return r; };
/** 面を作り直したあとの展開の座標。inheritFm と同じ決め方で、元の面を選ぶ */
export function inheritUv(g, faces, to = v => v) { if (!g.uv) return undefined; const at = new Map(), old = []; for (let f = 0; f < faceCount(g); f++) { const l = [...faceOf(g, f)].map(to); old.push(l); for (const v of new Set(l)) (at.get(v) ?? at.set(v, []).get(v)).push(f); } const P = v => [g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]], o = []; for (const l of faces) { const c = new Map(); let best = 0, m = 0; for (const v of l) for (const f of at.get(v) ?? []) { const n = (c.get(f) ?? 0) + 1; c.set(f, n); if (n > best) { best = n; m = f; } } o.push(...takeUv(P, old[m], cornerUv(g, m), l).flat()); } return Float32Array.from(o); }
/** すべての面を裏返す */
export function flipFaces(g) { const idx = g.idx.slice(), uv = g.uv?.slice(), sm = g.sm?.slice(); for (let f = 0; f < faceCount(g); f++) { const s = g.off[f], n = g.off[f + 1] - s; for (let i = 0; i < n; i++) { const j = s + n - 1 - i; idx[s + i] = g.idx[j]; if (uv) { uv[(s + i) * 2] = g.uv[j * 2]; uv[(s + i) * 2 + 1] = g.uv[j * 2 + 1]; } if (sm) sm[s + i] = g.sm[s + (2 * n - 2 - i) % n]; } } return { ...g, idx, ...(uv ? { uv } : {}), ...(sm ? { sm } : {}) }; }
export const fmOf = (g, f) => g.fm ? g.fm[f] : 0;
export const faceCount = g => g.off.length - 1;
export const faceOf = (g, f) => g.idx.subarray(g.off[f], g.off[f + 1]);
export const facesOf = g => Array.from({ length: faceCount(g) }, (_, f) => [...faceOf(g, f)]);
const memo = f => { const w = new WeakMap(); return g => { let v = w.get(g); if (v === undefined) w.set(g, v = f(g)); return v; }; };
export const boxOf = memo(g => grow(emptyBox(), used(g)));
/* どの面にも使われていない頂点を除いた位置 */
const used = g => { const u = new Uint8Array(g.pos.length / 3); let n = 0; for (const v of g.idx) if (!u[v]) { u[v] = 1; n++; } if (n === u.length) return g.pos; const o = new Float64Array(n * 3); let k = 0; for (let v = 0; v < u.length; v++) if (u[v]) { o.set(g.pos.subarray(v * 3, v * 3 + 3), k); k += 3; } return o; };
/* へこみのない四角形か。tri.js と同じ決め方で、メモリーを使わない（数が多いときの近道。真なら tri.js も同じ分け方になる） */
const X4 = new Float64Array(4), Y4 = new Float64Array(4);
function quad(l, p) { let n0 = 0, n1 = 0, n2 = 0; for (let i = 0; i < 4; i++) { const a = l[i] * 3, b = l[(i + 1) & 3] * 3; n0 += (p[a + 1] - p[b + 1]) * (p[a + 2] + p[b + 2]); n1 += (p[a + 2] - p[b + 2]) * (p[a] + p[b]); n2 += (p[a] - p[b]) * (p[a + 1] + p[b + 1]); } const A = Math.abs(n0), B = Math.abs(n1), C = Math.abs(n2), k = A > B && A > C ? 0 : B > C ? 1 : 2, s = Math.sign(k === 0 ? n0 : k === 1 ? n1 : n2) || 1, u = (k + 1) % 3, v = (k + 2) % 3, o = l[0] * 3; let size = 0; for (let i = 0; i < 4; i++) { X4[i] = (p[l[i] * 3 + u] - p[o + u]) * s; Y4[i] = p[l[i] * 3 + v] - p[o + v]; size = Math.max(size, Math.abs(X4[i]), Math.abs(Y4[i])); } const e = size * size * 1e-12; for (let i = 0; i < 4; i++) { const b = (i + 1) & 3, c = (i + 2) & 3; if ((X4[b] - X4[i]) * (Y4[c] - Y4[i]) - (Y4[b] - Y4[i]) * (X4[c] - X4[i]) <= e) return false; } return true; }
/** 三角形 { idx, face }。画面・書き出し・計算のどれも、必ずこれを使う */
export const trisOf = memo(g => {
  const F = faceCount(g), n = g.idx.length - 2 * F, idx = new Uint32Array(n * 3), face = new Uint32Array(n); let k = 0;
  for (let f = 0; f < F; f++) { const l = faceOf(g, f); if (l.length === 3) { idx.set(l, k * 3); face[k++] = f; } else if (l.length === 4 && quad(l, g.pos)) { idx[k * 3] = l[0]; idx[k * 3 + 1] = l[1]; idx[k * 3 + 2] = l[2]; face[k++] = f; idx[k * 3] = l[0]; idx[k * 3 + 1] = l[2]; idx[k * 3 + 2] = l[3]; face[k++] = f; } else for (const t of triangulate(l, g.pos)) { idx.set(t, k * 3); face[k++] = f; } }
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
export function buffers(g, deg = 30, uvs = null) {
  const T = trisOf(g), N = normalsOf(g), nv = g.pos.length / 3, F = faceCount(g), unit = new Float64Array(N.length); for (let f = 0; f < F; f++) { const l = Math.hypot(N[f * 3], N[f * 3 + 1], N[f * 3 + 2]) || 1; for (let k = 0; k < 3; k++) unit[f * 3 + k] = N[f * 3 + k] / l; }
  const head = new Int32Array(nv + 1); for (const v of g.idx) head[v + 1]++; for (let v = 0; v < nv; v++) head[v + 1] += head[v]; const at = head.slice(), list = new Int32Array(g.idx.length);
  for (let f = 0; f < F; f++) for (let i = g.off[f]; i < g.off[f + 1]; i++) list[at[g.idx[i]]++] = f;
  /* 頂点ごとに、もう作った描画用の頂点を鎖でつないで持ち、向き（と画像の場所）が同じものを使い回す */
  const cos = Math.cos(deg * Math.PI / 180) - 1e-9, n3 = T.idx.length, chain = new Int32Array(nv).fill(-1), link = new Int32Array(n3), from = new Int32Array(n3), P = new Float32Array(n3 * 3), M = new Float32Array(n3 * 3), Q = uvs && new Float32Array(n3 * 2), out = new Uint32Array(n3); let made = 0;
  for (let i = 0; i < n3; i++) {
    const v = T.idx[i], f = T.face[(i / 3) | 0], ux = unit[f * 3], uy = unit[f * 3 + 1], uz = unit[f * 3 + 2]; let x = 0, y = 0, z = 0; const a = head[v], b = head[v + 1];
    if (deg > 0 && b - a <= 256) for (let j = a; j < b; j++) { const q = list[j] * 3; if (unit[q] * ux + unit[q + 1] * uy + unit[q + 2] * uz >= cos) { x += N[q]; y += N[q + 1]; z += N[q + 2]; } }
    let l = Math.hypot(x, y, z); if (!l) { x = ux; y = uy; z = uz; l = Math.hypot(x, y, z); if (!l) { z = 1; l = 1; } } x = Math.fround(x / l); y = Math.fround(y / l); z = Math.fround(z / l);
    let n = chain[v]; while (n >= 0 && !(Math.abs(M[n * 3] - x) < 1e-5 && Math.abs(M[n * 3 + 1] - y) < 1e-5 && Math.abs(M[n * 3 + 2] - z) < 1e-5 && (!uvs || Math.abs(Q[n * 2] - uvs[i * 2]) < 1e-5 && Math.abs(Q[n * 2 + 1] - uvs[i * 2 + 1]) < 1e-5))) n = link[n];
    if (n < 0) { n = made++; link[n] = chain[v]; chain[v] = n; from[n] = v; M[n * 3] = x; M[n * 3 + 1] = y; M[n * 3 + 2] = z; P[n * 3] = g.pos[v * 3]; P[n * 3 + 1] = g.pos[v * 3 + 1]; P[n * 3 + 2] = g.pos[v * 3 + 2]; if (uvs) { Q[n * 2] = uvs[i * 2]; Q[n * 2 + 1] = uvs[i * 2 + 1]; } } out[i] = n;
  }
  return { position: P.slice(0, made * 3), normal: M.slice(0, made * 3), index: out, face: T.face, uv: uvs ? Q.slice(0, made * 2) : null };
}
/* 三角形の角ごとの、画像の中の場所（1 で画像 1 枚分）。wrap は { L: 質感ごとの { proj, size（横の長さ）, asp（縦 ÷ 横） }, s: 物の大きさの倍率 }。どの面でも裏返しにならない */
/** 三角形の角ごとの、面の角の番号（idx の並びでの場所） */
export const cornersOf = memo(g => { const T = trisOf(g), o = new Uint32Array(T.idx.length); for (let i = 0; i < o.length; i++) { const f = T.face[(i / 3) | 0], v = T.idx[i]; let c = g.off[f]; while (g.idx[c] !== v) c++; o[i] = c; } return o; });
function uvOf(g, wrap) {
  const own = g.uv && wrap.L.some(w => w?.proj === 'uv') ? cornersOf(g) : null;
  const T = trisOf(g), N = normalsOf(g), o = new Float32Array(T.idx.length * 2), b = boxOf(g), s = wrap.s, c = b.min.map((x, i) => (x + b.max[i]) / 2 * s[i]), r = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]) / 2 * Math.max(s[0], s[1]) || 1, P = v => [g.pos[v * 3] * s[0], g.pos[v * 3 + 1] * s[1], g.pos[v * 3 + 2] * s[2]];
  for (let t = 0; t < T.face.length; t++) { const f = T.face[t], w = wrap.L[fmOf(g, f)] ?? wrap.L[0]; if (!w) continue; if (w.proj === 'uv' && own) { for (let j = 0; j < 3; j++) { const c = own[t * 3 + j]; o[t * 6 + j * 2] = g.uv[c * 2]; o[t * 6 + j * 2 + 1] = g.uv[c * 2 + 1]; } continue; } const n = [N[f * 3] / s[0], N[f * 3 + 1] / s[1], N[f * 3 + 2] / s[2]], A = n.map(Math.abs), p = [0, 1, 2].map(k => P(T.idx[t * 3 + k])), z = w.size, up = A[2] > .72 * Math.hypot(...n); let k = A[0] >= A[1] && A[0] >= A[2] ? 0 : A[1] >= A[2] ? 1 : 2; if (w.proj === 'flat' || w.proj === 'tube' && up) k = 2; const g1 = n[k] < 0 ? -1 : 1;
    const round = w.proj === 'ball' || w.proj === 'tube' && !up, turns = Math.max(1, Math.round(2 * Math.PI * r / z)), mid = round && Math.atan2(p[0][1] + p[1][1] + p[2][1] - c[1] * 3, p[0][0] + p[1][0] + p[2][0] - c[0] * 3); for (let j = 0; j < 3; j++) { const q = p[j]; let u, v; if (round) { const x = q[0] - c[0], y = q[1] - c[1], h = q[2] - c[2]; let a = Math.hypot(x, y) < r * 1e-6 ? mid : Math.atan2(y, x); while (a - mid > Math.PI) a -= 2 * Math.PI; while (a - mid < -Math.PI) a += 2 * Math.PI; u = a / (2 * Math.PI) * turns; v = w.proj === 'ball' ? Math.asin(Math.max(-1, Math.min(1, h / (Math.hypot(x, y, h) || 1)))) / (2 * Math.PI) * turns : q[2] / z; } else { u = (k === 0 ? q[1] : k === 1 ? -q[0] : q[0]) * g1 / z; v = (k === 2 ? q[1] : q[2]) / z; } o[t * 6 + j * 2] = u; o[t * 6 + j * 2 + 1] = v / (w.asp || 1); } } return o;
}
/** 描くための並び（質感の番号ごとに groups に分ける）。wrap があれば、画像の場所 uv も付ける */
const kept = new WeakMap();
export function surface(g, deg = 30, wrap = null) { let m = kept.get(g); if (!m) kept.set(g, m = new Map()); const k = deg + (wrap ? JSON.stringify(wrap) : ''); if (!m.has(k)) { if (m.size > 3) m.clear(); m.set(k, surf(g, deg, wrap)); } return m.get(k); }
function surf(g, deg, wrap) {
  const b = buffers(g, deg, wrap && uvOf(g, wrap)), n = b.face.length; if (!g.fm) return { ...b, groups: [{ start: 0, count: n * 3, mat: 0 }] }; const at = new Map(); for (let t = 0; t < n; t++) { const m = g.fm[b.face[t]]; (at.get(m) ?? at.set(m, []).get(m)).push(t); }
  const index = new Uint32Array(n * 3), face = new Uint32Array(n), groups = []; let k = 0; for (const [m, l] of [...at].sort((x, y) => x[0] - y[0])) { groups.push({ start: k * 3, count: l.length * 3, mat: m }); for (const t of l) { index.set(b.index.subarray(t * 3, t * 3 + 3), k * 3); face[k++] = b.face[t]; } } return { ...b, index, face, groups };
}
export function volumeOf(g) { const t = trisOf(g).idx, p = g.pos; let s = 0; for (let i = 0; i < t.length; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3; s += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return s / 6; }
/** 同じ位置の頂点をまとめる。つぶれた三角形は捨てる。tris は 3 つずつの番号 */
export function weld(pos, tris) {
  const n = pos.length / 3, map = new Int32Array(n), out = []; let size = 16; while (size < n * 2) size *= 2; const tab = new Int32Array(size).fill(-1), f = new Float64Array(3), u = new Uint32Array(f.buffer);
  for (let v = 0; v < n; v++) { f[0] = pos[v * 3] + 0; f[1] = pos[v * 3 + 1] + 0; f[2] = pos[v * 3 + 2] + 0; let h = 0; for (let k = 0; k < 6; k++) h = Math.imul(h ^ u[k], 0x9e3779b1) ^ h >>> 15; h &= size - 1;
    for (;;) { const w = tab[h]; if (w < 0) { tab[h] = map[v] = out.length / 3; out.push(f[0], f[1], f[2]); break; } if (out[w * 3] === f[0] && out[w * 3 + 1] === f[1] && out[w * 3 + 2] === f[2]) { map[v] = w; break; } h = h + 1 & size - 1; } }
  const k = new Int32Array(tris.length), kept = []; let m = 0, lost = 0; for (let i = 0; i + 2 < tris.length; i += 3) { const a = map[tris[i]], b = map[tris[i + 1]], c = map[tris[i + 2]]; if (a === b || b === c || c === a) { lost++; continue; } k[m++] = a; k[m++] = b; k[m++] = c; kept.push(i / 3); }
  const off = new Int32Array(m / 3 + 1); for (let i = 0; i < off.length; i++) off[i] = i * 3; return { g: { pos: Float64Array.from(out), idx: k.slice(0, m), off }, lost, kept };
}
/* ---------- 保存の形：'VXG1'、頂点の数、面の数、番号の数、位置、面の切れ目、番号。'VXG2' は、最後に面の質感の番号が付く ---------- */
export function pack(g) {
  const v = g.pos.length / 3, f = faceCount(g), n = g.idx.length, base = 20 + v * 24 + f * 4 + n * 4, more = g.uv || g.sm, f4 = f + 3 & -4, b = new ArrayBuffer(!more ? base + (g.fm ? f : 0) : base + 4 + (g.fm ? f4 : 0) + (g.uv ? n * 8 : 0) + (g.sm ? n : 0));
  new Uint32Array(b, 0, 4).set([more ? 0x33475856 : g.fm ? 0x32475856 : 0x31475856, v, f, n]); new Float64Array(b, 16, v * 3).set(g.pos); new Int32Array(b, 16 + v * 24, f + 1).set(g.off); new Int32Array(b, 20 + v * 24 + f * 4, n).set(g.idx); if (!more) { if (g.fm) new Uint8Array(b, base).set(g.fm); return b; }
  /* 'VXG3' は、続けて、あるものの印（1 質感の番号、2 展開、4 切れ目）と、その中身 */ let at = base; new Uint32Array(b, at, 1)[0] = (g.fm ? 1 : 0) | (g.uv ? 2 : 0) | (g.sm ? 4 : 0); at += 4; if (g.fm) { new Uint8Array(b, at, f).set(g.fm); at += f4; } if (g.uv) { new Float32Array(b, at, n * 2).set(g.uv); at += n * 8; } if (g.sm) new Uint8Array(b, at, n).set(g.sm); return b;
}
export function unpack(b) {
  const bad = () => { throw new Error('形のデータが壊れています'); }; if (b.byteLength < 20) bad(); const [m, v, f, n] = new Uint32Array(b, 0, 4), end = 20 + v * 24 + f * 4 + n * 4; if (![0x31475856, 0x32475856, 0x33475856].includes(m) || b.byteLength < end) bad(); const has = m === 0x31475856 ? 0 : m === 0x32475856 ? 1 : b.byteLength >= end + 4 ? new Uint32Array(b.slice(end, end + 4))[0] : 8; if (has > 7) bad(); let at = m === 0x33475856 ? end + 4 : end; const f4 = m === 0x33475856 ? f + 3 & -4 : f; if (b.byteLength !== at + (has & 1 ? f4 : 0) + (has & 2 ? n * 8 : 0) + (has & 4 ? n : 0)) bad();
  const g = { pos: new Float64Array(b.slice(16, 16 + v * 24)), off: new Int32Array(b.slice(16 + v * 24, 20 + v * 24 + f * 4)), idx: new Int32Array(b.slice(20 + v * 24 + f * 4, end)) }; if (has & 1) { g.fm = new Uint8Array(b.slice(at, at + f)); at += f4; } if (has & 2) { g.uv = new Float32Array(b.slice(at, at + n * 8)); at += n * 8; } if (has & 4) g.sm = new Uint8Array(b.slice(at, at + n));
  let ok = g.off[0] === 0 && g.off[f] === n; for (let i = 0; i < f && ok; i++) if (g.off[i + 1] - g.off[i] < 3) ok = false; for (let i = 0; i < n && ok; i++) if (g.idx[i] < 0 || g.idx[i] >= v) ok = false; for (let i = 0; i < g.pos.length && ok; i++) if (!Number.isFinite(g.pos[i])) ok = false; for (let i = 0; g.uv && i < g.uv.length && ok; i++) if (!Number.isFinite(g.uv[i])) ok = false; if (!ok) bad(); return g;
}
/** 中身から作る名前。同じ形は 1 つだけ保存する */
export async function nameOf(g) { const h = await crypto.subtle.digest('SHA-256', pack(g)); return [...new Uint8Array(h, 0, 16)].map(x => x.toString(16).padStart(2, '0')).join(''); }
