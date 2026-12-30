/* 彫刻：面のつながりは変えず、頂点だけを動かす。画面には触れない。長さは、形の中の長さ（メートル）。
   触れた所だけを計算し直すので、面が多くても 1 回の筆は軽い */
import { trisOf, faceOf, faceCount } from './geo.js';
import { BVH } from './bvh.js';
export const BRUSHES = { draw: '盛る', carve: '削る', smooth: 'なめらかにする', grab: 'つかむ', pinch: 'つまむ', flat: '平らにする' };
const fall = (d2, r2) => { const x = 1 - d2 / r2; return x > 0 ? x * x : 0; };
/** 木を、動いた三角形の分だけ直せるようにしたもの */
export class LiveBVH extends BVH {
  constructor(P, T) { super(P, T); const n = this.kid.length / 2; this.up = new Int32Array(n).fill(-1); this.leaf = new Int32Array(T.length / 3); this.mark = new Uint32Array(n); this.turn = 0; for (let i = 0; i < n; i++) { const l = this.kid[i * 2], r = this.kid[i * 2 + 1]; if (l >= 0) { this.up[l] = i; this.up[r] = i; } else for (let j = -l - 1; j < r; j++) this.leaf[this.ord[j]] = i; } }
  /** L は動いた三角形の並び（先頭 n 個） */
  refit(L, n = L.length) { const { P, T, B, box, kid, ord, up, leaf, mark } = this; if (!kid.length) return; const turn = ++this.turn, stack = []; for (let i = 0; i < n; i++) { const t = L[i], a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3, o = t * 6; for (let k = 0; k < 3; k++) { const x = P[a + k], y = P[b + k], z = P[c + k]; B[o + k] = x < y ? x < z ? x : z : y < z ? y : z; B[o + 3 + k] = x > y ? x > z ? x : z : y > z ? y : z; } const l = leaf[t]; if (mark[l] !== turn) { mark[l] = turn; stack.push(l); } }
    for (const i of stack) { const s = -kid[i * 2] - 1, e = kid[i * 2 + 1], o = i * 6; for (let k = 0; k < 3; k++) { let lo = Infinity, hi = -Infinity; for (let j = s; j < e; j++) { const t = ord[j] * 6; if (B[t + k] < lo) lo = B[t + k]; if (B[t + 3 + k] > hi) hi = B[t + 3 + k]; } box[o + k] = lo; box[o + 3 + k] = hi; } }
    const seen = []; for (const i of stack) { let p = up[i]; while (p >= 0 && mark[p] !== turn) { mark[p] = turn; seen.push(p); p = up[p]; } } seen.sort((a, b) => b - a); /* 子の番号は、必ず親より大きい */ for (const i of seen) { const l = kid[i * 2] * 6, r = kid[i * 2 + 1] * 6, o = i * 6; for (let k = 0; k < 3; k++) { box[o + k] = Math.min(box[l + k], box[r + k]); box[o + 3 + k] = Math.max(box[l + 3 + k], box[r + 3 + k]); } } }
}
export class Sculpt {
  constructor(g) {
    this.g = g; const P = this.P = Float64Array.from(g.pos), T = this.T = trisOf(g).idx, n = this.n = P.length / 3, m = T.length / 3; this.bvh = new LiveBVH(P, T); const at = this.at = new Int32Array(n + 1); for (const v of T) at[v + 1]++; for (let i = 0; i < n; i++) at[i + 1] += at[i]; const fill = at.slice(), of = this.of = new Int32Array(T.length); for (let i = 0; i < T.length; i++) of[fill[T[i]]++] = (i / 3) | 0;
    /* となりの頂点。面の辺でつながるもの */ const N = Array.from({ length: n }, () => []); for (let f = 0; f < faceCount(g); f++) { const l = faceOf(g, f); for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; N[a].push(b); N[b].push(a); } } const nb = [], na = this.na = new Int32Array(n + 1); this.rim = new Uint8Array(n); for (let v = 0; v < n; v++) { const c = new Map(); for (const w of N[v]) c.set(w, (c.get(w) ?? 0) + 1); const edge = [...c].filter(x => x[1] === 1).map(x => x[0]); this.rim[v] = +(edge.length > 0); nb.push(...(edge.length ? edge : c.keys())); na[v + 1] = nb.length; } this.nb = Int32Array.from(nb);
    this.TN = new Float64Array(m * 3); this.VN = new Float32Array(n * 3); this.F = new Float32Array(n * 3); this.stampV = new Uint32Array(n); this.stampT = new Uint32Array(m); this.tick = 0; this.old = new Float64Array(n * 3); this.touched = new Uint8Array(n); this.log = []; this.near = new Int32Array(n); this.w = new Float64Array(n); this.tl = new Int32Array(m); this.vl = new Int32Array(n); this.all();
  }
  /* すべてを計算し直す */
  all() { const { T, n } = this; for (let t = 0; t < T.length / 3; t++) this.tn(t); for (let v = 0; v < n; v++) this.vn(v); this.F.set(this.P); }
  load(pos) { this.P.set(pos); this.bvh.refit(Uint32Array.from({ length: this.T.length / 3 }, (_, i) => i)); this.all(); }
  tn(t) { const { P, T, TN } = this, a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; TN[t * 3] = uy * vz - uz * vy; TN[t * 3 + 1] = uz * vx - ux * vz; TN[t * 3 + 2] = ux * vy - uy * vx; }
  vn(v) { const { at, of, TN, VN } = this; let x = 0, y = 0, z = 0; for (let i = at[v]; i < at[v + 1]; i++) { const t = of[i] * 3; x += TN[t]; y += TN[t + 1]; z += TN[t + 2]; } const l = Math.hypot(x, y, z) || 1; VN[v * 3] = x / l; VN[v * 3 + 1] = y / l; VN[v * 3 + 2] = z / l; }
  /** 光線が最初に当たる所。{ p, n, t } か null */
  hit(o, d) { let best = null; this.bvh.ray(o, d, 0, Infinity, (t, w) => { if (!best || w < best.w) best = { t, w }; }); if (!best) return null; const N = this.TN.subarray(best.t * 3, best.t * 3 + 3), l = Math.hypot(...N) || 1, s = N[0] * d[0] + N[1] * d[1] + N[2] * d[2] > 0 ? -1 : 1; return { p: o.map((x, k) => x + d[k] * best.w), n: [N[0] / l * s, N[1] / l * s, N[2] / l * s], t: best.t }; }
  /* p から r 以内の頂点を near に、重みを w に入れる。数を返す */
  gather(p, r) { const { P, T, stampV, near, w } = this, k = ++this.tick, r2 = r * r; let n = 0; this.bvh.near(p[0] - r, p[1] - r, p[2] - r, p[0] + r, p[1] + r, p[2] + r, t => { for (let i = t * 3; i < t * 3 + 3; i++) { const v = T[i]; if (stampV[v] === k) continue; stampV[v] = k; const x = P[v * 3] - p[0], y = P[v * 3 + 1] - p[1], z = P[v * 3 + 2] - p[2], d = x * x + y * y + z * z; if (d < r2) { near[n] = v; w[n++] = fall(d, r2); } } }); return n; }
  begin() { this.log = []; this.grip = null; }
  keep(v) { if (this.touched[v]) return; this.touched[v] = 1; this.log.push(v); for (let k = 0; k < 3; k++) this.old[v * 3 + k] = this.P[v * 3 + k]; }
  /* 動かした頂点 L（n 個）のまわりを計算し直す */
  settle(L, n) { const { at, of, T, tl, vl, stampT, stampV, F, P } = this; let k = ++this.tick, m = 0; for (let i = 0; i < n; i++) for (let j = at[L[i]]; j < at[L[i] + 1]; j++) { const t = of[j]; if (stampT[t] === k) continue; stampT[t] = k; tl[m++] = t; } for (let i = 0; i < m; i++) this.tn(tl[i]); this.bvh.refit(tl, m); k = ++this.tick; let c = 0; for (let i = 0; i < m; i++) for (let j = tl[i] * 3; j < tl[i] * 3 + 3; j++) { const v = T[j]; if (stampV[v] !== k) { stampV[v] = k; vl[c++] = v; } } for (let i = 0; i < c; i++) this.vn(vl[i]); for (let i = 0; i < n; i++) { const v = L[i] * 3; F[v] = P[v]; F[v + 1] = P[v + 1]; F[v + 2] = P[v + 2]; } }
  /** 筆を 1 回当てる。p は場所、r は半径、s は強さ（0〜1） */
  dab(kind, p, r, s) {
    const n = this.gather(p, r); if (!n) return 0; const { P, VN, near: L, w, na, nb, rim } = this; let x = 0, y = 0, z = 0, cx = 0, cy = 0, cz = 0, W = 0; for (let i = 0; i < n; i++) { const v = L[i] * 3, k = w[i]; x += VN[v] * k; y += VN[v + 1] * k; z += VN[v + 2] * k; cx += P[v] * k; cy += P[v + 1] * k; cz += P[v + 2] * k; W += k; } if (!(W > 0)) return 0; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; cx /= W; cy /= W; cz /= W; for (let i = 0; i < n; i++) this.keep(L[i]);
    if (kind === 'draw' || kind === 'carve') { const h = (kind === 'draw' ? 1 : -1) * s * r * .1; for (let i = 0; i < n; i++) { const v = L[i] * 3, k = w[i] * h; P[v] += x * k; P[v + 1] += y * k; P[v + 2] += z * k; } }
    else if (kind === 'smooth') { const Q = this.q ??= new Float64Array(this.n * 3); for (let i = 0; i < n; i++) { const v = L[i], a = na[v], b = na[v + 1]; let X = 0, Y = 0, Z = 0; for (let j = a; j < b; j++) { const u = nb[j] * 3; X += P[u]; Y += P[u + 1]; Z += P[u + 2]; } const c = b - a || 1, k = w[i] * s * (rim[v] ? .5 : 1); Q[i * 3] = (X / c - P[v * 3]) * k; Q[i * 3 + 1] = (Y / c - P[v * 3 + 1]) * k; Q[i * 3 + 2] = (Z / c - P[v * 3 + 2]) * k; } for (let i = 0; i < n; i++) { const v = L[i] * 3; P[v] += Q[i * 3]; P[v + 1] += Q[i * 3 + 1]; P[v + 2] += Q[i * 3 + 2]; } }
    else if (kind === 'pinch') { for (let i = 0; i < n; i++) { const v = L[i] * 3, a = p[0] - P[v], b = p[1] - P[v + 1], c = p[2] - P[v + 2], d = a * x + b * y + c * z, k = w[i] * s * .2; P[v] += (a - x * d) * k; P[v + 1] += (b - y * d) * k; P[v + 2] += (c - z * d) * k; } }
    else if (kind === 'flat') { for (let i = 0; i < n; i++) { const v = L[i] * 3, d = (P[v] - cx) * x + (P[v + 1] - cy) * y + (P[v + 2] - cz) * z, k = w[i] * s * .4 * d; P[v] -= x * k; P[v + 1] -= y * k; P[v + 2] -= z * k; } } this.settle(L, n); return n;
  }
  /** つかむ：始めに持つ範囲を決め、pull で、始めた所からの動きを渡す。何か所でも持てる */
  hold(p, r) { const n = this.gather(p, r); (this.grip ??= []).push({ v: this.near.slice(0, n), w: this.w.slice(0, n) }); for (let i = 0; i < n; i++) this.keep(this.near[i]); return n; }
  pull(moves) { const { P, old } = this, D = new Map(); this.grip.forEach((g, i) => { const d = moves[i]; g.v.forEach((v, j) => { let e = D.get(v); if (!e) D.set(v, e = [0, 0, 0]); for (let k = 0; k < 3; k++) e[k] += d[k] * g.w[j]; }); }); const L = Int32Array.from(D.keys()); for (const v of L) { const e = D.get(v); for (let k = 0; k < 3; k++) P[v * 3 + k] = old[v * 3 + k] + e[k]; } this.settle(L, L.length); }
  /** 1 筆を終える。{ v: 頂点, a: 前の位置, b: 後の位置 } か、何も変わらなければ null */
  end() { const v = Int32Array.from(this.log), a = new Float64Array(v.length * 3), b = new Float64Array(v.length * 3); v.forEach((x, i) => { for (let k = 0; k < 3; k++) { a[i * 3 + k] = this.old[x * 3 + k]; b[i * 3 + k] = this.P[x * 3 + k]; } this.touched[x] = 0; }); this.log = []; this.grip = null; return v.length ? { v, a, b } : null; }
}
/** 位置に、1 筆の前（back）か後の値を書いた写し */
export function patched(pos, e, back) { const o = Float64Array.from(pos), s = back ? e.a : e.b; e.v.forEach((v, i) => { o[v * 3] = s[i * 3]; o[v * 3 + 1] = s[i * 3 + 1]; o[v * 3 + 2] = s[i * 3 + 2]; }); return o; }
