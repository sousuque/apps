/* 後から変えられる加工。元の形は変えず、並んだ加工を順に当てた形を作る（doc.js の geoOf が呼ぶ）。
   加工は、物の大きさ（拡大縮小）を掛けた長さで計算するので、値はいつも本当の mm。値は { v, k } で、時間で変えられる。
   同じ値なら計算し直さない。重い計算は、画面では Worker に頼み、できるまで前の形を見せる（host） */
import * as D from './doc.js';
import { Refuse, clock, ev } from './doc.js';
import { geo, withFm, fmOf, faceOf, faceCount, facesOf, normalsOf, boxOf } from './geo.js';
import { triangulate } from './tri.js';
import { swell } from './offset.js';
import { Mesh } from './mesh.js';
import * as O from './ops.js';
import { Matrix4, RAD } from './math.js';
const len = (label, def, min = 0, max = 100) => ({ label, kind: 'len', def, min, max }), deg = (label, def, min, max) => ({ label, kind: 'deg', def, min, max }), int = (label, def, min, max) => ({ label, kind: 'int', def, min, max }), num = (label, def, min, max) => ({ label, kind: 'num', def, min, max }), bool = (label, def) => ({ label, kind: 'bool', def }), pick = (label, def, opts) => ({ label, kind: 'pick', def, opts }), obj = (label, want) => ({ label, kind: 'obj', want }), AXIS = [['0', 'X'], ['1', 'Y'], ['2', 'Z']];
/** 加工の種類と値。len はメートル */
export const MODS = {
  mirror: { name: '左右対称', note: '片側を写して、左右を同じ形にする', p: { x: bool('X（左右）', true), y: bool('Y（前後）', false), z: bool('Z（上下）', false), cut: bool('はみ出た側を切る', true) } },
  smooth: { name: 'なめらかな分割', note: '面を細かく分けて、丸みのある形にする', p: { level: int('細かさ', 2, 0, 5), keep: deg('残す角', 180, 0, 180) } },
  bevel: { name: '面取り', note: '折れた辺を削って、丸みや斜めの面を付ける', p: { w: len('幅', .001, 0), seg: int('段数', 2, 1, 12), angle: deg('削る角', 30, 1, 180) } },
  shell: { name: '厚み付け', note: '面に厚みを付ける。閉じた形は、中が空の殻になる', p: { t: len('厚み', .002, 1e-6), side: num('付ける側', -1, -1, 1) } },
  array: { name: '並べて複製', note: 'まっすぐか輪に、同じ形を並べる', p: { n: int('数', 3, 1, 500), way: pick('並べ方', 'line', [['line', 'まっすぐ'], ['ring', '輪']]), x: len('X の間隔', .03, -100), y: len('Y の間隔', 0, -100), z: len('Z の間隔', 0, -100), r: len('輪の半径', .04, 0), a: deg('輪の角度', 360, -360, 360) } },
  path: { name: '線に沿った配置', note: '線の上に、同じ形を並べる', p: { ref: obj('線', 'line'), n: int('数', 8, 1, 500), turn: bool('線の向きに合わせる', true) } },
  bool: { name: '立体の組み合わせ', note: '別の物で、足す・引く・重なりだけ残す', p: { ref: obj('相手', 'geo'), op: pick('やり方', 'cut', [['cut', '引く'], ['add', '足す'], ['and', '重なりだけ残す']]), gap: len('隙間', 0, 0) } },
  join: { name: '重なりを 1 つにする', note: '中で重なっている部品をつなげて、印刷できる 1 つの形にする', p: {} },
  twist: { name: 'ねじり', note: '軸のまわりにねじる', p: { a: deg('角度', 90, -3600, 3600), axis: pick('軸', '2', AXIS), cuts: int('分ける数', 24, 0, 200) } },
  bend: { name: '曲げ', note: '軸に沿った長さを、円の形に曲げる', p: { a: deg('角度', 90, -720, 720), axis: pick('長さの軸', '0', AXIS), side: bool('横へ曲げる', false), cuts: int('分ける数', 24, 0, 200) } },
  taper: { name: '先細り', note: '軸の先へ行くほど、細くか太くする', p: { k: num('先の太さ', .5, 0, 10), axis: pick('軸', '2', AXIS), cuts: int('分ける数', 0, 0, 200) } },
};
export const TIMED = ['len', 'deg', 'int', 'num'], MAXMODS = 24, isTimed = d => TIMED.includes(d.kind);
export const pv = (m, k, t = clock.t) => { const d = MODS[m.type].p[k]; if (!isTimed(d)) return m[k] ?? d.def; const v = Math.min(d.max, Math.max(d.min, m[k] ? ev(m[k], t) : d.def)); return d.kind === 'int' ? Math.round(v) : v; };
/** 読み込んだ加工を確かめる */
export function cleanMods(l, clean) { if (!Array.isArray(l)) return undefined; const r = [], ids = new Set(); for (const x of l.slice(0, MAXMODS)) { if (!Object.hasOwn(MODS, x?.type)) continue; let id = /^[a-z0-9]{1,24}$/.test(x.id) ? x.id : D.uid(); if (ids.has(id)) id = D.uid(); ids.add(id); const m = { id, type: x.type, on: x.on !== false }; for (const [k, d] of Object.entries(MODS[x.type].p)) { if (x[k] == null) continue; if (isTimed(d)) m[k] = clean(x[k], d.def, d.min, d.max); else if (d.kind === 'bool') m[k] = !!x[k]; else if (d.kind === 'pick') { if (d.opts.some(o => o[0] === x[k])) m[k] = x[k]; } else if (/^[\w-]{1,40}$/.test(x[k]) && x[k] !== '__proto__') m[k] = x[k]; } r.push(m); } return r.length ? r : undefined; }

/* ---------- 計算。どれも、形と、ただの値を受け取って、新しい形を返す ---------- */
const V = (g, v) => [g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]], mapPos = (g, f) => { const pos = new Float64Array(g.pos.length); for (let i = 0; i < pos.length; i += 3) pos.set(f(g.pos[i], g.pos[i + 1], g.pos[i + 2]), i); return { ...g, pos }; };
const flat = (l, P) => { if (l.length === 3) return true; let N = null; const p = l.map(v => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]), n = l.length; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], c = p[(i + 2) % n], u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - b[k]), q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], L = Math.hypot(...q); if (L < 1e-18) continue; if (!N) N = q; else if (N[0] * q[0] + N[1] * q[1] + N[2] * q[2] < 0) return false; } return true; };
/** 軸 ax の v の所で切る。keep が 1 なら大きい側だけ、0 なら両側を残す（面に切れ目を入れる） */
export function carve(g, ax, v, keep) {
  const n = g.pos.length / 3, pos = Array.from(g.pos), size = Math.max(...boxOf(g).max.map((x, i) => x - boxOf(g).min[i]), 1e-9), e = size * 1e-7, S = new Float64Array(n); for (let i = 0; i < n; i++) { const d = g.pos[i * 3 + ax] - v; if (Math.abs(d) < e) { S[i] = 0; pos[i * 3 + ax] = v; } else S[i] = d; } const at = new Map(), F = [], fm = [], mid = (a, b) => { const k = a < b ? a * n + b : b * n + a; let m = at.get(k); if (m === undefined) { const [p, q] = a < b ? [a, b] : [b, a], r = S[p] / (S[p] - S[q]); at.set(k, m = pos.length / 3); for (let c = 0; c < 3; c++) pos.push(c === ax ? v : g.pos[p * 3 + c] + (g.pos[q * 3 + c] - g.pos[p * 3 + c]) * r); } return m; };
  for (let f = 0; f < faceCount(g); f++) { const l = [...faceOf(g, f)], up = l.some(i => S[i] > 0), dn = l.some(i => S[i] < 0), m = fmOf(g, f); if (!up || !dn) { if (up || keep === 0 && dn || !up && !dn && keep === 0) { F.push(l); fm.push(m); } continue; } for (const t of flat(l, g.pos) ? [l] : triangulate(l, g.pos)) { const a = [], b = []; t.forEach((i, k) => { const j = t[(k + 1) % t.length]; if (S[i] >= 0) a.push(i); if (S[i] <= 0) b.push(i); if (S[i] * S[j] < 0) { const c = mid(i, j); a.push(c); b.push(c); } }); if (a.length > 2 && a.some(i => (S[i] ?? 0) > 0)) { F.push(a); fm.push(m); } if (keep === 0 && b.length > 2 && b.some(i => (S[i] ?? 0) < 0)) { F.push(b); fm.push(m); } } } return pack(pos, F, fm);
}
/* 使っていない頂点を詰める */
function pack(pos, F, fm) { const map = new Map(), P = []; const G = F.map(l => l.map(v => { let w = map.get(v); if (w === undefined) { map.set(v, w = map.size); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } return w; })); return geo(P, G, fm); }
const slices = (g, ax, n) => { if (n < 2) return g; const b = boxOf(g), lo = b.min[ax], w = b.max[ax] - lo; if (!(w > 0)) return g; for (let i = 1; i < n; i++) g = carve(g, ax, lo + w * i / n, 0); return g; };
/* 行列の並びの分だけ写す */
function copies(g, M) { const n = g.pos.length / 3, f = faceCount(g), m = g.idx.length, pos = new Float64Array(n * 3 * M.length), idx = new Int32Array(m * M.length), off = new Int32Array(f * M.length + 1), fm = g.fm && new Uint8Array(f * M.length); M.forEach((e, c) => { const o = c * n * 3; for (let i = 0; i < n * 3; i += 3) for (let j = 0; j < 3; j++) pos[o + i + j] = e[j] * g.pos[i] + e[4 + j] * g.pos[i + 1] + e[8 + j] * g.pos[i + 2] + e[12 + j]; for (let i = 0; i < m; i++) idx[c * m + i] = g.idx[i] + c * n; for (let i = 0; i < f; i++) off[c * f + i + 1] = c * m + g.off[i + 1]; fm?.set(g.fm, c * f); }); return withFm({ pos, idx, off }, fm); }
function mirror1(g, ax, cut) {
  if (cut) g = carve(g, ax, 0, 1); if (!faceCount(g)) throw new Refuse('写す側に、形がありません'); const n = g.pos.length / 3, size = Math.max(...boxOf(g).max.map((x, i) => x - boxOf(g).min[i])), on = i => Math.abs(g.pos[i * 3 + ax]) < size * 1e-6, pos = Array.from(g.pos), to = []; for (let i = 0; i < n; i++) if (on(i)) { pos[i * 3 + ax] = 0; to.push(i); } else { to.push(pos.length / 3); for (let k = 0; k < 3; k++) pos.push(k === ax ? -g.pos[i * 3 + k] : g.pos[i * 3 + k]); }
  const F = [], fm = []; for (let f = 0; f < faceCount(g); f++) { const l = [...faceOf(g, f)]; if (l.every(on)) continue; /* ちょうど境目に載った面は、中に隠れる壁になるので除く */ F.push(l, l.map(v => to[v]).reverse()); fm.push(fmOf(g, f), fmOf(g, f)); } return pack(pos, F, fm);
}
function subdivide(g, keep) {
  const n = g.pos.length / 3, F = facesOf(g), P = g.pos, N = normalsOf(g), E = new Map(), key = (a, b) => a < b ? a * n + b : b * n + a; F.forEach((l, f) => l.forEach((a, i) => { const b = l[(i + 1) % l.length], k = key(a, b); let e = E.get(k); if (!e) E.set(k, e = { a, b, f: [] }); e.f.push(f); }));
  const fp = F.map(l => { const c = [0, 0, 0]; for (const v of l) for (let k = 0; k < 3; k++) c[k] += P[v * 3 + k] / l.length; return c; }), u = f => { const l = Math.hypot(N[f * 3], N[f * 3 + 1], N[f * 3 + 2]) || 1; return [N[f * 3] / l, N[f * 3 + 1] / l, N[f * 3 + 2] / l]; }, lim = Math.cos(keep * RAD) - 1e-9, pos = Array.from(P), sum = Array.from({ length: n }, () => ({ f: [0, 0, 0], n: 0, e: [0, 0, 0], m: 0, c: [] })); let id = n; const fi = fp.map(c => { pos.push(...c); return id++; });
  for (const e of E.values()) { const mid = [0, 1, 2].map(k => (P[e.a * 3 + k] + P[e.b * 3 + k]) / 2); e.sharp = e.f.length !== 2 || keep < 180 && (() => { const [p, q] = e.f.map(u); return p[0] * q[0] + p[1] * q[1] + p[2] * q[2] < lim; })(); const p = e.sharp ? mid : mid.map((x, k) => (x * 2 + fp[e.f[0]][k] + fp[e.f[1]][k]) / 4); e.id = id++; pos.push(...p); for (const [v, w] of [[e.a, e.b], [e.b, e.a]]) { const s = sum[v]; s.m++; for (let k = 0; k < 3; k++) s.e[k] += mid[k]; if (e.sharp) s.c.push(w); } }
  F.forEach((l, f) => { for (const v of l) { sum[v].n++; for (let k = 0; k < 3; k++) sum[v].f[k] += fp[f][k]; } }); for (let v = 0; v < n; v++) { const s = sum[v]; if (!s.n) continue; if (s.c.length > 2) continue; if (s.c.length === 2) { if (keep < 180) { const [p, q] = s.c.map(w => [0, 1, 2].map(k => P[w * 3 + k] - P[v * 3 + k])), c = -(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (Math.hypot(...p) * Math.hypot(...q) || 1); if (c < lim) continue; } for (let k = 0; k < 3; k++) pos[v * 3 + k] = P[v * 3 + k] * .75 + (P[s.c[0] * 3 + k] + P[s.c[1] * 3 + k]) / 8; continue; } const q = s.n; if (s.m !== q && s.c.length) continue; for (let k = 0; k < 3; k++) pos[v * 3 + k] = (s.f[k] / q + 2 * s.e[k] / s.m + (q - 3) * P[v * 3 + k]) / q; }
  const G = [], fm = []; F.forEach((l, f) => l.forEach((v, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length]; G.push([v, E.get(key(v, b)).id, fi[f], E.get(key(a, v)).id]); fm.push(fmOf(g, f)); })); return pack(pos, G, fm);
}
/* 平らな面の集まりを、ふちの輪から張り直す。頂点が動いて、中の分け方が合わなくなったときに使う */
function redraw(m, F, n) {
  const E = new Map(), N = m.nv; for (const f of F) { const l = m.verts(f); l.forEach((v, i) => { const w = l[(i + 1) % l.length]; if (!E.delete(w * N + v)) E.set(v * N + w, [v, w]); }); } const next = new Map(); for (const [v, w] of E.values()) { if (next.has(v)) return null; next.set(v, w); } const rings = [], seen = new Set(); for (const s of next.keys()) { if (seen.has(s)) continue; const l = []; let v = s; while (!seen.has(v)) { seen.add(v); l.push(v); v = next.get(v); if (v === undefined) return null; } if (v !== s || l.length < 3) return null; rings.push(l); } if (!rings.length || !host.solid) return null;
  const k = [0, 1, 2].reduce((a, b) => Math.abs(n[b]) > Math.abs(n[a]) ? b : a), u = (k + 1) % 3, w = (k + 2) % 3, s = Math.sign(n[k]), ids = rings.flat(), P = rings.map(l => l.map(v => { const p = m.p(v); return [p[u] * s, p[w]]; })); let T; try { T = host.solid.lib().triangulate(P); } catch { return null; } if (!T?.length) return null; return host.solid.joinTris(T.map(t => t.map(i => ids[i])));
}
/* 遅い方法でしか作れないとき。画面では、Worker に頼み直す */
const SLOW = new Error('遅い計算');
export const STEP = {
  mirror(g, a) { [a.x, a.y, a.z].forEach((on, i) => { if (on) g = mirror1(g, i, a.cut); }); return g; },
  smooth(g, a) { for (let i = 0; i < a.level; i++) { if (g.idx.length > 6e5) throw new Refuse('面が多くなりすぎるので、途中で止めました。細かさを下げてください'); g = subdivide(g, a.keep); } return g; },
  bevel(g, a) {
    if (!(a.w > 0)) return g; const m = Mesh.fromGeo(g), lim = Math.cos(a.angle * RAD) + 1e-9, N = new Map(), nor = f => N.get(f) ?? N.set(f, m.normal(f).n).get(f), turn = h => { const p = nor(m.hf[h]), q = nor(m.hf[m.ht[h]]); return p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; }, L = [], flats = new Set(); for (const h of m.edges()) { if (m.ht[h] < 0) continue; const c = turn(h); if (c < lim) L.push(h); else if (c > 1 - 1e-9) { flats.add(h); flats.add(m.ht[h]); } } if (!L.length) return g;
    /* 平らにつながる面を、1 つの面とみなす */
    const own = new Map(); for (const f of m.faces()) { if (own.has(f)) continue; const l = [f]; own.set(f, l); for (let i = 0; i < l.length; i++) for (const h of m.loop(l[i])) { const q = flats.has(h) ? m.hf[m.ht[h]] : -1; if (q >= 0 && !own.has(q) && m.fm[q] === m.fm[f]) { own.set(q, l); l.push(q); } } } const wide = new Set([...own.values()].filter(l => l.length > 1)), normals = new Map([...wide].map(l => [l, nor(l[0])]));
    const r = O.bevel(m, L, a.seg, h => flats.has(h)), w = Math.min(a.w, r.max * .999); r.verts.forEach((v, i) => m.put(v, m.p(v).map((x, k) => x + r.dir[i][k] * w))); const now = new Map(r.kept); for (const l of wide) { if (!l.some(f => now.has(f) || m.fh[f] < 0)) continue; const F = l.map(f => now.get(f) ?? f).filter(f => m.fh[f] >= 0), q = redraw(m, F, normals.get(l)); if (q) m.replace(F, q); } return m.toGeo();
  },
  shell(g, a) { const up = a.t * (a.side + 1) / 2, dn = up - a.t, F0 = Mesh.fromGeo(g), shut = !F0.openEdges() && !F0.extra; let fail = false; const off = d => { if (!d) return g.pos; /* ほとんど同じ向きの面ばかりの頂点は、細かい差を無視すると安定する */ const p = swell(g, g.pos, false, d) ?? swell(g, g.pos, false, d, .03) ?? swell(g, g.pos, false, d, .2); if (!p) fail = true; return p; }, A = off(up), B = off(dn); if (fail) { if (!shut) throw new Refuse('厚みが大きすぎて、面が裏返ります。厚みを小さくしてください'); if (host.defer && host.ask) throw SLOW; return host.solid.hollow({ name: 'この物', g, skins: Array.from({ length: 256 }, (_, i) => i) }, up, -dn); } const n = g.pos.length / 3, F = facesOf(g), fm = F.map((_, f) => fmOf(g, f)), E = new Map(); F.forEach((l, f) => l.forEach((v, i) => { const w = l[(i + 1) % l.length], k = v < w ? v * n + w : w * n + v; (E.get(k) ?? E.set(k, []).get(k)).push([v, w, f]); })); const G = [...F, ...F.map(l => l.map(v => v + n).reverse())], M = [...fm, ...fm]; for (const l of E.values()) if (l.length === 1) { const [v, w, f] = l[0]; G.push([w, v, v + n, w + n]); M.push(fm[f]); } return pack([...A, ...B], G, M); },
  array(g, a) { const M = []; for (let i = 0; i < a.n; i++) { if (a.way === 'line') M.push(new Matrix4().makeTranslation(a.x * i, a.y * i, a.z * i).elements); else { const s = Math.abs(a.a) >= 359.999 ? a.a / a.n : a.n > 1 ? a.a / (a.n - 1) : 0; M.push(new Matrix4().makeTranslation(-a.r, 0, 0).multiply(new Matrix4().makeRotationZ(s * i * RAD)).multiply(new Matrix4().makeTranslation(a.r, 0, 0)).elements); } } return copies(g, M); },
  path(g, a) { if (!a.mats) throw new Refuse('沿わせる線を選んでください'); return copies(g, a.mats); },
  bool(g, a) { if (!a.g) throw new Refuse('組み合わせる相手を選んでください'); return host.solid.bool(a.op, [{ name: 'この物', g, skins: Array.from({ length: 256 }, (_, i) => i) }, { name: a.name, g: a.g, m: a.m, flip: a.flip }], { gap: a.op === 'cut' ? a.gap : 0 }).g; },
  join(g) { const L = host.shells(g); if (L.length < 2) return g; return host.solid.bool('add', L.map(x => ({ name: 'この物', g: x, skins: Array.from({ length: 256 }, (_, i) => i) }))).g; },
  twist(g, a) { const ax = +a.axis, u = (ax + 1) % 3, w = (ax + 2) % 3; g = slices(g, ax, a.cuts); const b = boxOf(g), lo = b.min[ax], L = b.max[ax] - lo || 1; return mapPos(g, (...p) => { const t = (p[ax] - lo) / L * a.a * RAD, c = Math.cos(t), s = Math.sin(t), q = [...p]; q[u] = p[u] * c - p[w] * s; q[w] = p[u] * s + p[w] * c; return q; }); },
  bend(g, a) { const ax = +a.axis, w = a.side ? (ax + 1) % 3 : (ax + 2) % 3, th = a.a * RAD; if (Math.abs(th) < 1e-6) return g; g = slices(g, ax, a.cuts); const b = boxOf(g), L = b.max[ax] - b.min[ax], m = (b.max[ax] + b.min[ax]) / 2; if (!(L > 0)) return g; const R = L / th; return mapPos(g, (...p) => { const t = (p[ax] - m) / R, r = R - p[w], q = [...p]; q[ax] = m + Math.sin(t) * r; q[w] = R - Math.cos(t) * r; return q; }); },
  taper(g, a) { const ax = +a.axis, u = (ax + 1) % 3, w = (ax + 2) % 3; g = slices(g, ax, a.cuts); const b = boxOf(g), lo = b.min[ax], L = b.max[ax] - lo || 1, k0 = Math.max(a.k, 1e-4); return mapPos(g, (...p) => { const k = 1 + (k0 - 1) * (p[ax] - lo) / L, q = [...p]; q[u] *= k; q[w] *= k; return q; }); },
};

/* ---------- 並びを順に当てる ---------- */
/** 立体の計算（solid.js）と部品分け（print.js の shells）は、使うときに読み込んで入れる。defer が真なら、重い計算を ask に頼む */
export const host = { solid: null, shells: null, defer: false, need: null, ask: null };
const ids = new WeakMap(); let idn = 0; const idOf = g => ids.get(g) ?? (ids.set(g, ++idn), idn), cache = new Map(), last = new Map(), wait = new Set(); let held = 0;
const put = (k, e) => { cache.set(k, e); held += e.g.idx.length; for (const [q, x] of cache) { if (cache.size < 400 && held < 2.4e7 || q === k) break; held -= x.g.idx.length; cache.delete(q); } }, take = k => { const e = cache.get(k); if (e) { cache.delete(k); cache.set(k, e); } return e; };
/** Worker でできた形を入れる */
export const fulfil = (k, r) => { wait.delete(k); put(k, r); };
/** 頼むのをやめる */
export const forget = k => wait.delete(k);
export const pending = () => wait.size > 0 || !!host.wanting;
/* 加工の値を、ただの値にする。相手の形や線も、ここで取り出す */
function resolve(m, o, d, t, W) {
  const a = {}; for (const k in MODS[m.type].p) a[k] = pv(m, k, t); let extra = ''; if (m.type === 'bool') { const w = d?.objs[a.ref], g = w && a.ref !== o.id && D.geoOf(w, d, t); if (g) { const M = W().invert().multiply(D.world(d, a.ref, t)); Object.assign(a, { g, m: M.elements, flip: M.determinant() < 0, name: w.name }); extra = idOf(g) + ':' + M.elements.map(x => x.toPrecision(12)).join(); } } else if (m.type === 'path') { const w = d?.objs[a.ref]; if (w?.line) { const inv = W().invert(); a.mats = Array.from({ length: a.n }, (_, i) => inv.clone().multiply(D.railFrame(d, a.ref, w.line.closed ? i / a.n : a.n > 1 ? i / (a.n - 1) : 0, a.turn, false, t)).elements); extra = a.mats.map(e => e.map(x => x.toPrecision(10)).join()).join(';'); } } const { g: _, m: __, mats: ___, ...plain } = a; return { a, key: m.type + JSON.stringify(plain) + extra };
}
const heavy = (type, g, a) => { const n = g.idx.length; return type === 'smooth' ? n * 4 ** a.level > 4e5 : type === 'bool' ? n + (a.g?.idx.length ?? 0) > 1.2e5 : type === 'join' ? n > 6e4 : type === 'bevel' ? n > 6e4 : (type === 'array' || type === 'path') ? n * a.n > 4e6 : n > 4e5; };
/** 加工まで済んだ形。upto があれば、その加工まで。戻り値 { g, errs: Map(加工の番号 → 理由), late } */
export function run(o, base, d, t = clock.t, upto = Infinity) {
  const errs = new Map(), s = ev(o.scale, t).map(v => Math.abs(v)); if (s.some(v => !(v > 1e-9))) return { g: base, errs }; const plain = s.every(v => v === 1), W = () => D.world(d, o.id, t).multiply(new Matrix4().makeScale(...s.map(v => 1 / v))); let g = base, key = 'b' + idOf(base), late = false; if (!plain) { key += '|s' + s.join(); let e = take(key); if (!e) put(key, e = { g: mapPos(base, (x, y, z) => [x * s[0], y * s[1], z * s[2]]) }); g = e.g; }
  let i = 0; for (const m of o.mods) { if (i++ >= upto) break; if (!m.on) continue; const { a, key: k } = resolve(m, o, d, t, W); key += '|' + k; let e = take(key); if (!e) { if (['bool', 'join', 'bevel', 'shell'].includes(m.type) && !host.solid) { host.wanting = true; host.need?.(); late = true; break; } const ask = () => { late = true; if (!wait.has(key)) { wait.add(key); host.ask(key, m.type, g, a, o.id); } }; if (wait.has(key) || host.defer && host.ask && heavy(m.type, g, a)) { ask(); break; } try { e = step(m.type, g, a); } catch (x) { if (x !== SLOW) throw x; ask(); break; } put(key, e); } if (e.err) errs.set(m.id, e.err); g = e.g; }
  if (late && upto === Infinity) { const q = last.get(o.id); return { g: q ?? base, errs, late }; } if (!plain) { key += '|u'; let e = take(key); if (!e) put(key, e = { g: mapPos(g, (x, y, z) => [x / s[0], y / s[1], z / s[2]]) }); g = e.g; } if (upto === Infinity) { last.set(o.id, g); if (last.size > 2000) last.delete(last.keys().next().value); } return { g, errs, late };
}
/** 1 つの加工を当てる。できないときは、当てる前の形と理由を返す */
export function step(type, g, a) { try { const r = STEP[type](g, a); if (!faceCount(r)) throw new Refuse('何も残りません'); for (const v of r.pos) if (!Number.isFinite(v)) throw new Refuse('計算できない値になりました'); return { g: r }; } catch (e) { if (e === SLOW) throw e; if (!(e instanceof Refuse)) console.warn(e); return { g, err: e instanceof Refuse ? e.message : 'できませんでした：' + e.message }; } }
export async function load() { const [s, p] = await Promise.all([import('./solid.js'), import('./print.js')]); await s.ready(); host.solid = s; host.shells = p.shells; host.wanting = false; }

/* ---------- 並びを変える ---------- */
export const newMod = (type, o, d) => { const m = { id: D.uid(), type, on: true }, b = boxOf(D.geoOf(o, d)), s = ev(o.scale).map(Math.abs), z = b.max.map((x, i) => (x - b.min[i]) * s[i]), min = Math.min(...z.filter(x => x > 0)), r = x => +x.toPrecision(2); if (type === 'bevel') m.w = { v: r(min * .05) }; if (type === 'shell') m.t = { v: r(Math.min(.002, min * .15)) }; if (type === 'array') { m.x = { v: r(z[0] * 1.25) }; m.r = { v: r(Math.max(z[0], z[1]) * 1.5) }; } if (type === 'bend') m.axis = String(z.indexOf(Math.max(...z))); return m; };
export const setMods = (d, id, fn) => D.edit(d, (n, own) => { const o = own(id), l = fn([...o.mods ?? []]); if (l.length) o.mods = l; else delete o.mods; });
export const setMod = (d, id, mid, k, v) => setMods(d, id, l => l.map(m => m.id !== mid ? m : { ...m, [k]: k !== 'on' && isTimed(MODS[m.type].p[k]) ? D.write(m[k], v, MODS[m.type].p[k].def) : v }));
