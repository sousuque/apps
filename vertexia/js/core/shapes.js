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
export const defaults = type => Object.fromEntries(Object.entries(SHAPES[type].p).map(([k, d]) => [k, d.def]));
/** 読み込んだ値を、使える範囲に直す */
export function tidyShape(s) {
  const D = SHAPES[s?.type]; if (!D) return null; const p = {}; for (const k in D.p) { const d = D.p[k]; let v = Number(s.p?.[k]); if (!Number.isFinite(v)) v = d.def; v = Math.min(d.max, Math.max(d.min, v)); p[k] = d.kind === 'int' ? Math.round(v) : v; }
  if (s.type === 'torus') p.w = Math.min(p.w, p.d / 2);
  if (s.type === 'text') { p.text = String(s.p?.text ?? 'Vertexia').slice(0, 500); p.font = String(s.p?.font ?? 'gothic').slice(0, 80); }
  return { type: s.type, p };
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
