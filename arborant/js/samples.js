// ひな形。arrow は [出どころの語, 行き先の節] の文字で指す
import { walk } from "./tree.js";
import { newFig } from "./model.js";
export const SAMPLES = [
  ["句構造", [
    ["文の基本形（日本語）", "[S [NP 太郎が] [VP [NP 本を] [V 読んだ]]]"],
    ["文の基本形（英語）", "[S [NP [Det the] [N student]] [VP [V read] [NP [Det a] [N book]]]]"],
    ["修飾語のある名詞句", "[NP [AP 赤い] [NP [PP^ 机の上の] [N 本]]]"],
  ]],
  ["X バー理論", [
    ["X バーの型", "[XP [YP 指定部] [X' [X' [X 主要部] [ZP 補部]] [WP 付加部]]]"],
    ["X バーの型（日本語の語順）", "[XP [YP 指定部] [X' [WP 付加部] [X' [ZP 補部] [X 主要部]]]]"],
    ["IP と CP", "[CP [Spec] [C' [C that] [IP [NP John] [I' [I will] [VP [V' [V read] [NP^ the book]]]]]]]"],
  ]],
  ["最小主義", [
    ["vP と TP", "[TP [DP_i John] [T' [T \\0] [\\i{v}P [DP t_i] [\\i{v}' \\i{v} [VP [V read] [DP^ the book]]]]]]", ["t_i", "DP_i"]],
    ["wh 移動", "[CP [DP_i what] [C' [C did] [TP [DP you] [T' T [\\i{v}P [\\i{v}' \\i{v} [VP [V buy] [DP t_i]]]]]]]]", ["t_i", "DP_i"]],
    ["併合の基本形", "[TP [DP Subj] [T' [\\i{v}P [DP t_{Subj}] [\\i{v}' [VP [DP Obj] V] \\i{v}]] T]]"],
  ]],
  ["語釈の付いた例", [
    ["グロスと訳文", "[TP [DP 太郎が] [T' [VP [DP 本を] [V 読ん]] [T だ]]]", null, { 太郎が: "Taro-NOM", 本を: "book-ACC", 読ん: "read", だ: "PST" }, "‘Taro read a book.’"],
  ]],
];
export const fromSample = ([title, src, arrow, gloss, trans]) => newFig(src, { title, trans, after(f) {
  const all = [...walk(f.tree)].map(q => q.node); if (gloss) for (const n of all) if (gloss[n.t]) n.g = gloss[n.t];
  if (arrow) f.arrows.push({ id: "a1", from: all.find(n => n.t === arrow[0]).id, to: all.find(n => n.t === arrow[1]).id, label: "", dash: false, both: false, depth: 0 });
} });
