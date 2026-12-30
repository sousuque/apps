// 図形。値はメートル。原点は図形の中心。円の頂点は、ちょうど X 軸と Y 軸の上に来るので、指定した寸法と一致する
import { geo } from './geo.js';
const mm = v => v / 1000, turn = (i, n) => { const q = i * 4 / n; return Number.isInteger(q) ? [[1, 0], [0, 1], [-1, 0], [0, -1]][q % 4] : [Math.cos(i / n * 2 * Math.PI), Math.sin(i / n * 2 * Math.PI)]; };
const len = (label, d, min = 1e-6) => ({ label, kind: 'len', def: mm(d), min, max: 1000 }), int = (label, def, min, max, step = 1) => ({ label, kind: 'int', def, min, max, step });
export const SHAPES = {
  box: { name: '立方体', p: { x: len('幅', 20), y: len('奥行き', 20), z: len('高さ', 20) } },
  sphere: { name: '球', p: { d: len('直径', 20), seg: int('横の分割', 48, 4, 256, 4), ring: int('縦の分割', 24, 2, 128, 2) } },
  cylinder: { name: '円柱', p: { d: len('直径', 20), h: len('高さ', 20), seg: int('分割', 64, 3, 512) } },
  cone: { name: '円すい', p: { d: len('下の直径', 20), t: len('上の直径', 0, 0), h: len('高さ', 20), seg: int('分割', 64, 3, 512) } },
  torus: { name: '輪', p: { d: len('外側の直径', 30), w: len('太さ', 8), seg: int('周りの分割', 64, 4, 512, 4), side: int('断面の分割', 24, 4, 128, 4) } },
  plane: { name: '平面', p: { x: len('幅', 40), y: len('奥行き', 40) } },
  text: { name: '文字', p: { size: len('文字の大きさ', 20), depth: len('厚み', 4) } },
};
/* 図形の一覧には出さない形。SVG から作る（輪郭は、物の outline にある） */
const SPECIAL = { art: { name: 'SVG の形', p: { width: len('幅', 40), depth: len('厚み', 4), deg: { label: '回す角度', kind: 'deg', def: 360, min: 1, max: 360 }, seg: int('周りの分割', 64, 3, 512) } } };
export const defOf = type => SHAPES[type] ?? SPECIAL[type];
export const defaults = type => Object.fromEntries(Object.entries(defOf(type).p).map(([k, d]) => [k, d.def]));
/** 読み込んだ値を、使える範囲に直す */
export function tidyShape(s) {
  const D = typeof s?.type === 'string' && (Object.hasOwn(SHAPES, s.type) || Object.hasOwn(SPECIAL, s.type)) ? defOf(s.type) : null; if (!D) return null; const p = {}; for (const k in D.p) { const d = D.p[k]; let v = Number(s.p?.[k]); if (!Number.isFinite(v)) v = d.def; v = Math.min(d.max, Math.max(d.min, v)); p[k] = d.kind === 'int' ? Math.round(v) : v; }
  if (s.type === 'torus') p.w = Math.min(p.w, p.d / 2);
  if (s.type === 'text') { p.text = String(s.p?.text ?? 'Vertexia').slice(0, 500); p.font = String(s.p?.font ?? 'gothic').slice(0, 80); }
  if (s.type === 'art') p.mode = ['out', 'left', 'mid', 'line'].includes(s.p?.mode) ? s.p.mode : 'out';
  return { type: s.type, p };
}
/* 輪郭 { h: 縦 ÷ 横, out, half, line }。どれも { pts: [x, y, …], rings: [点の数], caps: [番号の並び] }。横の長さを 1 とし、x は左端が 0（half は真ん中が 0）、y は下が 0 */
const part = q => { if (!q || !Array.isArray(q.pts) || !Array.isArray(q.rings) || !Array.isArray(q.caps)) return null; const n = q.pts.length / 2; if (n < 3 || n > 6e4 || !Number.isInteger(n) || !q.pts.every(v => Number.isFinite(v) && Math.abs(v) < 1e4) || !q.rings.every(r => Number.isInteger(r) && r > 2) || q.rings.reduce((a, b) => a + b, 0) !== n || !q.caps.every(c => Array.isArray(c) && c.length > 2 && c.every(v => Number.isInteger(v) && v >= 0 && v < n))) return null; return { pts: q.pts, rings: q.rings, caps: q.caps }; };
export function tidyOutline(o) { const out = part(o?.out), line = part(o?.line); if (!out && !line) return undefined; return { h: Number.isFinite(o.h) ? Math.min(1e4, Math.max(1e-4, o.h)) : 1, out, half: part(o.half), line }; }
const arts = new WeakMap();
/** SVG の輪郭から作った形。mode は、out 厚みを付ける、left 左端を軸に回す、mid 真ん中を軸に回す、line 線を壺のように回す */
export function artGeo(o, p) { let m = arts.get(o); if (!m) arts.set(o, m = new Map()); const k = JSON.stringify(p); let g = m.get(k); if (!g) { if (m.size > 60) m.clear(); m.set(k, g = art(o, p)); } return g; }
function art(o, p) {
  const q = (p.mode === 'line' ? o.line : p.mode === 'mid' ? o.half : null) ?? o.out ?? o.line, n = q.pts.length / 2, w = p.width, X = i => q.pts[i * 2] * w, Y = i => (q.pts[i * 2 + 1] - o.h / 2) * w, pos = [], F = [];
  if (p.mode === 'out') { for (const z of [-p.depth / 2, p.depth / 2]) for (let i = 0; i < n; i++) pos.push(X(i) - w / 2, Y(i), z); for (const c of q.caps) F.push([...c].reverse(), c.map(v => v + n)); let s = 0; for (const r of q.rings) { for (let i = 0; i < r; i++) { const a = s + i, b = s + (i + 1) % r; F.push([a, b, b + n, a + n]); } s += r; } return geo(pos, F); }
  const full = p.deg >= 359.999, seg = full ? p.seg : Math.max(1, Math.round(p.seg * p.deg / 360)), cols = full ? seg : seg + 1, at = [], on = i => X(i) < w * 1e-6; for (let i = 0; i < n; i++) { if (on(i)) { at.push([pos.length / 3]); pos.push(0, 0, Y(i)); continue; } const l = []; for (let j = 0; j < cols; j++) { const [c, s] = full ? turn(j, seg) : [Math.cos(j / seg * p.deg * Math.PI / 180), Math.sin(j / seg * p.deg * Math.PI / 180)]; l.push(pos.length / 3); pos.push(X(i) * c, X(i) * s, Y(i)); } at.push(l); } const V = (i, j) => at[i].length === 1 ? at[i][0] : at[i][j % cols];
  let s = 0; for (const r of q.rings) { for (let i = 0; i < r; i++) { const a = s + i, b = s + (i + 1) % r; if (on(a) && on(b)) continue; for (let j = 0; j < seg; j++) { const l = [V(a, j), V(a, j + 1), V(b, j + 1), V(b, j)].filter((v, k, m) => v !== m[(k + 1) % m.length]); if (l.length > 2) F.push(l); } } s += r; } if (!full) for (const c of q.caps) F.push(c.map(v => V(v, 0)), c.map(v => V(v, seg)).reverse()); return geo(pos, F);
}
const MAKE = {
  box({ x, y, z }) { const a = x / 2, b = y / 2, c = z / 2; return [[-a, -b, -c, a, -b, -c, a, b, -c, -a, b, -c, -a, -b, c, a, -b, c, a, b, c, -a, b, c], [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]]; },
  plane({ x, y }) { const a = x / 2, b = y / 2; return [[-a, -b, 0, a, -b, 0, a, b, 0, -a, b, 0], [[0, 1, 2, 3]]]; },
  sphere({ d, seg, ring }) {
    const r = d / 2, P = [0, 0, r], F = []; for (let j = 1; j < ring; j++) { const w = j / ring * Math.PI, z = j * 2 === ring ? 0 : r * Math.cos(w), q = j * 2 === ring ? r : r * Math.sin(w); for (let i = 0; i < seg; i++) { const [c, s] = turn(i, seg); P.push(q * c, q * s, z); } } P.push(0, 0, -r);
    const at = (j, i) => 1 + (j - 1) * seg + i % seg, end = P.length / 3 - 1; for (let i = 0; i < seg; i++) { F.push([0, at(1, i), at(1, i + 1)]); for (let j = 1; j < ring - 1; j++) F.push([at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i + 1)]); F.push([at(ring - 1, i), end, at(ring - 1, i + 1)]); } return [P, F];
  },
  cylinder({ d, h, seg }) { return MAKE.cone({ d, t: d, h, seg }); },
  cone({ d, t, h, seg }) {
    const P = [], F = [], ring = (r, z) => { const s = P.length / 3; if (!r) { P.push(0, 0, z); return [s]; } for (let i = 0; i < seg; i++) { const [c, q] = turn(i, seg); P.push(r * c, r * q, z); } return Array.from({ length: seg }, (_, i) => s + i); }, a = ring(d / 2, -h / 2), b = ring(t / 2, h / 2);
    if (a.length > 1) F.push([...a].reverse()); if (b.length > 1) F.push(b); for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; F.push(b.length > 1 ? [a[i], a[j], b[j], b[i]] : [a[i], a[j], b[0]]); } return [P, F];
  },
  torus({ d, w, seg, side }) {
    const R = (d - w) / 2, r = w / 2, P = [], F = []; for (let i = 0; i < seg; i++) { const [c, s] = turn(i, seg); for (let j = 0; j < side; j++) { const [a, b] = turn(j, side); P.push((R + r * a) * c, (R + r * a) * s, r * b); } }
    for (let i = 0; i < seg; i++) for (let j = 0; j < side; j++) { const k = (i + 1) % seg, m = (j + 1) % side; F.push([i * side + j, k * side + j, k * side + m, i * side + m]); } return [P, F];
  },
};
const memo = new Map();
/** 図形の形。同じ値なら同じものを返す（文字だけは js/core/text.js が作る） */
export function shapeGeo(s) { const k = JSON.stringify(s); let g = memo.get(k); if (!g) { if (memo.size > 300) memo.clear(); memo.set(k, g = geo(...MAKE[s.type](s.p))); } return g; }
