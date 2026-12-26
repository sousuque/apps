// 書き出しの見本を作る：node tests/export.mjs 出す先のフォルダ
import fs from "node:fs"; import path from "node:path";
import { parse, number, walk, words } from "../js/tree.js"; import { layout, STYLE } from "../js/layout.js"; import { toSvg, toPdf } from "../js/render.js"; import { toLatex } from "../js/latex.js"; import { loadAll } from "./fonts.mjs"; import { build } from "./layout.test.mjs";
loadAll(); const dir = process.argv[2]; fs.mkdirSync(dir, { recursive: true });
const rnd = seed => () => (seed = seed * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff;
const F = (s, o = {}) => { const f = { tree: parse(s).tree, arrows: [], trans: "", nid: 1 }; if (!f.tree) throw Error(parse(s).error.msg); number(f); o.f?.(f, t => [...walk(f.tree)].map(q => q.node).filter(n => n.t === t)); return f; };
export const CASES = {
  example: [[F("[S [NP 太郎が] [VP [NP 本を] [V 読んだ]]]")], {}],
  mixed: [[F("[TP [DP_i^ 赤い本を] [T' [\\i{v}P [DP_{sg} ɕiɴbɯɴ] [V^{0} t͡ʃɯː]] [T ∅]]]", { f: (f, g) => { g("ɕiɴbɯɴ")[0].g = "新聞_{ACC}"; g("t͡ʃɯː")[0].g = "‘kiss’"; f.trans = "「太郎が New York で本を読んだ」"; } })], {}],
  wh: [[F("[CP [DP_i 何を] [C' [TP [DP 太郎が] [T' [VP [DP t_i] [V 読んだ]] T]] [C の]]]", { f: (f, g) => { f.arrows.push({ id: "a", from: g("t_i")[0].id, to: g("DP_i")[0].id, label: "\\i{wh} 移動", dash: true }); } })], { leaf: "bottom", leafInk: "#a3312a" }],
  special: [[F('[X\\^\\_ "a & b" "50% #1 $x" "\\\\foo {b}" "~<>|" "\\[p, q=r\\]" "it\'s \\"q\\"" [Y^ "\\b{太字}と\\i{斜体}" "x_{i_j}^{2}"] [Z\'\' ∅] [\\b{W}] ["" "a--b"]]')], { latin: "sans", ja: "gothic" }],
  deep: [[F(build(rnd(1), 10, 30))], { leaf: "bottom" }],
};
if (process.argv[1].endsWith("export.mjs")) for (const [k, [figs, s]] of Object.entries(CASES)) {
  const lays = figs.map(f => layout(f, { ...STYLE, ...s })), w = (e, d) => fs.writeFileSync(path.join(dir, k + e), d);
  w("-text.svg", toSvg(lays, { text: true, title: k }).svg); w("-outline.svg", toSvg(lays, { title: k }).svg); w(".pdf", new Uint8Array(await (await toPdf([{ lays, bg: "#ffffff" }], { title: k })).arrayBuffer())); w(".tex", toLatex(figs.map((fig, i) => ({ fig, lay: lays[i], number: k === "wh" ? "(1)" : "" })), { title: k }));
}
