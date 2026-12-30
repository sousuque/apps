// 頂点・辺・面の編集。どれも Mesh の変更の途中（open〜close の間）に呼ぶ。DOM を使わない
// 幅を決めながら使うもの（差し込み・面取り）は { verts, dir, max } を返す。頂点 verts[i] の位置は、元の位置 + 幅 × dir[i]。max は、形がつぶれない最大の幅
import { Refuse } from './doc.js';
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a); return l ? mul(a, 1 / l) : [0, 0, 0]; };
const uniq = l => l.filter((v, i) => v !== l[(i + l.length - 1) % l.length] || l.length === 1);
/* 2 つの辺から同じ幅だけ内側に入る向き。n1・n2 は、面の中で辺に垂直な、内側への向き */
const inward = (n1, n2) => mul(add(n1, n2), 1 / Math.max(.15, 1 + dot(n1, n2)));
const cache = f => { const m = new Map(); return k => { let v = m.get(k); if (v === undefined) m.set(k, v = f(k)); return v; }; };

/* ---------- 選ぶ ---------- */
export const rimOf = (m, F) => { const r = []; for (const f of F) for (const h of m.loop(f)) if (m.ht[h] < 0 || !F.has(m.hf[m.ht[h]])) r.push(h); return r; };
const nextRim = (m, F, h) => { let g = m.hn[h]; for (let i = 0; i < 1e6 && m.ht[g] >= 0 && F.has(m.hf[m.ht[g]]); i++) g = m.hn[m.ht[g]]; return g; };
/** 辺のひと続き。四角形の並びでは、向かいの辺へまっすぐ進む。ふちの辺ならふちを、面の数が 4 でない角では多角形の周りを選ぶ */
export function edgeLoop(m, h0) {
  const out = new Set([m.eid(h0)]), val = v => { let n = 0, h = m.vh[v]; const s = h; do { n++; h = m.ht[m.hp[h]]; } while (h >= 0 && h !== s && n < 99); return h < 0 ? 0 : n; }; if (m.ht[h0] < 0) { const open = new Map(); for (let h = 0; h < m.nh; h++) if (m.hf[h] >= 0 && m.ht[h] < 0) open.set(m.hv[h], h); for (let h = open.get(m.to(h0)); h !== undefined && !out.has(h); h = open.get(m.to(h))) out.add(h); return out; }
  for (const s of [h0, m.ht[h0]]) for (let h = s; ;) { if (val(m.to(h)) !== 4) break; const t = m.ht[m.hn[h]]; h = m.hn[t]; if (out.has(m.eid(h))) break; out.add(m.eid(h)); }
  if (out.size === 1) { const big = [h0, m.ht[h0]].map(h => m.loop(m.hf[h])).filter(l => l.length > 4).sort((a, b) => b.length - a.length)[0]; if (big) for (const h of big) out.add(m.eid(h)); } return out;
}
const isQuad = (m, h) => { const a = m.hn[h], b = m.hn[a], c = m.hn[b]; return m.hn[c] === h && c !== h; };
/** 辺 h0 を横切る、四角形の並び。{ ring: [半辺（どれも同じ側から同じ向き）], closed } */
export function faceRing(m, h0) {
  const go = h => { const r = [], seen = new Set(); let closed = false; while (h >= 0 && isQuad(m, h)) { const f = m.hf[h]; if (seen.has(f)) { closed = h === r[0]; break; } seen.add(f); r.push(h); h = m.ht[m.hn[m.hn[h]]]; } return { r, seen, closed }; }, A = go(h0); if (A.closed || m.ht[h0] < 0) return { ring: A.r, closed: A.closed };
  const back = []; for (let h = m.ht[h0]; h >= 0 && isQuad(m, h) && !A.seen.has(m.hf[h]);) { A.seen.add(m.hf[h]); const o = m.hn[m.hn[h]]; back.unshift(o); h = m.ht[o]; } return { ring: [...back, ...A.r], closed: false };
}
export function linked(m, vs) { const S = new Set(vs), q = [...S], N = new Map(); for (const h of m.edges()) { const a = m.hv[h], b = m.to(h); (N.get(a) ?? N.set(a, []).get(a)).push(b); (N.get(b) ?? N.set(b, []).get(b)).push(a); } while (q.length) for (const w of N.get(q.pop()) ?? []) if (!S.has(w)) { S.add(w); q.push(w); } return S; }

/* ---------- 押し出し・差し込み ---------- */
/* 面の集まりを切り離し、ふちとの間を四角形でつなぐ。ups は [面, ふちの頂点 → 新しい頂点] */
function lift(m, faces, each) {
  const all = new Set(faces), groups = each ? [...all].map(f => new Set([f])) : [all], caps = [], sides = [], order = [], made = [], rims = []; for (const F of groups) {
    const rim = rimOf(m, F), up = new Map(); if (!rim.length) throw new Refuse('閉じた形の全体は選べません。一部の面を選んでください'); for (const h of rim) for (const v of [m.hv[h], m.to(h)]) if (!up.has(v)) { const n = m.addVert(...m.p(v)); up.set(v, n); made.push([n, v]); }
    for (const f of F) { order.push(f); caps.push(m.verts(f).map(v => up.get(v) ?? v)); } for (const h of rim) { const a = m.hv[h], b = m.to(h); sides.push([a, b, up.get(b), up.get(a)]); } rims.push({ F, rim, up });
  } return { order, caps, sides, made, rims };
}
export function extrude(m, faces, each = false) { const L = lift(m, faces, each), ids = m.replace(L.order, [...L.caps, ...L.sides]), top = ids.slice(0, L.caps.length); return { faces: top, verts: [...new Set(top.flatMap(f => m.verts(f)))] }; }
/** ふちの辺を引き出して、面を足す */
export function extrudeEdges(m, hs) { hs = [...hs].filter(h => m.ht[h] < 0); if (!hs.length) throw new Refuse('押し出せる辺は、面の端にある辺だけです。面を選んで押し出してください'); const up = new Map(), g = v => { if (!up.has(v)) up.set(v, m.addVert(...m.p(v))); return up.get(v); }, F = m.replace([], hs.map(h => { const a = m.hv[h], b = m.to(h); return [b, a, g(a), g(b)]; })); return { verts: [...up.values()], faces: F }; }
export function inset(m, faces, each = false) {
  const N = cache(f => m.normal(f).n), L = lift(m, faces, each), dir = new Map(), old = new Map(L.made); let max = Infinity;
  for (const { F, rim, up } of L.rims) { const side = h => cross(N(m.hf[h]), unit(sub(m.p(m.to(h)), m.p(m.hv[h])))), sum = new Map(); for (const h of rim) { const g = nextRim(m, F, h), v = m.to(h), d = inward(side(h), side(g)), s = sum.get(v); sum.set(v, s ? [add(s[0], d), s[1] + 1] : [d, 1]); } for (const [v, [d, n]] of sum) dir.set(up.get(v), mul(d, 1 / n)); for (const h of rim) { const a = m.hv[h], b = m.to(h), e = sub(m.p(b), m.p(a)), l = len(e), k = dot(sub(dir.get(up.get(a)), dir.get(up.get(b))), unit(e)); if (k > 1e-9) max = Math.min(max, l / k); } }
  const ids = m.replace(L.order, [...L.caps, ...L.sides]); return { faces: ids.slice(0, L.caps.length), verts: [...old.keys()], dir: [...old.keys()].map(v => dir.get(v)), max };
}

/* ---------- 面取り ---------- */
const slerp = (a, b, t) => { const c = Math.min(1, Math.max(-1, dot(a, b))), w = Math.acos(c); if (w < 1e-6) return unit(add(mul(a, 1 - t), mul(b, t))); if (Math.PI - w < 1e-4) return unit(add(mul(a, 1 - t), mul(b, t))); const s = Math.sin(w); return add(mul(a, Math.sin((1 - t) * w) / s), mul(b, Math.sin(t * w) / s)); };
/* 2 つの面に接する丸みの、途中の点。a・b は両端、na・nb はその面の向き */
function arc(a, na, b, nb, t) { const d = sub(na, nb), q = dot(d, d); if (q < 1e-9) return { p: add(mul(a, 1 - t), mul(b, t)), n: na }; const R = dot(sub(a, b), d) / q, o = sub(a, mul(na, R)), n = slerp(na, nb, t), e = sub(b, add(o, mul(nb, R))); return { p: add(add(o, mul(n, R)), mul(e, t)), n }; }
/* flat(h) が真の辺は、同じ平らな面を分けているだけの辺とみなす。削る辺にはさまれていれば、その両側をまとめて 1 つの角として扱う（あとで面を張り直すこと） */
export function bevel(m, edges, seg = 1, flat = null) {
  const E = new Set([...edges].map(h => m.eid(h)).filter(h => m.ht[h] >= 0)); if (!E.size) throw new Refuse('面取りできるのは、両側に面のある辺です'); const N = cache(f => m.normal(f).n), V = new Set([...E].flatMap(h => [m.hv[h], m.to(h)])), outs = m.outs(V), verts = [], dirs = [], D = new Map(), pt = (v, d) => { const n = m.addVert(...m.p(v)); verts.push(n); dirs.push(d); D.set(n, d); return n; };
  const corner = new Map(), arcs = new Map(), caps = [], stay = new Set(); // corner: 面の角（半辺）→ 置き換える点。arcs: 頂点から出る半辺 → 丸みの点（その面の側から）
  for (const v of V) {
    const hs = outs.get(v), first = hs.find(h => m.ht[h] < 0) ?? hs[0], H = []; let closed = false; for (let h = first; ;) { H.push(h); h = m.ht[m.hp[h]]; if (h < 0) break; if (h === first) { closed = true; break; } if (H.length > 9999) break; } if (H.length !== hs.length) throw new Refuse('面が 1 点だけで接している頂点は、面取りできません');
    const k = H.length, n = closed ? k : k + 1, P = m.p(v), ed = Array.from({ length: n }, (_, j) => { const h = j < k ? H[j] : m.hp[H[k - 1]], q = m.p(j < k ? m.to(h) : m.hv[h]); return { u: unit(sub(q, P)), bev: E.has(m.eid(h)), h: j < k ? h : -1 }; }), nx = j => closed ? (j + 1) % n : j + 1, nor = H.map(h => N(m.hf[h]));
    const part = new Map(); if (flat) for (let j = 0; j < k; j++) { if (!ed[j].bev || ed[nx(j)]?.bev !== false || !flat(ed[nx(j)].h)) continue; const w = []; let i = nx(j); while (w.length < n && ed[i] && !ed[i].bev && ed[i].h >= 0 && flat(ed[i].h)) { w.push(i); i = nx(i); } if (ed[i]?.bev && i !== j) { const c = pt(v, inward(cross(nor[j], ed[j].u), cross(nor[j], mul(ed[i].u, -1)))); for (const q of w) part.set(q, c); } }
    const S = ed.map((e, j) => { if (e.bev) return null; if (part.has(j)) return part.get(j); const near = []; if (j < k && ed[nx(j)]?.bev) near.push(ed[nx(j)]); const b = closed ? (j + n - 1) % n : j - 1; if (b >= 0 && ed[b].bev) near.push(ed[b]); if (!near.length) { stay.add(v); return v; } return pt(v, mul(e.u, near.reduce((s, q) => s + 1 / Math.max(.3, len(cross(e.u, q.u))), 0) / near.length)); });
    const C = H.map((h, i) => { const a = ed[i], b = ed[nx(i)]; if (a.bev && b.bev) return [pt(v, inward(cross(nor[i], a.u), cross(nor[i], mul(b.u, -1))))]; if (a.bev) return [S[nx(i)]]; if (b.bev) return [S[i]]; return S[i] === S[nx(i)] ? [S[i]] : [S[nx(i)], S[i]]; });
    const zero = [0, 0, 0], dv = q => D.get(q) ?? zero, A = ed.map((e, j) => { if (!e.bev) return null; const i = j, r = closed ? (j + k - 1) % k : j - 1, a = C[i][0], b = C[r][0], l = [{ id: a, n: nor[i] }]; for (let s = 1; s < seg; s++) l.push({ ...arc(dv(a), nor[i], dv(b), nor[r], s / seg), id: null }); l.push({ id: b, n: nor[r] }); return l; }), bev = A.filter(Boolean), ends = new Set([...C.flat()]);
    const fix = l => { for (const q of l) if (q.id === null) q.id = pt(v, q.p); };
    if (closed && ends.size === 2 && bev.length === 2) { const [a, b] = bev; for (let s = 1; s < seg; s++) { const q = b[seg - s]; a[s].p = mul(add(a[s].p, q.p), .5); a[s].id = q.id = pt(v, a[s].p); } }
    else if (closed && ends.size === 2 && bev.length === 1) { fix(bev[0]); const i = C.findIndex(c => c.length === 2); if (i >= 0) { const mid = bev[0].slice(1, -1).map(q => q.id); C[i] = C[i][0] === bev[0][0].id ? [C[i][0], ...mid, C[i][1]] : [C[i][0], ...mid.reverse(), C[i][1]]; } }
    else { bev.forEach(fix); const W = []; for (let j = 0; j < n; j++) if (A[j]) W.push(...[...A[j]].reverse()); else W.push({ id: S[j], n: j < k ? nor[j] : nor[k - 1] }); const L = W.filter((q, i) => q.id !== W[(i + W.length - 1) % W.length].id); if (L.length >= 3 && (closed || ends.has(v))) { if (closed && seg > 1 && bev.length >= 3 && bev.length === n) dome(v, L); else { /* 元の頂点を 2 度通るときは、そこで分ける */ const l = L.map(q => q.id), i = l.indexOf(v); if (i < 0 || l.indexOf(v, i + 1) < 0) caps.push(l); else { let c = []; for (const q of [...l.slice(i), ...l.slice(0, i)]) { if (q === v && c.length) { if (c.length > 2) caps.push(c); c = []; } c.push(q); } if (c.length > 2) caps.push(c); } } } }
    H.forEach((h, i) => { corner.set(h, C[i]); if (A[i]) arcs.set(h, A[i].map(q => q.id)); });
    /* 丸い角。まわりの点から中心へ、輪を重ねてふさぐ */
    function dome(v, L) { const M = L.length, c0 = L.map(q => dv(q.id)), top = unit(L.reduce((s, q) => add(s, q.n), zero)); let R = 0, w = 0; for (let i = 0; i < M; i++) { const j = Math.floor((i + M / 2) % M), d = sub(L[i].n, L[j].n), q = dot(d, d); if (q > 1e-6) { R += dot(sub(c0[i], c0[j]), d); w += q; } } R = w ? R / w : 0; const o = mul(L.reduce((s, q, i) => add(s, sub(c0[i], mul(q.n, R))), zero), 1 / M), rings = Math.max(1, Math.round(seg / 2)); let ring = L.map(q => q.id); for (let r = 1; r < rings; r++) { const t = r / rings, nw = L.map((q, i) => pt(v, add(add(o, mul(slerp(q.n, top, t), R)), mul(sub(c0[i], add(o, mul(q.n, R))), 1 - t)))); for (let i = 0; i < M; i++) { const j = (i + 1) % M; caps.push([ring[i], ring[j], nw[j], nw[i]]); } ring = nw; } const c = pt(v, add(o, mul(top, R))); if (M % 2) for (let i = 0; i < M; i++) caps.push([ring[i], ring[(i + 1) % M], c]); else for (let i = 0; i < M; i += 2) caps.push([ring[i], ring[i + 1], ring[(i + 2) % M], c]); }
  }
  const F = new Set(); for (const v of V) for (const h of outs.get(v)) F.add(m.hf[h]); let max = Infinity; const polys = [], from = []; for (const f of F) { const l = m.loop(f), c = l.map(h => corner.get(h) ?? [m.hv[h]]); l.forEach((h, i) => { const a = c[i].at(-1), b = c[(i + 1) % l.length][0], e = sub(m.p(m.to(h)), m.p(m.hv[h])), k = flat?.(h) ? 0 : dot(sub(D.get(a) ?? [0, 0, 0], D.get(b) ?? [0, 0, 0]), unit(e)); if (k > 1e-9) max = Math.min(max, len(e) / k); }); const p = uniq(c.flat()); if (p.length > 2) { polys.push(p); from.push(f); } }
  const strips = []; for (const h of E) { const a = arcs.get(h), b = [...arcs.get(m.ht[h])].reverse(); for (let i = 0; i < seg; i++) { const q = uniq([b[i], a[i], a[i + 1], b[i + 1]]); if (q.length > 2) strips.push(q); } }
  const ids = m.replace([...F], [...polys, ...strips, ...caps]); return { faces: ids.slice(polys.length), verts, dir: dirs, max, kept: from.map((f, i) => [f, ids[i]]) };
}

/* ---------- 輪切り・切り込み・つなぐ ---------- */
/* 辺の途中に入れる点（頂点の組 → 並び）を、面の並びに差し込む */
const insert = (poly, at) => poly.flatMap((a, i) => { const b = poly[(i + 1) % poly.length]; return [a, ...(at.get(a + ',' + b) ?? [])]; });
const mark = (at, a, b, l) => { at.set(a + ',' + b, l); at.set(b + ',' + a, [...l].reverse()); };
/** 辺 h0 を横切る輪に、n 本の辺を足す。戻り値の ends[i] は、頂点 verts[i] が動ける辺の両端と、何本目か */
export function loopCut(m, h0, n = 1) {
  const { ring, closed } = faceRing(m, h0); if (!ring.length) throw new Refuse('輪切りは、四角形の面が並ぶ所で使えます'); const at = new Map(), verts = [], ends = [], cut = (a, b) => { if (at.has(a + ',' + b)) return at.get(a + ',' + b); const l = []; for (let i = 0; i < n; i++) { const t = (i + 1) / (n + 1), v = m.addVert(...add(mul(m.p(a), 1 - t), mul(m.p(b), t))); l.push(v); verts.push(v); ends.push([a, b, i]); } mark(at, a, b, l); return l; };
  const quads = ring.map(h => { const o = m.hn[m.hn[h]], [a, b, c, d] = [m.hv[h], m.to(h), m.hv[o], m.to(o)]; return [a, ...cut(a, b), b, c, ...[...cut(d, c)].reverse(), d]; }), R = new Set(ring.map(h => m.hf[h])), faces = [], sel = [];
  ring.forEach((h, i) => { const q = quads[i], p = q.slice(0, n + 2), r = q.slice(n + 2).reverse(); for (let k = 0; k <= n; k++) { const poly = [p[k], p[k + 1], r[k + 1], r[k]], out = []; poly.forEach((a, j) => { out.push(a); if (k === 0 && j === 3 || k === n && j === 1) out.push(...(at.get(a + ',' + poly[(j + 1) % 4]) ?? [])); }); faces.push(out); } });
  const near = new Set(); for (const h of ring) for (const g of [h, m.hn[m.hn[h]]]) { const t = m.ht[g]; if (t >= 0 && !R.has(m.hf[t])) near.add(m.hf[t]); } const ids = m.replace([...R, ...near], [...faces, ...[...near].map(f => insert(m.verts(f), at))]); return { verts, ends, faces: ids.slice(0, faces.length), closed };
}
const splitAt = (l, a, b, mid) => { const i = l.indexOf(a), r = [...l.slice(i), ...l.slice(0, i)], j = r.indexOf(b); return [[...r.slice(0, j + 1), ...[...mid].reverse()], [...r.slice(j), a, ...mid]]; };
const inPlane = (m, f, p) => { const { n } = m.normal(f); return Math.abs(dot(n, sub(p, m.p(m.hv[m.fh[f]])))); };
/** 2 つの頂点を結び、間の面を分ける。mid は途中に置く点。すでに辺でつながっていれば何もしない */
export function connect(m, a, b, mid = []) {
  const o = m.outs([a, b]), fa = new Set(o.get(a).map(h => m.hf[h])), C = [...new Set(o.get(b).map(h => m.hf[h]))].filter(f => fa.has(f)), next = f => { const l = m.verts(f), i = l.indexOf(a); return l[(i + 1) % l.length] === b || l[(i + l.length - 1) % l.length] === b; }; if (!C.length) throw new Refuse('同じ面にある頂点どうしを選んでください'); if (!mid.length && C.some(next)) return []; const q = mid.length ? mid[0] : mul(add(m.p(a), m.p(b)), .5), f = C.sort((x, y) => inPlane(m, x, q) - inPlane(m, y, q))[0], l = splitAt(m.verts(f), a, b, mid.map(p => m.addVert(...p))); return m.replace([f], l.filter(x => x.length > 2));
}
/** 切り込み。nodes は null は切れ目（別の線の始まり）、{ v } 頂点、{ h, t } 辺の途中（h の始点からの割合）、{ p } 面の中の点。両端の、面の中で終わる点は捨てる */
export function knife(m, nodes) {
  const by = new Map(), edge = nodes.map(n => { if (!n || n.h === undefined) return null; const a = m.hv[n.h], b = m.to(n.h), r = a > b, k = r ? b + ',' + a : a + ',' + b, x = { t: r ? 1 - n.t : n.t, v: -1 }; let l = by.get(k); if (!l) by.set(k, l = { a: r ? b : a, b: r ? a : b, h: n.h, list: [] }); const s = l.list.find(y => Math.abs(y.t - x.t) < 1e-9); if (s) return s; l.list.push(x); return x; }), at = new Map(), F = new Set();
  for (const { a, b, h, list } of by.values()) { list.sort((x, y) => x.t - y.t); for (const x of list) x.v = m.addVert(...add(mul(m.p(a), 1 - x.t), mul(m.p(b), x.t))); mark(at, a, b, list.map(x => x.v)); F.add(m.hf[h]); if (m.ht[h] >= 0) F.add(m.hf[m.ht[h]]); } if (F.size) m.replace([...F], [...F].map(f => insert(m.verts(f), at)));
  const path = nodes.map((n, i) => edge[i] ? edge[i].v : n && (n.v ?? n.p)), cut = new Set(); let from = -1, mid = []; for (const x of path) { if (x === null) { from = -1; mid = []; continue; } if (Array.isArray(x)) { if (from >= 0) mid.push(x); continue; } if (from >= 0 && x !== from) { connect(m, from, x, mid); cut.add(from); cut.add(x); } from = x; mid = []; } if (!cut.size && !F.size) throw new Refuse('辺か頂点から、別の辺か頂点まで切ってください'); return { verts: [...new Set(path.filter(x => x !== null && !Array.isArray(x)))] };
}

export const nodeAt = (m, n) => n.p ?? (n.v !== undefined ? m.p(n.v) : add(mul(m.p(m.hv[n.h]), 1 - n.t), mul(m.p(m.to(n.h)), n.t)));
const nodeFaces = (m, n) => n.v !== undefined ? [...new Set(m.outs([n.v]).get(n.v).map(h => m.hf[h]))] : n.h !== undefined ? [m.hf[n.h], m.ht[n.h] >= 0 ? m.hf[m.ht[n.h]] : -1].filter(f => f >= 0) : [n.f];
/** 点 A から B まで、面の上をまっすぐ進むときに横切る点の並び。nrm は、切る平面の向き（視線と A・B を含む平面）。つながらなければ null */
export function route(m, A, B, nrm) {
  const a = nodeAt(m, A), b = nodeAt(m, B), dir = unit(sub(b, a)), L = len(sub(b, a)), goal = new Set(nodeFaces(m, B)), out = [A], seen = new Set(); let cur = A; if (!L) return [A];
  for (let i = 0; i < 20000; i++) {
    const F = nodeFaces(m, cur).filter(f => !seen.has(f)); if (F.some(f => goal.has(f))) { out.push(B); return out; } const c = nodeAt(m, cur); let best = null;
    for (const f of F) { let near = null; for (const h of m.loop(f)) { const s = m.hv[h], e = m.to(h); if (cur.v === s || cur.v === e || cur.h !== undefined && m.eid(h) === m.eid(cur.h)) continue; const p = m.p(s), q = m.p(e), x = dot(nrm, sub(p, a)), y = dot(nrm, sub(q, a)), eps = L * 1e-9; let n = null; if (Math.abs(x) <= eps) n = { v: s }; else if (Math.abs(y) > eps && x * y < 0) n = { h, t: x / (x - y) }; if (!n) continue; const g = sub(nodeAt(m, n), c), k = dot(g, dir); if (k <= L * 1e-9) continue; if (!near || k < near.k) near = { n, k, f, cos: k / (len(g) || 1) }; } if (near && (!best || near.cos > best.cos)) best = near; }
    if (!best) return null; seen.add(best.f); out.push(cur = best.n);
  } return null;
}

/* ---------- まとめる・橋渡し・面を張る ---------- */
/** 頂点をまとめる。to は 頂点 → まとめる先 */
export function merge(m, to) {
  const F = new Set(); for (const l of m.outs([...to.keys()]).values()) for (const h of l) F.add(m.hf[h]); const P = []; for (const f of F) { const l = uniq(m.verts(f).map(v => to.get(v) ?? v)); if (l.length > 2) { if (new Set(l).size !== l.length) throw new Refuse('面がねじれるため、まとめられません'); P.push(l); } } return m.replace([...F], P);
}
export function mergeAt(m, vs, p) { vs = [...vs]; if (vs.length < 2) throw new Refuse('頂点を 2 つ以上選んでください'); m.put(vs[0], p); merge(m, new Map(vs.map(v => [v, vs[0]]))); return vs[0]; }
/** 距離 d 以内の頂点をまとめる。まとめた数を返す */
export function weldNear(m, vs, d) {
  const cell = new Map(), to = new Map(), K = p => p.map(x => Math.floor(x / d)); for (const v of vs) { const p = m.p(v), c = K(p); let hit = -1; for (let i = -1; i < 2 && hit < 0; i++) for (let j = -1; j < 2 && hit < 0; j++) for (let k = -1; k < 2 && hit < 0; k++) for (const w of cell.get([c[0] + i, c[1] + j, c[2] + k].join()) ?? []) if (len(sub(m.p(w), p)) <= d) { hit = w; break; } if (hit >= 0) to.set(v, hit); else { const k = c.join(); (cell.get(k) ?? cell.set(k, []).get(k)).push(v); } } if (to.size) merge(m, to); return to.size;
}
/* 半辺の集まりを、つながった並びに分ける */
function chains(m, hs) { const S = new Map(), E = new Set(); for (const h of hs) { if (S.has(m.hv[h])) throw new Refuse('枝分かれのない、ひと続きの辺を選んでください'); S.set(m.hv[h], h); E.add(m.to(h)); } const out = [], used = new Set(), take = h => { const l = [m.hv[h]]; let closed = false; while (h !== undefined && !used.has(h)) { used.add(h); l.push(m.to(h)); h = S.get(m.to(h)); } if (l[0] === l.at(-1)) { l.pop(); closed = true; } out.push({ l, closed }); }; for (const h of hs) if (!E.has(m.hv[h])) take(h); for (const h of hs) if (!used.has(h)) take(h); return out; }
/** 橋渡し。面を 2 か所選ぶと、面を取り除いて筒でつなぐ。ふちの辺を 2 か所選ぶと、間に面を張る */
export function bridge(m, faces, edges) {
  let rem = [], A, B; const F = new Set(faces); if (F.size) { const G = []; const left = new Set(F); while (left.size) { const g = new Set([left.values().next().value]), q = [...g]; for (const f of g) left.delete(f); while (q.length) for (const h of m.loop(q.pop())) { const t = m.ht[h], f = t >= 0 ? m.hf[t] : -1; if (left.has(f)) { left.delete(f); g.add(f); q.push(f); } } G.push(g); } if (G.length !== 2) throw new Refuse('つなぐ面を 2 か所選んでください'); rem = [...F]; [A, B] = G.map(g => { const c = chains(m, rimOf(m, g)); if (c.length !== 1) throw new Refuse('穴のある所はつなげません'); return { l: c[0].l.reverse(), closed: true }; }); }
  else { const hs = [...edges].filter(h => m.ht[h] < 0), c = hs.length ? chains(m, hs) : []; if (c.length !== 2 || c[0].closed !== c[1].closed) throw new Refuse('面を 2 か所か、面の端にあるひと続きの辺を 2 か所選んでください'); [A, B] = c; }
  /* 新しい面は、A の並びを逆に、B の並びも逆にたどる。A の i 番目と、B を逆にたどった並びを向かい合わせる */
  const a = A.l, closed = A.closed, na = a.length, nb = B.l.length; let b = [...B.l].reverse(); if (a.some(v => b.includes(v))) throw new Refuse('頂点を共有している所どうしは、つなげません'); if (closed) { let best = Infinity, s = 0; for (let k = 0; k < nb; k++) { let d = 0; for (let i = 0; i < na; i++) d += len(sub(m.p(a[i]), m.p(b[(k + Math.round(i * nb / na)) % nb]))) ** 2; if (d < best) { best = d; s = k; } } b = [...b.slice(s), ...b.slice(0, s)]; }
  const ea = closed ? na : na - 1, eb = closed ? nb : nb - 1, P = []; let i = 0, j = 0; while (i < ea || j < eb) { const a0 = a[i % na], a1 = a[(i + 1) % na], b0 = b[j % nb], b1 = b[(j + 1) % nb]; if (na === nb) { P.push([a1, a0, b0, b1]); i++; j++; } else if (j >= eb || i < ea && (i + 1) / ea <= (j + 1) / eb) { P.push([a1, a0, b0]); i++; } else { P.push([a0, b0, b1]); j++; } } return m.replace(rem, P);
}
/** 面を張る。ふちの辺がひと回りしていればその穴を、頂点だけなら、選んだ頂点を角とする面を作る */
export function fill(m, vs, edges) {
  const hs = [...edges].filter(h => m.ht[h] < 0); if (hs.length > 2) { let c = null; try { c = chains(m, hs); } catch { } if (c?.length && c.every(x => x.closed)) return m.replace([], c.map(x => [...x.l].reverse())); }
  vs = [...vs]; if (vs.length === 2) { const r = connect(m, vs[0], vs[1]); if (!r.length) throw new Refuse('すでに辺でつながっています'); return r; } if (vs.length < 3) throw new Refuse('穴のふちの辺か、3 つ以上の頂点を選んでください'); if (vs.length > 200) throw new Refuse('選んだ頂点が多すぎます。穴のふちの辺をひと回り選んでください');
  const c = mul(vs.reduce((s, v) => add(s, m.p(v)), [0, 0, 0]), 1 / vs.length), q = vs.map(v => sub(m.p(v), c)); let n = [0, 0, 0]; for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) { const w = cross(q[i], q[j]); n = add(n, dot(w, n) < 0 ? mul(w, -1) : w); } n = unit(n); if (!len(n)) throw new Refuse('一直線に並んだ頂点には、面を張れません'); const x = unit(q.find(p => len(cross(n, p)) > 1e-12) ?? [1, 0, 0]), y = cross(n, x), l = vs.map((v, i) => [Math.atan2(dot(q[i], y), dot(q[i], x)), v]).sort((a, b) => a[0] - b[0]).map(a => a[1]), next = new Set(); for (const [v, o] of m.outs(vs)) for (const h of o) next.add(v + ',' + m.to(h)); const same = l.filter((v, i) => next.has(v + ',' + l[(i + 1) % l.length])).length, back = l.filter((v, i) => next.has(l[(i + 1) % l.length] + ',' + v)).length; return m.replace([], [same > back ? l.reverse() : l]);
}

/* ---------- 消す・溶かす・向き ---------- */
export const removeFaces = (m, F) => m.replace([...F], []);
export const removeVerts = (m, vs) => { const F = new Set(); for (const l of m.outs(vs).values()) for (const h of l) F.add(m.hf[h]); return removeFaces(m, F); };
export const removeEdges = (m, es) => { const F = new Set(); for (const h of es) { F.add(m.hf[h]); if (m.ht[h] >= 0) F.add(m.hf[m.ht[h]]); } return removeFaces(m, F); };
/* 面の集まりを 1 つの面にまとめた並び */
function outline(m, F) { const c = chains(m, rimOf(m, F)); if (c.length !== 1 || !c[0].closed) throw new Refuse('穴のある面になるため、できません'); return c[0].l; }
function groups(m, F, joins) { const left = new Set(F), out = []; while (left.size) { const s = left.values().next().value, g = new Set([s]), q = [s]; left.delete(s); while (q.length) for (const h of m.loop(q.pop())) { const t = m.ht[h]; if (t < 0 || !joins(h)) continue; const f = m.hf[t]; if (left.has(f)) { left.delete(f); g.add(f); q.push(f); } } out.push(g); } return out; }
/** 辺が 2 本だけの頂点を取り除き、1 本の辺にする */
export function tidyVerts(m, vs) { const drop = new Set(), F = new Set(); for (const [v, o] of m.outs(vs)) { if (!o.length) continue; const e = new Set(o.flatMap(h => [m.to(h), m.hv[m.hp[h]]])); if (e.size === 2 && o.every(h => m.loop(m.hf[h]).length > 3)) { drop.add(v); for (const h of o) F.add(m.hf[h]); } } if (!drop.size) return; const P = [...F].map(f => m.verts(f).filter(v => !drop.has(v))); if (P.every(l => l.length > 2)) m.replace([...F], P); }
export function dissolveFaces(m, F) { const G = groups(m, F, () => true).filter(g => g.size > 1); if (!G.length) throw new Refuse('となり合う面を 2 つ以上選んでください'); const vs = new Set([...F].flatMap(f => m.verts(f))), r = m.replace(G.flatMap(g => [...g]), G.map(g => outline(m, g))); tidyVerts(m, vs); return r; }
export function dissolveEdges(m, es) { const S = new Set([...es].filter(h => m.ht[h] >= 0).map(h => m.eid(h))); if (!S.size) throw new Refuse('面の端の辺は、溶かせません'); const F = new Set([...S].flatMap(h => [m.hf[h], m.hf[m.ht[h]]])), G = groups(m, F, h => S.has(m.eid(h))).filter(g => g.size > 1), vs = new Set([...S].flatMap(h => [m.hv[h], m.to(h)])); if (!G.length) throw new Refuse('この辺は溶かせません'); m.replace(G.flatMap(g => [...g]), G.map(g => outline(m, g))); tidyVerts(m, vs); }
export function dissolveVerts(m, vs) { for (const v of vs) { const o = m.outs([v]).get(v); if (!o.length) continue; const F = new Set(o.map(h => m.hf[h])); if (F.size === 1) { const f = [...F][0], l = m.verts(f).filter(x => x !== v); m.replace([f], l.length > 2 ? [l] : []); continue; } const l = outline(m, F).filter(x => x !== v); if (l.length < 3) throw new Refuse('この頂点は溶かせません'); m.replace([...F], [l]); } }
export const flip = (m, F) => m.replace([...F], [...F].map(f => m.verts(f).reverse()), true);
/** 面の向きを、外向きにそろえる。裏返した面の数を返す */
export function faceOut(m, F = new Set(m.faces())) {
  const L = [...F], poly = new Map(L.map(f => [f, m.verts(f)])), by = new Map(); for (const f of L) { const l = poly.get(f); l.forEach((a, i) => { const b = l[(i + 1) % l.length], k = a < b ? a + ',' + b : b + ',' + a; (by.get(k) ?? by.set(k, []).get(k)).push([f, a < b]); }); }
  const turn = new Map(), bad = []; for (const s of L) { if (turn.has(s)) continue; turn.set(s, false); const comp = [s]; for (let i = 0; i < comp.length; i++) { const f = comp[i], l = poly.get(f); l.forEach((a, j) => { const b = l[(j + 1) % l.length], e = by.get(a < b ? a + ',' + b : b + ',' + a); if (e.length !== 2) return; const me = e.find(x => x[0] === f), o = e.find(x => x[0] !== f); if (!o || turn.has(o[0])) return; turn.set(o[0], me[1] === o[1] ? !turn.get(f) : turn.get(f)); comp.push(o[0]); }); }
    let c = [0, 0, 0], n = 0; for (const f of comp) for (const v of poly.get(f)) { c = add(c, m.p(v)); n++; } c = mul(c, 1 / n); let vol = 0; for (const f of comp) { const l = poly.get(f), p0 = sub(m.p(l[0]), c), k = turn.get(f) ? -1 : 1; for (let i = 1; i < l.length - 1; i++) vol += k * dot(p0, cross(sub(m.p(l[i]), c), sub(m.p(l[i + 1]), c))); } if (vol < 0) for (const f of comp) turn.set(f, !turn.get(f)); for (const f of comp) if (turn.get(f)) bad.push(f); } if (bad.length) flip(m, bad); return bad.length;
}

/* ---------- まわりも一緒に動かす・左右対称 ---------- */
/** 選んだ頂点からの距離。辺をたどって、いちばん近い選んだ頂点との直線の距離を広げる。つながっていない所は Infinity */
export function reach(m, vs) {
  const D = new Float64Array(m.nv).fill(Infinity), src = new Int32Array(m.nv).fill(-1), N = Array.from({ length: m.nv }, () => null); for (const h of m.edges()) { const a = m.hv[h], b = m.to(h); (N[a] ??= []).push(b); (N[b] ??= []).push(a); } let q = [...vs]; for (const v of q) { D[v] = 0; src[v] = v; }
  while (q.length) { const nx = new Set(); for (const v of q) for (const w of N[v] ?? []) { const s = src[v], d = Math.hypot(m.pos[w * 3] - m.pos[s * 3], m.pos[w * 3 + 1] - m.pos[s * 3 + 1], m.pos[w * 3 + 2] - m.pos[s * 3 + 2]); if (d < D[w] - 1e-12) { D[w] = d; src[w] = s; nx.add(w); } } q = [...nx]; } return D;
}
export const falloff = (d, r) => { if (!(d < r)) return 0; const x = 1 - d / r; return x * x * (3 - 2 * x); };
/** 軸 axis の反対側にある頂点。ないものは -1 */
export function mirrorMap(m, axis) {
  let s = 0; for (const v of m.points()) s = Math.max(s, Math.abs(m.pos[v * 3]), Math.abs(m.pos[v * 3 + 1]), Math.abs(m.pos[v * 3 + 2])); const e = s * 2e-6 || 1e-9, T = new Map(), key = (p, d) => p.map((x, i) => Math.floor(x / e + .5 + d[i])).join(), O = [0, 0, 0], r = new Int32Array(m.nv).fill(-1); for (const v of m.points()) T.set(key(m.p(v), O), v);
  for (const v of m.points()) { const p = m.p(v); p[axis] = -p[axis]; let w = T.get(key(p, O)); for (let i = 0; i < 27 && w === undefined; i++) w = T.get(key(p, [i % 3 - 1, Math.floor(i / 3) % 3 - 1, Math.floor(i / 9) - 1])); if (w !== undefined) r[v] = w; } return r;
}
/** 頂点 a から b への辺を探す。{ h, same }（same は向きが同じか） */
export function edgeOf(m, a, b) { const o = m.outs([a, b]); const h = o.get(a)?.find(h => m.to(h) === b); if (h !== undefined) return { h, same: true }; const g = o.get(b)?.find(h => m.to(h) === a); return g !== undefined ? { h: g, same: false } : null; }
