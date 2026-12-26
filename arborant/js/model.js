// 作品のデータ。文字列と図は、どちらも fig.tree から作る
//   doc = { v, id, title, created, updated, style, num: { on, start }, figs }
//   fig = { id, title, src: 文字列（書きかけで誤りのあるものも残す）, tree: 直前の正しい木, nid, arrows: [{ id, from, to, label, dash, both, depth }], trans: 訳文 }
import * as T from "./tree.js";
import { STYLE } from "./layout.js";
import { LATIN, JA } from "./font.js";
import { uid, clamp } from "./util.js";

export const EXAMPLE = "[S [NP 太郎が] [VP [NP 本を] [V 読んだ]]]";
export function newFig(src = EXAMPLE, o = {}) { const f = { id: uid(), title: o.title || "", src, tree: null, nid: 1, arrows: [], trans: o.trans || "" }; f.tree = T.parse(src).tree || T.parse("[S]").tree; T.number(f); o.after?.(f); return f; }
export const newDoc = (fig = newFig(), title = "無題") => ({ v: 1, id: uid(), title, created: Date.now(), updated: Date.now(), style: { ...STYLE }, num: { on: false, start: 1 }, figs: [fig] });
export const copyFig = f => ({ ...structuredClone(f), id: uid() });

/** 文字列を書き直した。正しければ木も入れ替え、誤りがあれば直前の木を残す。誤りを返す */
export function setText(fig, src) { fig.src = src; const r = T.parse(src); if (r.error) return r.error; fig.tree = T.carry(fig.tree, r.tree); T.number(fig); return null; }
/** 図で木を変えた。文字列を作り直し、範囲を付け直す */
export function setTree(fig, pretty = fig.src.trim().includes("\n")) {
  T.number(fig); fig.src = T.toText(fig.tree, pretty); const { tree } = T.parse(fig.src);
  (function same(o, n) { n.id = o.id; if (o.g && n.k === "w") n.g = o.g; o.c.forEach((c, i) => same(c, n.c[i])); })(fig.tree, tree); fig.tree = tree;
}

/* ---------- 読み込んだデータを確かめ、決まった形だけを取り出す ---------- */
const str = (v, n = 20000) => typeof v === "string" ? v.slice(0, n) : "", num = (v, a, b, d) => typeof v === "number" && isFinite(v) ? clamp(v, a, b) : d, col = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d;
export const LIMIT = { size: [10, 48], gapX: [4, 120], gapY: [10, 160], angle: [25, 80], line: [.5, 5] };
export function tidyStyle(s = {}) {
  const o = { ...STYLE }; for (const k in LIMIT) o[k] = num(s[k], ...LIMIT[k], o[k]);
  for (const k of ["ink", "leafInk", "edge", "arrow"]) o[k] = col(s[k], o[k]); o.bg = s.bg === null ? null : col(s.bg, o.bg);
  if (Object.hasOwn(LATIN, s.latin)) o.latin = s.latin; if (Object.hasOwn(JA, s.ja)) o.ja = s.ja; if (s.leaf === "bottom") o.leaf = "bottom"; return o;
}
function tidyFig(f) {
  let n = 0; const ids = new Set(), node = (q, d) => { if (!q || d > 150 || ++n > 5000) throw new Error("木が大きすぎるか、壊れています"); const k = q.k === "w" ? "w" : "n", id = /^n\d+$/.test(q.id) && !ids.has(q.id) ? q.id : undefined; if (id) ids.add(id); const r = { k, t: T.cleanLabel(str(q.t, 2000), false).t, tri: k === "n" && !!q.tri, c: k === "n" && Array.isArray(q.c) ? q.c.map(c => node(c, d + 1)) : [], id }; if (k === "w" && q.g) r.g = str(q.g, 2000); return r; };
  const o = { id: str(f.id, 40).replace(/[^\w-]/g, "") || uid(), title: str(f.title, 200), src: str(f.src, 200000), tree: null, nid: 1, arrows: [], trans: str(f.trans, 5000) };
  o.tree = f.tree ? node(f.tree, 0) : T.parse(o.src).tree || T.parse("[S]").tree; if (o.tree.k !== "n") o.tree.k = "n";
  o.nid = Math.max(1, num(f.nid, 1, 1e9, 1), ...[...ids].map(i => +i.slice(1) + 1)); T.number(o);
  const err = T.parse(o.src).error; if (err) { const keep = o.src; setTree(o, false); o.src = keep; } else setText(o, o.src);
  const aid = new Set(); for (const a of Array.isArray(f.arrows) ? f.arrows.slice(0, 200) : []) if (a && /^n\d+$/.test(a.from) && /^n\d+$/.test(a.to)) { let id = /^a\w+$/.test(a.id) ? a.id : ""; if (!id || aid.has(id)) id = "a" + uid(); aid.add(id); o.arrows.push({ id, from: a.from, to: a.to, label: str(a.label, 500), dash: !!a.dash, both: !!a.both, depth: num(a.depth, 0, 200, 0) }); }
  return o;
}
export function tidy(d) {
  if (!d || typeof d !== "object" || !Array.isArray(d.figs) || !d.figs.length) throw new Error("Arborant の作品ではありません");
  const seen = new Set(), figs = d.figs.slice(0, 200).map(tidyFig); for (const f of figs) { if (seen.has(f.id)) f.id = uid(); seen.add(f.id); }
  return { v: 1, id: str(d.id, 40).replace(/[^\w-]/g, "") || uid(), title: str(d.title, 200) || "無題", created: num(d.created, 0, 1e14, Date.now()), updated: num(d.updated, 0, 1e14, Date.now()), style: tidyStyle(d.style), num: { on: !!d.num?.on, start: Math.round(num(d.num?.start, 0, 9999, 1)) }, figs };
}
export const toFile = doc => JSON.stringify({ app: "arborant", doc }, null, 1);
export function fromFile(text) { let j; try { j = JSON.parse(text); } catch { throw new Error("読めないファイルです"); } if (j?.app !== "arborant") throw new Error("Arborant の作業用ファイルではありません"); return tidy(j.doc); }
export const numberOf = (doc, i) => doc.num.on ? `(${doc.num.start + i})` : "";
