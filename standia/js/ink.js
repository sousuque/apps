// 書き込みを描く。形は shapes() の 1 か所で作り、画面（canvas）と PDF の両方が読む
import { symbolPath } from "./symbols.js";

export const PENS = ["#d3271d", "#1f5fd0", "#16181d", "#157a43", "#c2620a"], MARKS = ["#ffd83a", "#ff9ec4", "#8fe08a", "#8fd0ff"];
export const MARK_ALPHA = .45, FONT = '"Zen Kaku Gothic New","Hiragino Kaku Gothic ProN","Noto Sans CJK JP","Yu Gothic",sans-serif';

/** 点の並びを、中点をつなぐなめらかな線にする */
function curve(p, W, H) {
  const P = i => [p[i * 2] * W, p[i * 2 + 1] * H], n = p.length / 2, [x0, y0] = P(0), out = [["M", x0, y0]];
  if (n === 1) return [...out, ["L", x0 + .01, y0]]; if (n === 2) return [...out, ["L", ...P(1)]];
  for (let i = 1; i < n - 1; i++) { const [x, y] = P(i), [a, b] = P(i + 1); if (i === n - 2) out.push(["Q", x, y, a, b]); else out.push(["Q", x, y, (x + a) / 2, (y + b) / 2]); }
  return out;
}
/** 1 つの書き込みを { at, fill, line, lw, color, alpha } にする。W × H は、ページ全体の大きさ。文字は null */
export function shapes(it, W, H) {
  if (it.t === "pen" || it.t === "mk") return { x: 0, y: 0, line: curve(it.p, W, H), lw: it.w * W, color: it.c, mark: it.t === "mk" };
  if (it.t === "sy") { const s = symbolPath(it, W); return s && { x: it.x * W, y: it.y * H, ...s, color: it.c }; }
  return null;
}
/** 白黒反転のときの色。暗い所で見えるように明るくする */
export function lit(c) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); if (Math.max(r, g, b) < 70) return "#f4f4f4";
  return "#" + [r, g, b].map(v => Math.round(v + (255 - v) * .42).toString(16).padStart(2, "0")).join("");
}
function trace(ctx, cmds) { ctx.beginPath(); for (const [c, ...v] of cmds) c === "M" ? ctx.moveTo(...v) : c === "L" ? ctx.lineTo(...v) : c === "Q" ? ctx.quadraticCurveTo(...v) : c === "C" ? ctx.bezierCurveTo(...v) : ctx.closePath(); }
/** ctx は、ページの左上が原点になるように動かしておく */
export function drawItem(ctx, it, W, H, dark = false) {
  ctx.save(); const color = dark ? lit(it.c) : it.c; ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = ctx.fillStyle = color;
  if (it.t === "tx") { const z = it.z * W; ctx.font = `500 ${z}px ${FONT}`; ctx.textBaseline = "alphabetic"; it.s.split("\n").forEach((s, i) => ctx.fillText(s, it.x * W, it.y * H + z * (1.35 * i + 1.05))); }
  else { const s = shapes(it, W, H); if (s) { ctx.translate(s.x, s.y); if (s.mark) ctx.globalAlpha = dark ? .38 : MARK_ALPHA; if (s.fill) { trace(ctx, s.fill); ctx.fill(); } if (s.line) { trace(ctx, s.line); ctx.lineWidth = s.lw; ctx.stroke(); } } }
  ctx.restore();
}
/** マーカーを先に描き、線や文字が隠れないようにする */
export function drawItems(ctx, items, W, H, dark) { for (const i of items) if (i.t === "mk") drawItem(ctx, i, W, H, dark); for (const i of items) if (i.t !== "mk") drawItem(ctx, i, W, H, dark); }
/** 見せる層の書き込みだけ */
export const visible = (items, layers) => { const on = new Set(layers.filter(l => l.on).map(l => l.id)); return items.filter(i => on.has(i.l)); };
