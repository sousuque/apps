/* 印刷前の検査。画面には触れない。長さはすべて mm で計算し、場所（at・tris・lines・box）はメートルで返す */
import { trisOf, weld } from './geo.js';
import { analyse, pinches, Union } from './topo.js';
/* 種類：[名前, 重さ（2 直さないと印刷できないことが多い、1 仕上がりに注意）, 説明] */
export const KINDS = {
  open: ['閉じていない所', 2, '面が足りず、中と外の区別がつきません'],
  edge: ['成り立たない所', 2, '1 つの辺に 3 枚以上の面が付くか、1 点だけでつながっています'],
  flip: ['裏返った面', 2, '面の表が内側を向いています'],
  cross: ['面の交差', 2, '1 つの物の中で、面が突き抜けています。部品の重なりなら、「足す」でまとめられます'],
  size: ['造形台より大きい', 2, '造形台の大きさに収まりません'],
  out: ['造形台からのはみ出し', 2, '場所を動かせば収まります'],
  float: ['造形台から離れている', 1, '底が造形台に付いていません'],
  overlap: ['物どうしの重なり', 1, '「足す」で 1 つにまとめると確実です'],
  thin: ['薄い壁', 1, '印刷できないか、折れやすい厚さです'],
  over: ['急な張り出し', 1, '下からの支えが必要です'],
  small: ['離れた小さな部品', 1, 'ほかとつながっていない小さなかけらです'],
};
export const DEF = { wall: .8, angle: 45, small: 3, bed: [220, 220, 250] };
const EPS = 1e-4, cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 物を、mm の世界の位置の三角形にする。p は { g, m（16 個の行列）, flip } */
export function solidOf(p) { const e = p.m, s = p.g.pos, P = new Float64Array(s.length); for (let i = 0; i < s.length; i += 3) for (let j = 0; j < 3; j++) P[i + j] = (e[j] * s[i] + e[4 + j] * s[i + 1] + e[8 + j] * s[i + 2] + e[12 + j]) * 1000; let T = trisOf(p.g).idx; if (p.flip) { T = T.slice(); for (let i = 0; i < T.length; i += 3) { const t = T[i]; T[i] = T[i + 1]; T[i + 1] = t; } } const { g } = weld(P, T); return { P: g.pos, T: g.idx }; }
/* 2 つの三角形が突き抜けていれば、交わる線の両端を返す。触れているだけ、同じ面に乗っているだけなら null */
function pierce(A, a, B, b) {
  const get = (S, t) => [0, 1, 2].map(k => { const v = S.T[t * 3 + k] * 3; return [S.P[v], S.P[v + 1], S.P[v + 2]]; }), nor = (S, t) => { const k = 2 * S.area[t]; return k > 1e-9 ? [S.N[t * 3] / k, S.N[t * 3 + 1] / k, S.N[t * 3 + 2] / k] : null; }, na = nor(A, a), nb = nor(B, b); if (!na || !nb) return null;
  const pa = get(A, a), pb = get(B, b), side = (n, o, l) => { const c = dot(n, o); return l.map(p => { const d = dot(n, p) - c; return Math.abs(d) < EPS ? 0 : d; }); }, da = side(nb, pb[0], pa), db = side(na, pa[0], pb), thru = d => d.some(x => x > 0) && d.some(x => x < 0); if (!thru(da) || !thru(db)) return null;
  const D = cross3(na, nb), l = Math.hypot(...D); if (l < 1e-9) return null; const u = D.map(x => x / l), ends = (p, d) => { const r = []; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (!d[i]) r.push(p[i]); if (d[i] * d[j] < 0) { const k = d[i] / (d[i] - d[j]); r.push(p[i].map((x, c) => x + (p[j][c] - x) * k)); } } r.sort((x, y) => dot(x, u) - dot(y, u)); return [r[0], r.at(-1)]; };
  const [a0, a1] = ends(pa, da), [b0, b1] = ends(pb, db), s = dot(a0, u) > dot(b0, u) ? a0 : b0, e = dot(a1, u) < dot(b1, u) ? a1 : b1; return dot(e, u) - dot(s, u) > EPS * 5 ? [s, e] : null;
}
/** parts は { id, root（いちばん外の親）, name, g, m, flip } の並び。戻り値 { issues, parts, volume, area, size } */
export function inspect(parts, opt = {}) {
  const o = { ...DEF, ...opt }, issues = [], M = parts.map(p => ({ ...p, ...analyse(...Object.values(solidOf(p))) })).filter(p => p.n), box = () => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }), into = (b, p) => { for (let i = 0; i < 3; i++) { b.min[i] = Math.min(b.min[i], p[i]); b.max[i] = Math.max(b.max[i], p[i]); } return b; }, m = l => l.map(x => x / 1000);
  for (const p of M) { p.box = box(); for (let t = 0; t < p.T.length; t++) { const v = p.T[t] * 3; into(p.box, [p.P[v], p.P[v + 1], p.P[v + 2]]); } }
  const vert = (S, v) => [S.P[v * 3], S.P[v * 3 + 1], S.P[v * 3 + 2]], tri = (S, t) => [0, 1, 2].flatMap(k => vert(S, S.T[t * 3 + k])), nor = (S, t) => { const k = (S.turn[t] ? -1 : 1) / (2 * S.area[t] || 1); return [S.N[t * 3] * k, S.N[t * 3 + 1] * k, S.N[t * 3 + 2] * k]; };
  /* tris・lines・pts は mm の座標を並べたもの。at を渡さなければ、枠の真ん中 */
  const add = (kind, S, { tris = [], lines = [], pts = [], at, n, ...more }) => { const b = box(); for (const l of [tris, lines, pts]) for (let i = 0; i < l.length; i += 3) into(b, [l[i], l[i + 1], l[i + 2]]); if (b.min[0] === Infinity) Object.assign(b, S.box); issues.push({ kind, ids: [].concat(more.ids ?? S.id), at: m(at ?? b.min.map((x, i) => (x + b.max[i]) / 2)), dir: n ?? null, tris: Float32Array.from(tris, x => x / 1000), lines: Float32Array.from(lines, x => x / 1000), pts: Float32Array.from(pts, x => x / 1000), box: { min: m(b.min), max: m(b.max) }, ...more, ids: [].concat(more.ids ?? S.id) }); };
  /* 頂点でつながった集まりに分ける。keys(i) は、i 番目が触れる頂点 */
  const groups = (n, nv, keys) => { const u = new Union(n), at = new Map(); for (let i = 0; i < n; i++) for (const v of keys(i)) { const q = at.get(v); if (q === undefined) at.set(v, i); else u.join(i, q); } const r = new Map(); for (let i = 0; i < n; i++) { const k = u.find(i); (r.get(k) ?? r.set(k, []).get(k)).push(i); } return [...r.values()]; };
  const solid = M.filter(p => p.closed), inside = (p, q, skip) => solid.some(S => S !== skip && [0, 1, 2].every(i => q[i] >= S.box.min[i] && q[i] <= S.box.max[i]) && S.bvh.wind(q, S.turn) > 0);

  for (const S of M) {
    const { E, T, P } = S, ends = l => l.flatMap(e => [...vert(S, E.ea[e]), ...vert(S, E.eb[e])]), out = l => { const s = [0, 0, 0]; for (const e of l) for (let h = E.head[e]; h >= 0; h = E.next[h]) { const v = nor(S, Math.floor(h / 3)); for (let i = 0; i < 3; i++) s[i] += v[i]; } return s; };
    for (const l of groups(S.open.length, S.nv, i => [E.ea[S.open[i]], E.eb[S.open[i]]])) { const L = l.map(i => S.open[i]); add('open', S, { lines: ends(L), n: out(L), count: L.length }); }
    for (const l of groups(S.many.length, S.nv, i => [E.ea[S.many[i]], E.eb[S.many[i]]])) { const L = l.map(i => S.many[i]); add('edge', S, { lines: ends(L), n: out(L), count: L.length }); } for (const v of pinches(S)) add('edge', S, { pts: vert(S, v), count: 1, point: true });
    const bad = []; for (let t = 0; t < S.n; t++) if (S.turn[t] && S.area[t] > 1e-12) bad.push(t); for (const l of groups(bad.length, S.nv, i => [T[bad[i] * 3], T[bad[i] * 3 + 1], T[bad[i] * 3 + 2]])) { const L = l.map(i => bad[i]); add('flip', S, { tris: L.flatMap(t => tri(S, t)), n: nor(S, L[0]), count: L.length, all: L.length === S.n }); }
    /* 自分どうしの交差 */
    const X = []; for (let t = 0; t < S.n && X.length < 2e4; t++) { const b = S.bvh.B, c = t * 6; S.bvh.near(b[c], b[c + 1], b[c + 2], b[c + 3], b[c + 4], b[c + 5], u => { if (u <= t) return; const a = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], q = [T[u * 3], T[u * 3 + 1], T[u * 3 + 2]], same = a.filter(v => q.includes(v)); if (same.length === 3) return; if (same.length === 2) { const l = S.area[t] * S.area[u] * 4; if (l > 1e-8 && (S.N[t * 3] * S.N[u * 3] + S.N[t * 3 + 1] * S.N[u * 3 + 1] + S.N[t * 3 + 2] * S.N[u * 3 + 2]) / l < -1 + 1e-10) { const [i, j] = same.map(v => vert(S, v)), w = v => { const e = j.map((x, k) => x - i[k]), p = vert(S, v).map((x, k) => x - i[k]), r = dot(p, e) / dot(e, e); return p.map((x, k) => x - e[k] * r); }; if (dot(w(a.find(v => !same.includes(v))), w(q.find(v => !same.includes(v)))) > 0) X.push([t, u, i, j]); } return; } const r = pierce(S, t, S, u); if (r) X.push([t, u, ...r]); }); }
    for (const l of groups(X.length, S.nv, i => [...X[i].slice(0, 2).flatMap(t => [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]])])) { const L = l.map(i => X[i]); add('cross', S, { lines: L.flatMap(x => [...x[2], ...x[3]]), tris: [...new Set(L.flatMap(x => [x[0], x[1]]))].slice(0, 5000).flatMap(t => tri(S, t)), at: L[0][2].map((x, i) => (x + L[0][3][i]) / 2), n: nor(S, L[0][0]), count: L.length }); } S.crossed = X.length > 0;
  }

  /* 物どうしの重なり。突き抜けている面がなくても、中に入っていれば重なっている */
  const touch = new Map(M.map(p => [p.id, new Set()]));
  for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) { const A = M[i], B = M[j]; if ([0, 1, 2].some(k => A.box.min[k] > B.box.max[k] + .02 || B.box.min[k] > A.box.max[k] + .02)) continue; const [s, b] = A.n < B.n ? [A, B] : [B, A], lines = []; for (let t = 0; t < s.n && lines.length < 6e4; t++) { const q = s.bvh.B, c = t * 6; b.bvh.near(q[c], q[c + 1], q[c + 2], q[c + 3], q[c + 4], q[c + 5], u => { const r = pierce(s, t, b, u); if (r) lines.push(...r[0], ...r[1]); }); }
    const deep = (x, y) => { if (!y.closed) return null; const step = Math.max(1, Math.floor(x.n / 64)); for (let t = 0; t < x.n; t += step) { const c = x.mid(t), n = nor(x, t), q = c.map((v, k) => v - n[k] * .01); if (y.bvh.wind(q, y.turn) > 0 && (!x.closed || x.bvh.wind(q, x.turn) > 0)) return c; } return null; }; let at = null; if (!lines.length) at = deep(s, b) ?? deep(b, s); if (lines.length || at) { touch.get(A.id).add(B); touch.get(B.id).add(A); add('overlap', A, { ids: [A.id, B.id], lines, ...(at ? { at, tris: Array.from({ length: Math.min(s.n, 5000) }, (_, t) => tri(s, t)).flat() } : {}), count: lines.length / 6 || 1 }); } }

  /* 大きな三角形は小さく分けて調べる */
  const many = M.reduce((s, p) => s + p.sheets.length, 0) > 1, total = M.reduce((s, p) => s + p.sheets.reduce((a, q) => a + q.area, 0), 0), step = Math.max(1, Math.sqrt(total / 3e4));
  const patches = (S, t, fn) => { const [a, b, c] = [0, 1, 2].map(k => vert(S, S.T[t * 3 + k])), k = Math.min(48, Math.max(1, Math.ceil(Math.sqrt(S.area[t] * 2) / step))), at = (i, j) => a.map((x, d) => x + (b[d] - x) * i / k + (c[d] - x) * j / k); for (let i = 0; i < k; i++) for (let j = 0; i + j < k; j++) { fn([at(i, j), at(i + 1, j), at(i, j + 1)]); if (i + j + 2 <= k) fn([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]); } }, cen = q => [0, 1, 2].map(d => (q[0][d] + q[1][d] + q[2][d]) / 3);
  for (const S of M) {
    const { T, E } = S;
    /* p のまわり r の中で、三角形 a から b まで面づたいに行けるか。行けるなら、薄いのではなく、とがった角 */
    const linked = (a, b, p, r) => { const seen = new Set([a]), l = [a]; for (let i = 0; i < l.length && i < 3000; i++) for (let h = l[i] * 3; h < l[i] * 3 + 3; h++) for (let x = E.head[E.of[h]]; x >= 0; x = E.next[x]) { const u = Math.floor(x / 3); if (seen.has(u)) continue; seen.add(u); const c = u * 6, B = S.bvh.B; let d = 0; for (let k = 0; k < 3; k++) d += Math.max(0, B[c + k] - p[k], p[k] - B[c + 3 + k]) ** 2; if (d > r * r) continue; if (u === b) return true; l.push(u); } return false; };
    const lim = o.wall * .98, thin = [], look = (p, n, t, tri) => { let best = null; S.bvh.ray(p, n.map(x => -x), 1e-3, lim, (u, w, s) => { if (u !== t && (!best || w < best[1])) best = [u, w, s]; }); if (!best) return; const [u, w, s] = best; if (s > 0 === !!S.turn[u]) return; const c = dot(n, nor(S, u)); if (c > -.17 || S.area[u] < 1e-9) return; if (c > -.866 && linked(t, u, p, w * 3)) return; if (many && M.length > 1 && (inside(S, p.map((x, k) => x + n[k] * .02), S) || inside(S, p.map((x, k) => x - n[k] * (w + .02)), S))) return; thin.push({ t, u, w, p, n, tri }); };
    for (let t = 0; t < S.n; t++) { if (S.area[t] < 1e-6) continue; const n = nor(S, t); patches(S, t, q => look(cen(q), n, t, q)); }
    if (S.nv < 2e5) { const A = new Float64Array(S.nv * 3), f = new Int32Array(S.nv).fill(-1); for (let t = 0; t < S.n; t++) { if (S.area[t] < 1e-9) continue; const n = nor(S, t); for (let k = 0; k < 3; k++) { const v = T[t * 3 + k], P = [0, 1, 2].map(j => vert(S, T[t * 3 + (k + j) % 3])), a = P[1].map((x, i) => x - P[0][i]), b = P[2].map((x, i) => x - P[0][i]), w = Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (Math.hypot(...a) * Math.hypot(...b) || 1)))); f[v] = t; for (let i = 0; i < 3; i++) A[v * 3 + i] += n[i] * w; } }
        for (let v = 0; v < S.nv; v++) { const n = [A[v * 3], A[v * 3 + 1], A[v * 3 + 2]], l = Math.hypot(...n); if (f[v] < 0 || l < 1e-6) continue; const t = f[v], p = vert(S, v), c = S.mid(t); look(p, n.map(x => x / l), t, [0, 1, 2].map(k => { const q = vert(S, T[t * 3 + k]), d = Math.min(1, .5 / (Math.hypot(...q.map((x, i) => x - p[i])) || 1)); return q.map((x, i) => p[i] + (x - p[i]) * d); })); } }
    for (const l of groups(thin.length, S.nv, i => [thin[i].t, thin[i].u].flatMap(t => [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]]))) { const L = l.map(i => thin[i]), b = L.reduce((a, x) => x.w < a.w ? x : a); add('thin', S, { tris: L.flatMap(x => x.tri.flat()), at: b.p, n: b.n, value: b.w, count: L.length }); }
    /* 張り出し。造形台やほかの物に載っている所は除く */
    const z = -Math.sin(Math.min(89.4, o.angle + .5) * Math.PI / 180), over = []; for (let t = 0; t < S.n; t++) { if (S.area[t] < 1e-9) continue; const n = nor(S, t); if (n[2] >= z) continue; if ([0, 1, 2].every(k => S.P[T[t * 3 + k] * 3 + 2] < .02)) continue; patches(S, t, q => { if (many && inside(S, cen(q).map((x, k) => x + n[k] * .02))) return; over.push({ t, q, n, a: Math.hypot(...cross3(q[1].map((x, k) => x - q[0][k]), q[2].map((x, k) => x - q[0][k]))) / 2 }); }); }
    for (const l of groups(over.length, S.nv, i => [T[over[i].t * 3], T[over[i].t * 3 + 1], T[over[i].t * 3 + 2]])) { const L = l.map(i => over[i]), A = L.reduce((s, x) => s + x.a, 0); if (A < .5) continue; const b = L.reduce((a, x) => x.n[2] < a.n[2] - 1e-6 ? x : a), n = [0, 0, 0]; for (const x of L) for (let k = 0; k < 3; k++) n[k] += x.n[k] * x.a; add('over', S, { tris: L.flatMap(x => x.q.flat()), at: cen(b.q), n, value: Math.asin(Math.min(1, -b.n[2])) * 180 / Math.PI, area: A, count: L.length }); }
    /* 離れた小さなかけら */
    const sh = new Map(); S.sheets.forEach((q, k) => { const r = S.shell.find(k); (sh.get(r) ?? sh.set(r, []).get(r)).push(q); }); if (sh.size > 1) { const l = [...sh.values()].map(q => ({ q, len: Math.hypot(...[0, 1, 2].map(i => Math.max(...q.map(x => x.hi[i])) - Math.min(...q.map(x => x.lo[i])))) })), max = Math.max(...l.map(x => x.len)); for (const { q, len } of l) { if (len >= o.small || len >= max * .5 || q.some(x => x.dir < 0)) continue; const mine = new Set(q.flatMap(x => x.tris)); let near = false; for (const t of mine) { const c = t * 6, B = S.bvh.B; S.bvh.near(B[c] - .01, B[c + 1] - .01, B[c + 2] - .01, B[c + 3] + .01, B[c + 4] + .01, B[c + 5] + .01, u => { if (!near && !mine.has(u)) near = [0, 1, 2].some(k => gap(vert(S, T[t * 3 + k]), S, u) < .01) || [0, 1, 2].some(k => gap(vert(S, T[u * 3 + k]), S, t) < .01) || !!pierce(S, t, S, u); }); if (near) break; } if (!near) add('small', S, { tris: [...mine].flatMap(t => tri(S, t)), value: len, count: 1 }); } }
  }
  function gap(p, S, t) { const [a, b, c] = [0, 1, 2].map(k => vert(S, S.T[t * 3 + k])), n = nor(S, t), h = dot(n, p) - dot(n, a), q = p.map((x, k) => x - n[k] * h), sub = (x, y) => x.map((v, k) => v - y[k]), s = [[a, b], [b, c], [c, a]].map(([x, y]) => dot(cross3(sub(y, x), sub(q, x)), n)); if (s.every(x => x >= 0) || s.every(x => x <= 0)) return Math.abs(h); return Math.min(...[[a, b], [b, c], [c, a]].map(([x, y]) => { const e = sub(y, x), r = Math.max(0, Math.min(1, dot(sub(p, x), e) / (dot(e, e) || 1))); return Math.hypot(...sub(p, x.map((v, k) => v + e[k] * r))); })); }

  /* 造形台。いちばん外の親ごとに見る */
  const roots = new Map(); for (const S of M) (roots.get(S.root ?? S.id) ?? roots.set(S.root ?? S.id, []).get(S.root ?? S.id)).push(S);
  for (const [id, l] of roots) { const b = l.reduce((b, S) => into(into(b, S.box.min), S.box.max), box()), s = b.max.map((x, i) => x - b.min[i]), [w, d, h] = o.bed, one = { id: l[0].id, box: b }, more = { ids: l.map(S => S.id), root: id, size: s }; if (!(s[0] <= w + .01 && s[1] <= d + .01 || s[1] <= w + .01 && s[0] <= d + .01) || s[2] > h + .01) add('size', one, more); else if (b.min[0] < -w / 2 - .01 || b.max[0] > w / 2 + .01 || b.min[1] < -d / 2 - .01 || b.max[1] > d / 2 + .01 || b.min[2] < -.01) add('out', one, { ...more, below: b.min[2] < -.01 });
    if (b.min[2] > .01 && !l.some(S => [...touch.get(S.id)].some(x => !l.includes(x)))) { let held = false; for (const S of l) for (let t = 0; t < S.n && !held; t++) if ([0, 1, 2].every(k => S.P[S.T[t * 3 + k] * 3 + 2] < b.min[2] + .02)) held = inside(S, S.mid(t).map((x, k) => k === 2 ? x - .02 : x), S); if (!held) add('float', one, { ...more, value: b.min[2] }); } }

  const order = Object.keys(KINDS); issues.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (a.kind === 'thin' ? a.value - b.value : (b.area ?? b.count ?? 0) - (a.area ?? a.count ?? 0)));
  return { issues, parts: M.map(S => ({ id: S.id, name: S.name, closed: S.closed, volume: S.vol, tris: S.n, shells: S.sheets.length })), volume: M.reduce((s, S) => s + S.vol, 0), area: total, closed: M.every(S => S.closed) };
}
