// Node のテストで、同梱の書体を読む
import fs from "node:fs";
import { addFace } from "../js/font.js";
const dir = new URL("../vendor/fonts/", import.meta.url);
export const loadAll = () => { for (const f of fs.readdirSync(dir)) if (f.endsWith(".ttf")) addFace(f.slice(0, -4), new Uint8Array(fs.readFileSync(new URL(f, dir)))); };
/** 文字の枠と枝・三角形・矢印の重なりを、図の座標で調べる（作る側の計算とは別に、できた絵だけを見る） */
export function clashes(lay) {
  const out = [], B = lay.texts.filter(t => t.s.w > 0).map(t => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const r of t.s.runs) for (const { g, x, y } of r.glyphs) { const b = g.bbox, k = r.size / r.face.upem; if (!isFinite(b.minX)) continue; const X = t.x + r.x + x, Y = t.y + r.y + y; x0 = Math.min(x0, X + (b.minX + b.minY * r.skew) * k); x1 = Math.max(x1, X + (b.maxX + b.maxY * r.skew) * k); y0 = Math.min(y0, Y - b.maxY * k); y1 = Math.max(y1, Y - b.minY * k); }
    return { t, x0, x1, y0, y1 };
  }).filter(b => b.x1 > b.x0);
  const name = b => b.t.kind + ":" + b.t.s.runs.map(r => r.s).join("");
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (a.x0 < b.x1 - .05 && b.x0 < a.x1 - .05 && a.y0 < b.y1 - .05 && b.y0 < a.y1 - .05) out.push(`文字どうし ${name(a)} ${name(b)}`); }
  const hit = (b, p, q) => { let t0 = 0, t1 = 1; const w = lay.st.line / 2; for (const [s, d, lo, hi] of [[p[0], q[0] - p[0], b.x0 - w, b.x1 + w], [p[1], q[1] - p[1], b.y0 - w, b.y1 + w]]) { if (Math.abs(d) < 1e-9) { if (s <= lo || s >= hi) return false; continue; } let a = (lo - s) / d, c = (hi - s) / d; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); } return t0 < t1 - 1e-9; };
  const segs = [];
  for (const l of lay.lines) for (let i = 1; i < l.pts.length; i++) segs.push(["枝", l.pts[i - 1], l.pts[i], l]);
  for (const t of lay.tris) for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) segs.push(["三角形", t.pts[i], t.pts[j], t]);
  for (const [k, p, q] of segs) for (const b of B) if (hit(b, p, q)) out.push(`${k}と文字 ${name(b)}`);
  /* 枝どうしの交わり（端の点を共有するものは除く） */
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) { const [, a, b, u] = segs[i], [, c, d, v] = segs[j]; if (u === v) continue; if (cr(a, b, c) * cr(a, b, d) < -1e-6 && cr(c, d, a) * cr(c, d, b) < -1e-6) out.push("枝どうし"); }
  const curves = [];
  for (const a of lay.arrows) { const P = [[a.x1, a.y1], [a.x1, a.yb]]; for (let i = 1; i <= 24; i++) { const t = i / 24, u = 1 - t; P.push([a.x1 * (u ** 3 + 3 * u * u * t) + a.x2 * (3 * u * t * t + t ** 3), a.yb * (u ** 3 + t ** 3) + a.c * 3 * u * t]); } P.push([a.x2, a.y2]); curves.push(P); for (let i = 1; i < P.length; i++) for (const b of B) if (hit(b, P[i - 1], P[i])) { out.push(`矢印と文字 ${name(b)}`); break; } }
  return out;
}
