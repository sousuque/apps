// 立体の文字。書体の輪郭を重なりのない形に整えてから、厚みを付ける
import fontkit from '../../vendor/fontkit/fontkit.mjs';
import { ready, joinTris } from './solid.js';
import { geo, boxOf } from './geo.js';
import { midOf } from './math.js';
import { Refuse } from './doc.js';
export const openFont = b => { let f; try { f = fontkit.create(new Uint8Array(b)); if (f.fonts) f = f.fonts[0]; } catch { } if (!f?.unitsPerEm) throw new Refuse('フォントとして読めません（TTF・OTF に対応しています）'); return f; };
export const fontName = f => String(f.fullName || f.familyName || f.postscriptName || 'フォント').slice(0, 80);
/* 曲線を短い線に分ける。em に対して 1/800 より外れない細かさ */
function loops(cmds, em) {
  const out = []; let l = null, x = 0, y = 0; const add = (a, b) => { const p = l?.at(-1); if (l && (Math.abs(p[0] - a) > 1e-6 || Math.abs(p[1] - b) > 1e-6)) l.push([a, b]); x = a; y = b; }, steps = d => Math.min(24, Math.max(2, Math.ceil(Math.sqrt(d * 800 / em / 6))));
  for (const { command: c, args: a } of cmds) {
    if (c === 'moveTo') { l = [[a[0], a[1]]]; out.push(l); [x, y] = a; } else if (c === 'lineTo') add(a[0], a[1]);
    else if (c === 'quadraticCurveTo') { const [X, Y, p, q] = a, x0 = x, y0 = y, n = steps(Math.hypot(x0 - 2 * X + p, y0 - 2 * Y + q) * 2); for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; add(u * u * x0 + 2 * u * t * X + t * t * p, u * u * y0 + 2 * u * t * Y + t * t * q); } }
    else if (c === 'bezierCurveTo') { const [X, Y, V, W, p, q] = a, x0 = x, y0 = y, n = steps(Math.max(Math.hypot(x0 - 2 * X + V, y0 - 2 * Y + W), Math.hypot(X - 2 * V + p, Y - 2 * W + q)) * 5); for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; add(u * u * u * x0 + 3 * u * u * t * X + 3 * u * t * t * V + t * t * t * p, u * u * u * y0 + 3 * u * u * t * Y + 3 * u * t * t * W + t * t * t * q); } }
  }
  return out.map(l => { const a = l[0], b = l.at(-1); if (l.length > 1 && Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) l.pop(); return l; }).filter(l => l.length > 2);
}
const area = l => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** 戻り値 { geo, miss: [書体にない字] } */
export async function textGeo(font, { text, size, depth }) {
  const W = await ready(), em = font.unitsPerEm, k = size / em, polys = [], miss = new Set(), lead = em * 1.4;
  text.split('\n').forEach((line, n) => { for (const c of line) if (!/\s/.test(c) && !font.hasGlyphForCodePoint(c.codePointAt(0))) miss.add(c); const r = font.layout(line); let x = 0; r.glyphs.forEach((g, i) => { const p = r.positions[i], L = loops(g.path.commands, em); if (L.length) { const big = L.reduce((a, b) => Math.abs(area(b)) > Math.abs(area(a)) ? b : a), rev = area(big) < 0; for (const l of L) { const q = l.map(([a, b]) => [a + x + p.xOffset, b + p.yOffset - n * lead]); polys.push(rev ? q.reverse() : q); } } x += p.xAdvance; }); });
  if (!polys.length) throw new Refuse('形になる文字がありません'); const cs = new W.CrossSection(polys), rings = cs.toPolygons().filter(l => Math.abs(area(l)) > 1e-6); cs.delete(); if (!rings.length) throw new Refuse('形になる文字がありません');
  const flat = rings.flat(), n = flat.length, pos = []; for (const z of [-depth / 2, depth / 2]) for (const p of flat) pos.push(p[0] * k, p[1] * k, z); const caps = joinTris(W.triangulate(rings).map(t => [...t])), faces = caps.flatMap(f => [[...f].reverse(), f.map(v => v + n)]);
  let s = 0; for (const l of rings) { for (let i = 0; i < l.length; i++) { const a = s + i, b = s + (i + 1) % l.length; faces.push([a, b, b + n, a + n]); } s += l.length; }
  const g = geo(pos, faces), c = midOf(boxOf(g)); for (let i = 0; i < g.pos.length; i += 3) { g.pos[i] -= c[0]; g.pos[i + 1] -= c[1]; } return { geo: { pos: g.pos, idx: g.idx, off: g.off }, miss: [...miss] };
}
