import test from "node:test";
import assert from "node:assert/strict";
import { parse, number, walk, words, depth } from "../js/tree.js";
import { layout, STYLE } from "../js/layout.js";
import { loadAll, clashes } from "./fonts.mjs";
loadAll();
const fig = (s, o = {}) => { const f = { tree: parse(s).tree, arrows: [], trans: "", nid: 1, ...o }; number(f); return f; };
const rnd = seed => () => (seed = seed * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff;
const W = ["太郎が", "本を", "読んだ", "New York", "ɕiɴbɯɴ", "t͡ʃɯː", "the", "t_i", "∅", "とても長い名前の語", "\\i{who}", "ɛ̃", "a", "\\b{花子}に"], C = ["NP", "VP", "V'", "X^{0}", "N_{sg}", "TP", "AgrOP", "C", "\\i{v}P", "DP_i^{max}"];
/** 深さと葉の数を決めた木 */
export function build(r, D, leaves) {
  const pick = a => a[Math.floor(r() * a.length)]; let left = leaves;
  const spine = d => { if (d >= D) { left--; return pick(W).replace(/^.* .*$/, '"$&"'); } return null; };
  const go = (d, n) => { /* n 個の葉を持つ、深さ D までの部分木 */
    if (d === D || n === 1 && d > 2 && r() < .5 && !go.need) { left--; const w = pick(W); return / /.test(w) ? `"${w}"` : w; }
    const k = d === D - 1 ? n : Math.min(n, 1 + Math.floor(r() * 3)), parts = Array(k).fill(1); for (let i = 0; i < n - k; i++) parts[Math.floor(r() * k)]++;
    return `[${pick(C)} ${parts.map((m, i) => { const keep = go.need; if (i) go.need = false; const s = go(d + 1, m); go.need = keep; return s; }).join(" ")}]`;
  };
  go.need = true; void spine; return go(1, leaves);
}
test("入力の例：親は子の真ん中の上にあり、左右の順と上下の順が正しい", () => {
  const f = fig("[S [NP 太郎が] [VP [NP 本を] [V 読んだ]]]"), l = layout(f, STYLE), n = Object.fromEntries([...walk(f.tree)].map(q => [q.node.t + (q.parent?.t || ""), l.nodes.get(q.node.id)]));
  assert.ok(Math.abs(n.S.cx - (n.NPS.cx + n.VPS.cx) / 2) < 1e-6); assert.ok(Math.abs(n.VPS.cx - (n.NPVP.cx + n.VVP.cx) / 2) < 1e-6);
  assert.ok(n.太郎がNP.cx < n.本をNP.cx && n.本をNP.cx < n.読んだV.cx); assert.ok(n.S.y < n.NPS.y && n.NPS.y === n.VPS.y && n.VPS.y < n.NPVP.y && n.NPVP.y < n.本をNP.y);
  assert.equal(l.lines.length, 7); assert.equal(l.need.size, 0); assert.deepEqual(clashes(l), []);
});
test("深さ 10 段・葉 30 個の図で、文字と枝が重ならない", () => {
  const r = rnd(1); let n = 0;
  for (let i = 0; i < 60; i++) {
    const f = fig(build(r, 10, 30)); assert.equal(depth(f.tree), 10); assert.equal(words(f.tree).length, 30);
    for (const s of [{}, { leaf: "bottom" }, { gapX: 6, gapY: 12, angle: 85 }, { leaf: "bottom", gapX: 6, gapY: 12, angle: 80, latin: "sans", ja: "gothic", size: 32, line: 3 }]) { const l = layout(f, { ...STYLE, ...s }); assert.deepEqual(clashes(l), [], JSON.stringify(s)); n++; }
  }
  assert.equal(n, 240);
});
test("グロス・三角形・訳文があっても重ならない", () => {
  const r = rnd(5);
  for (let i = 0; i < 60; i++) {
    const f = fig(build(r, 4 + i % 6, 6 + i % 20), { trans: "‘Taro read a book in New York.’" }); for (const w of words(f.tree)) if (r() < .7) w.g = ["book-ACC", "read_{PST}", "NOM", "とても長いグロスの例"][Math.floor(r() * 4)];
    for (const { node } of walk(f.tree)) if (node.k === "n" && r() < .15) node.tri = true;
    for (const leaf of ["stay", "bottom"]) for (const g of [[24, 36], [6, 12]]) assert.deepEqual(clashes(layout(f, { ...STYLE, leaf, gapX: g[0], gapY: g[1] })), [], leaf + g);
  }
});
test("矢印は、文字の下を回る", () => {
  const r = rnd(9); let bad = 0, n = 0;
  for (let i = 0; i < 150; i++) {
    const f = fig(build(r, 3 + i % 7, 4 + i % 14)), ids = [...walk(f.tree)].slice(1).map(q => q.node.id);
    for (let k = 0; k < 1 + i % 3; k++) f.arrows.push({ id: "a" + k, from: ids[Math.floor(r() * ids.length)], to: ids[Math.floor(r() * ids.length)], label: k ? "wh 移動" : "" });
    const l = layout(f, { ...STYLE, leaf: i % 2 ? "bottom" : "stay" }); n += l.arrows.length; const c = clashes(l); if (c.length) { bad++; if (process.env.V) console.log(i, l.arrows.length, c, l.arrows.map(a => [a.x1, a.y1, a.x2, a.y2, a.yb].map(Math.round))); }
  }
  assert.equal(bad, 0, `${bad} / 150 の図（矢印 ${n} 本）で重なり`); console.log(`矢印の重なり：${bad} / 150 の図（矢印 ${n} 本）`);
});
test("枝の角度は、決めた角度より寝ない", () => {
  const r = rnd(3); for (const angle of [35, 50, 70]) { const l = layout(fig(build(r, 6, 14)), { ...STYLE, angle }); for (const { pts: [a, b] } of l.lines) assert.ok(Math.atan2(Math.abs(b[0] - a[0]), b[1] - a[1]) * 180 / Math.PI <= angle + .01); }
});
