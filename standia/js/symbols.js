// 書き込みの記号。輪郭を 1 か所で作り、画面と PDF の両方が読む。長さは、譜線の間隔 = 1（書き込みの z がその大きさ）
import { GLYPHS } from "./glyphs.js";
import { setSymbolSize } from "./model.js";

const U = 250, K = .5523;
const parse = d => (d.match(/[MLCQZ][^MLCQZ]*/g) || []).map(s => [s[0], ...(s.slice(1).match(/-?[\d.]+/g) || []).map(Number)]);
const move = (cmds, dx, dy, k = 1) => cmds.map(([c, ...v]) => [c, ...v.map((n, i) => n * k + (i % 2 ? dy : dx))]);
const glyphs = (...names) => { let x = 0; const out = []; for (const n of names) { const g = GLYPHS[n]; out.push(...move(parse(g[5]), x, 0, 1 / U)); x += g[0] / U; } return { fill: out }; };
const circle = (x, y, r) => [["M", x + r, y], ["C", x + r, y + r * K, x + r * K, y + r, x, y + r], ["C", x - r * K, y + r, x - r, y + r * K, x - r, y], ["C", x - r, y - r * K, x - r * K, y - r, x, y - r], ["C", x + r * K, y - r, x + r, y - r * K, x + r, y], ["Z"]];
const lines = (...pts) => pts.map((p, i) => [i ? "L" : "M", ...p]);

const DEF = {
  breath: ["ブレス", glyphs("breath")], vbreath: ["ブレス（V）", { line: lines([-.7, -1.6], [0, 0], [.7, -1.6]), lw: .22 }], caesura: ["カエスーラ", glyphs("caesura")], fermata: ["フェルマータ", glyphs("fermataA")],
  glasses: ["注意（めがね）", { line: [...circle(-1.35, 0, 1), ...circle(1.35, 0, 1), ["M", -.38, -.2], ["C", -.2, -.5, .2, -.5, .38, -.2], ["M", -2.3, -.3], ["L", -2.9, -1], ["M", 2.3, -.3], ["L", 2.9, -1]], lw: .2 }],
  attn: ["注意（！）", { line: lines([0, -2.4], [0, -.8]), fill: circle(0, 0, .28), lw: .42 }], ring: ["まる", { line: circle(0, 0, 2.2), lw: .2 }],
  pp: ["ピアニッシモ", glyphs("dynP", "dynP")], p: ["ピアノ", glyphs("dynP")], mp: ["メゾピアノ", glyphs("dynM", "dynP")], mf: ["メゾフォルテ", glyphs("dynM", "dynF")], f: ["フォルテ", glyphs("dynF")], ff: ["フォルティッシモ", glyphs("dynF", "dynF")], fp: ["フォルテピアノ", glyphs("dynF", "dynP")], sfz: ["スフォルツァンド", glyphs("dynS", "dynF", "dynZ")],
  cresc: ["だんだん強く", { hair: 1, lw: .16 }], dim: ["だんだん弱く", { hair: -1, lw: .16 }],
  accent: ["アクセント", glyphs("accentA")], marcato: ["マルカート", glyphs("marcA")], tenuto: ["テヌート", glyphs("tenutoA")], stacc: ["スタッカート", glyphs("staccA")], trill: ["トリル", glyphs("trill")], down: ["ダウン・ボウ", glyphs("downBow")], up: ["アップ・ボウ", glyphs("upBow")],
  sharp: ["シャープ", glyphs("sharp")], flat: ["フラット", glyphs("flat")], natural: ["ナチュラル", glyphs("natural")], segno: ["セーニョ", glyphs("segno")], coda: ["コーダ", glyphs("coda")],
};
const boxOf = cmds => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [, ...v] of cmds) for (let i = 0; i < v.length; i += 2) { a = Math.min(a, v[i]); c = Math.max(c, v[i]); b = Math.min(b, v[i + 1]); d = Math.max(d, v[i + 1]); } return [a, b, c, d]; };
// 中心を (0, 0) にそろえる
const make = ([name, s]) => { if (s.hair) return { name, ...s, w: 0, h: 1.6 }; const m = (s.lw || 0) / 2, [a, b, c, d] = boxOf([...(s.fill || []), ...(s.line || [])]), X = -(a + c) / 2, Y = -(b + d) / 2; return { name, lw: s.lw, fill: s.fill && move(s.fill, X, Y), line: s.line && move(s.line, X, Y), w: c - a + m * 2, h: d - b + m * 2 }; };
export const SYMBOLS = Object.fromEntries(Object.entries(DEF).map(([k, v]) => [k, make(v)]));
export const HAIR = .16;
/** 記号の大きさ（ページの幅に対する割合） */
export const sizeOf = it => { const s = SYMBOLS[it.k]; return !s ? [it.z * 2, it.z * 2] : s.hair ? [it.n || HAIR, it.z * s.h] : [it.z * s.w, it.z * s.h]; };
setSymbolSize(sizeOf);

/** 記号の線と塗り。W はページの幅（描く先の長さ）。{ fill, line, lw } を、中心からの位置で返す */
export function symbolPath(it, W) {
  const s = SYMBOLS[it.k], z = it.z * W; if (!s) return null;
  if (s.hair) { const w = (it.n || HAIR) * W / 2, h = z * s.h / 2, a = s.hair > 0 ? -w : w; return { line: [["M", -a, -h], ["L", a, 0], ["L", -a, h]], lw: s.lw * z }; }
  return { fill: s.fill && move(s.fill, 0, 0, z), line: s.line && move(s.line, 0, 0, z), lw: (s.lw || 0) * z };
}
