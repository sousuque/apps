/* 三角形のつながりを調べる：開いた辺、3 枚以上の面が付く辺、1 点だけでつながる所、裏返った面。検査（check.js）と修復（repair.js）が使う */
import { BVH } from './bvh.js';
export class Union { constructor(n) { this.p = Int32Array.from({ length: n }, (_, i) => i); } find(i) { const p = this.p; while (p[i] !== i) { p[i] = p[p[i]]; i = p[i]; } return i; } join(a, b) { a = this.find(a); b = this.find(b); if (a !== b) this.p[Math.max(a, b)] = Math.min(a, b); } }
/** 辺の表。ea・eb は端の頂点（小さいほうが先）、cnt は付いている三角形の数、head・next で、その三角形の辺 h（三角形 h/3 の h%3 番目）をたどる */
export function edgeTable(T, nv) {
  const n = T.length; let size = 16; while (size < n * 2) size *= 2; const tab = new Int32Array(size).fill(-1), of = new Int32Array(n), next = new Int32Array(n), ea = [], eb = [], head = [], cnt = [];
  for (let h = 0; h < n; h++) { const a = T[h], b = T[h % 3 === 2 ? h - 2 : h + 1], x = Math.min(a, b), y = Math.max(a, b); let k = (Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b)) >>> 0; k = (k ^ k >>> 15) & size - 1; let e; while ((e = tab[k]) >= 0 && (ea[e] !== x || eb[e] !== y)) k = k + 1 & size - 1; if (e < 0) { e = tab[k] = ea.length; ea.push(x); eb.push(y); head.push(-1); cnt.push(0); } of[h] = e; next[h] = head[e]; head[e] = h; cnt[e]++; }
  return { of, next, ea, eb, head, cnt };
}
export function normals(P, T) { const o = new Float64Array(T.length); for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; o[i] = uy * vz - uz * vy; o[i + 1] = uz * vx - ux * vz; o[i + 2] = ux * vy - uy * vx; } return o; }
/* 原点 c から見た体積の 6 倍 */
const vol6 = (P, T, t, c) => { const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, d = T[t * 3 + 2] * 3, x = P[a] - c[0], y = P[a + 1] - c[1], z = P[a + 2] - c[2], ux = P[b] - c[0], uy = P[b + 1] - c[1], uz = P[b + 2] - c[2], vx = P[d] - c[0], vy = P[d + 1] - c[1], vz = P[d + 2] - c[2]; return x * (uy * vz - uz * vy) + y * (uz * vx - ux * vz) + z * (ux * vy - uy * vx); };
/** P は mm の位置、T は三角形（同じ位置の頂点は、まとめてあること） */
export function analyse(P, T) {
  const n = T.length / 3, nv = P.length / 3, E = edgeTable(T, nv), N = normals(P, T), bvh = new BVH(P, T), area = new Float64Array(n); for (let t = 0; t < n; t++) area[t] = Math.hypot(N[t * 3], N[t * 3 + 1], N[t * 3 + 2]) / 2;
  const open = [], many = []; E.cnt.forEach((c, e) => { if (c === 1) open.push(e); else if (c > 2) many.push(e); });
  /* ひと続きの面（sheet）。2 枚の三角形が付く辺だけをたどり、向きの食い違いを rel に入れる */
  const sheet = new Int32Array(n).fill(-1), rel = new Uint8Array(n), L = []; for (let s = 0; s < n; s++) { if (sheet[s] >= 0) continue; const k = L.length, l = [s]; sheet[s] = k; for (let i = 0; i < l.length; i++) { const t = l[i]; for (let h = t * 3; h < t * 3 + 3; h++) { const e = E.of[h]; if (E.cnt[e] !== 2) continue; const o = E.head[e] === h ? E.next[h] : E.head[e], u = Math.floor(o / 3); if (sheet[u] >= 0) continue; sheet[u] = k; rel[u] = T[o] === T[h] ? rel[t] ^ 1 : rel[t]; l.push(u); } } L.push({ tris: l, open: false }); }
  for (const e of open) L[sheet[Math.floor(E.head[e] / 3)]].open = true;
  const shell = new Union(L.length); for (const e of many) for (let h = E.head[e], a = sheet[Math.floor(h / 3)]; h >= 0; h = E.next[h]) shell.join(a, sheet[Math.floor(h / 3)]);
  /* それぞれの面の集まりを、単独で外向きにする。閉じていれば、面のすぐ外の点が囲まれているかで決める */
  const turn = new Uint8Array(n); L.forEach((q, k) => {
    let A = 0, back = 0, big = q.tris[0]; const c = [0, 0, 0], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const t of q.tris) { A += area[t]; if (rel[t]) back += area[t]; if (area[t] > area[big]) big = t; for (let j = 0; j < 3; j++) { const v = T[t * 3 + j] * 3; for (let i = 0; i < 3; i++) { const x = P[v + i]; c[i] += x; lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], x); } } } for (let i = 0; i < 3; i++) c[i] /= q.tris.length * 3;
    let V = 0; for (const t of q.tris) V += (rel[t] ? -1 : 1) * vol6(P, T, t, c); V /= 6; let rev; if (Math.abs(V) > .05 * A ** 1.5 / 10.63 || !q.open && Math.abs(V) > 1e-9 * A ** 1.5) rev = V < 0; else rev = back > A - back; for (const t of q.tris) turn[t] = rel[t] ^ +rev; Object.assign(q, { area: A, vol: Math.abs(V), lo, hi, big, dir: 1 });
  });
  /* ほかの形の中にすっぽり入っているものは、空洞の壁とみなして内向きが正しい */
  const mid = t => [0, 1, 2].map(i => (P[T[t * 3] * 3 + i] + P[T[t * 3 + 1] * 3 + i] + P[T[t * 3 + 2] * 3 + i]) / 3), inBox = (a, b) => [0, 1, 2].every(i => a.lo[i] > b.lo[i] && a.hi[i] < b.hi[i]);
  if (L.length > 1) L.forEach((q, k) => { let deep = 0; q.in = []; L.forEach((o, j) => { if (j === k || o.open || !inBox(q, o)) return; const pick = t => sheet[t] === j, pts = [q.big, ...[0, .5, .99].map(r => q.tris[Math.floor(r * q.tris.length)])]; if (pts.every(t => bvh.wind(mid(t), turn, pick) !== 0)) { deep++; q.in.push(j); } }); if (deep % 2) { q.dir = -1; for (const t of q.tris) turn[t] ^= 1; } });
  let vol = 0; for (const q of L) vol += q.dir * q.vol;
  return { P, T, n, nv, E, N, bvh, area, open, many, sheet, sheets: L, shell, turn, vol, mid, closed: !open.length && !many.length };
}
/** 1 点だけでつながっている頂点（開いた辺や、3 枚以上の辺の端は除く） */
export function pinches(A) {
  const { T, E, nv } = A, u = new Union(T.length), skip = new Uint8Array(nv); for (const l of [A.open, A.many]) for (const e of l) skip[E.ea[e]] = skip[E.eb[e]] = 1; const nx = h => h % 3 === 2 ? h - 2 : h + 1;
  E.cnt.forEach((c, e) => { const f = E.head[e]; for (let h = E.next[f]; h >= 0; h = E.next[h]) for (const [a, b] of T[h] === T[f] ? [[h, f], [nx(h), nx(f)]] : [[h, nx(f)], [nx(h), f]]) u.join(a, b); });
  const one = new Int32Array(nv).fill(-1), out = new Set(); for (let h = 0; h < T.length; h++) { const v = T[h], r = u.find(h); if (skip[v]) continue; if (one[v] < 0) one[v] = r; else if (one[v] !== r) out.add(v); } return [...out];
}
