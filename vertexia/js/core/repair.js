/* 修復：重なった頂点をまとめる、面の向きをそろえる、小さな穴をふさぐ。頂点は動かさず、四角形以上の面もそのまま残す */
import { geo, facesOf, inheritFm, inheritUv } from './geo.js';
import { triangulate } from './tri.js';
import { analyse } from './topo.js';
export const FIX = { merge: true, turn: true, fill: true, near: .01, hole: 10 };
const key = (a, b) => a < b ? a + ',' + b : b + ',' + a, pairs = l => l.map((a, i) => [a, l[(i + 1) % l.length]]);
/* 同じ頂点を 2 度通る面を分け、つぶれた面を捨てる */
function tidy(l) { l = l.filter((v, i) => v !== l[(i + 1) % l.length]); for (let i = 0; i < l.length; i++) { const j = l.indexOf(l[i], i + 1); if (j > 0) return [...tidy(l.slice(i, j)), ...tidy([...l.slice(0, i), ...l.slice(j)])]; } return l.length > 2 ? [l] : []; }
/* 穴を、面積の合計がいちばん小さくなるように三角形に分ける */
function patch(l, P) {
  const p = l.map(v => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]), n = l.length; if (n === 3) return [l]; const N = [0, 0, 0]; pairs(p).forEach(([a, b]) => { N[0] += (a[1] - b[1]) * (a[2] + b[2]); N[1] += (a[2] - b[2]) * (a[0] + b[0]); N[2] += (a[0] - b[0]) * (a[1] + b[1]); });
  const k = Math.hypot(...N), h = p.map(q => k ? (q[0] * N[0] + q[1] * N[1] + q[2] * N[2]) / k : 0); if (k > 1e-9 && Math.max(...h) - Math.min(...h) < 1e-3) return [l]; if (n > 80) return triangulate(l, P);
  const A = (a, b, c) => { const u = p[b].map((x, i) => x - p[a][i]), v = p[c].map((x, i) => x - p[a][i]); return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); }, W = new Float64Array(n * n), S = new Int32Array(n * n); for (let d = 2; d < n; d++) for (let i = 0; i + d < n; i++) { const j = i + d; W[i * n + j] = Infinity; for (let m = i + 1; m < j; m++) { const w = W[i * n + m] + W[m * n + j] + A(i, m, j); if (w < W[i * n + j]) { W[i * n + j] = w; S[i * n + j] = m; } } }
  const out = [], go = (i, j) => { if (j - i < 2) return; const m = S[i * n + j]; out.push([l[i], l[m], l[j]]); go(i, m); go(m, j); }; go(0, n - 1); return out;
}
/** g を直した形と、直した数を返す。m は世界の行列（16 個）。距離は mm */
export function repair(g, m, opt = {}, flip = false) {
  const o = { ...FIX, ...opt }, n = g.pos.length / 3, P = new Float64Array(n * 3), e = m, log = { merged: 0, removed: 0, turned: 0, filled: 0, joined: 0, left: 0 }; for (let i = 0; i < n * 3; i += 3) for (let j = 0; j < 3; j++) P[i + j] = (e[j] * g.pos[i] + e[4 + j] * g.pos[i + 1] + e[8 + j] * g.pos[i + 2] + e[12 + j]) * 1000;
  let F = facesOf(g), to = v => v; const at = v => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], cell = Math.max(o.near, 1e-7), grid = () => { const G = new Map(), k = (x, y, z) => x + ',' + y + ',' + z, c = v => at(v).map(x => Math.floor(x / cell)); return { put(v) { const q = k(...c(v)); (G.get(q) ?? G.set(q, []).get(q)).push(v); }, *near(v) { const [x, y, z] = c(v); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) yield* G.get(k(x + a, y + b, z + d)) ?? []; } }; }, dist = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
  const uses = () => { const U = new Map(); F.forEach((l, f) => { for (const [a, b] of pairs(l)) { const k = key(a, b); (U.get(k) ?? U.set(k, []).get(k)).push([f, a, b]); } }); return U; }, drop = S => { log.removed += S.size; F = F.filter((_, f) => !S.has(f)); };
  if (o.merge) {
    const map = new Int32Array(n).fill(-1), G = grid(); for (const l of F) for (const v of l) { if (map[v] >= 0) continue; let best = -1, d = o.near; for (const w of G.near(v)) { const x = dist(v, w); if (x <= d) { best = w; d = x; } } if (best < 0) { map[v] = v; G.put(v); } else { map[v] = best; log.merged++; } } to = v => map[v];
    F = F.flatMap(l => { const r = tidy(l.map(v => map[v])); if (!r.length) log.removed++; return r; });
    /* まったく同じ所にある面。同じ向きなら 1 枚にし、背中合わせで、まわりがほかの面で閉じるなら両方消す */
    const U = uses(), same = new Map(), kill = new Set(); F.forEach((l, f) => { const k = [...l].sort((a, b) => a - b).join(); (same.get(k) ?? same.set(k, []).get(k)).push(f); }); for (const L of same.values()) { if (L.length < 2) continue; const d = f => { const i = F[f].indexOf(Math.min(...F[f])), l = F[f]; return l[(i + 1) % l.length] < l[(i + l.length - 1) % l.length]; }, A = L.filter(d), B = L.filter(f => !d(f)); for (const l of [A, B]) for (const f of l.splice(1)) kill.add(f); if (A.length && B.length && pairs(F[A[0]]).every(([a, b]) => U.get(key(a, b)).length >= 4)) { kill.add(A[0]); kill.add(B[0]); } } if (kill.size) drop(kill);
  }
  /* 向きをそろえる。裏返す面の番号を返す */
  const orient = () => { const T = [], of = []; F.forEach((l, f) => { for (const t of triangulate(l, P)) { T.push(...t); of.push(f); } }); const A = analyse(P, Int32Array.from(T)), w = new Float64Array(F.length); of.forEach((f, t) => { w[f] += (A.turn[t] ? 1 : -1) * (A.area[t] + 1e-12); }); let c = 0; F = F.map((l, f) => { if (w[f] <= 0) return l; c++; return [...l].reverse(); }); return c; };
  if (flip) F = F.map(l => [...l].reverse()); if (o.turn || o.fill) log.turned = orient();
  if (o.fill) {
    /* 辺の途中に、となりの面の頂点が載っている所をつなぐ */
    for (let r = 0; r < 6; r++) { const O = [...uses().values()].filter(x => x.length === 1).map(x => x[0]); if (!O.length) break; const V = [...new Set(O.flatMap(x => [x[1], x[2]]))].map(v => [v, ...at(v)]).sort((a, b) => a[1] - b[1]), put = new Map(); let c = 0; for (const [f, a, b] of O) { const A = at(a), B = at(b), d = B.map((x, i) => x - A[i]), L = Math.hypot(...d); if (L <= o.near) continue; const lo = Math.min(A[0], B[0]) - o.near, hi = Math.max(A[0], B[0]) + o.near; let i = 0, j = V.length; while (i < j) { const k = i + j >> 1; if (V[k][1] < lo) i = k + 1; else j = k; } const on = []; for (; i < V.length && V[i][1] <= hi; i++) { const [v, x, y, z] = V[i]; if (F[f].includes(v)) continue; const t = ((x - A[0]) * d[0] + (y - A[1]) * d[1] + (z - A[2]) * d[2]) / (L * L); if (t * L <= o.near || (1 - t) * L <= o.near) continue; if (Math.hypot(x - A[0] - d[0] * t, y - A[1] - d[1] * t, z - A[2] - d[2] * t) <= o.near) on.push([t, v]); } if (on.length) { on.sort((x, y) => x[0] - y[0]); (put.get(f) ?? put.set(f, new Map()).get(f)).set(a + ',' + b, on.map(x => x[1])); c += on.length; } }
      if (!c) break; log.joined += c; F = F.flatMap((l, f) => { const q = put.get(f); return q ? tidy(pairs(l).flatMap(([a, b]) => [a, ...q.get(a + ',' + b) ?? []])) : [l]; }); }
    /* 3 枚以上の面が付く辺から、片側だけでぶら下がっている面 */
    for (let r = 0; r < 10; r++) { const U = uses(), fin = new Set(); F.forEach((l, f) => { let a = false, b = false; for (const [x, y] of pairs(l)) { const c = U.get(key(x, y)).length; a ||= c === 1; b ||= c > 2; } if (a && b) fin.add(f); }); if (!fin.size) break; drop(fin); }
    orient(); const next = new Map(); for (const x of uses().values()) if (x.length === 1) { const [f, a, b] = x[0]; (next.get(b) ?? next.set(b, []).get(b)).push([a, f]); }
    const loops = []; for (const s of next.keys()) while (next.get(s).length) { const path = [s], of = []; let v = s; for (; ;) { const q = next.get(v)?.pop(); if (!q) { log.left += path.length - 1; break; } const i = path.indexOf(q[0]); of.push(q[1]); if (i >= 0) { loops.push({ l: path.slice(i), of: of.slice(i) }); path.length = i + 1; of.length = i; v = q[0]; if (!i) break; } else { path.push(q[0]); v = q[0]; } } }
    for (const { l, of } of loops) { const b = [0, 1, 2].map(k => { const c = l.map(v => P[v * 3 + k]); return Math.max(...c) - Math.min(...c); }); if (l.length < 3 || Math.hypot(...b) > o.hole || new Set(of).size === 1 && F[of[0]].length === l.length) { log.left += l.length; continue; } F.push(...patch(l, P)); log.filled++; }
    orient();
  } else { for (const x of uses().values()) if (x.length === 1) log.left++; }
  if (flip) F = F.map(l => [...l].reverse()); const fm = inheritFm(g, F, to), uv = inheritUv(g, F, to), map = new Map(), pos = []; F = F.map(l => l.map(v => { let w = map.get(v); if (w === undefined) { map.set(v, w = map.size); pos.push(g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]); } return w; })); const same = !log.merged && !log.removed && !log.turned && !log.filled && !log.joined; return { g: same || !F.length ? g : { ...geo(pos, F, fm), ...(uv ? { uv } : {}) }, log, same: same || !F.length };
}
