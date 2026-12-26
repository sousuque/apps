import test from "node:test";
import assert from "node:assert/strict";
import * as T from "../js/tree.js";
import * as L from "../js/label.js";
const ok = s => { const r = T.parse(s); assert.ok(!r.error, r.error?.msg + " ← " + s); return r.tree; };
const same = (a, b) => assert.deepEqual(T.shapeOf(a), T.shapeOf(b));
const EX = "[S [NP 太郎が] [VP [NP 本を] [V 読んだ]]]";

test("入力の例を読む", () => {
  assert.deepEqual(T.shapeOf(ok(EX)), ["n", "S", false, [["n", "NP", false, [["w", "太郎が", false, []]]], ["n", "VP", false, [["n", "NP", false, [["w", "本を", false, []]]], ["n", "V", false, [["w", "読んだ", false, []]]]]]]]);
  assert.equal(T.toLine(ok(EX)), EX);
});
test("書き方の決まり", () => {
  const t = ok('[NP^ 赤い本を]'); assert.equal(t.tri, true); assert.equal(t.t, "NP");
  assert.deepEqual(ok('[NP "New York"]').c.map(c => c.t), ["New York"]);
  assert.equal(L.plain(ok("[X \\[a\\]\\^\\_b]").c[0].t), "[a]^_b");
  assert.deepEqual(L.parseLabel("N_1"), [{ x: "N" }, { sc: -1, c: [{ x: "1" }] }]);
  assert.deepEqual(L.parseLabel("N_{sg}"), [{ x: "N" }, { sc: -1, c: [{ x: "sg" }] }]);
  assert.deepEqual(L.parseLabel("X^{0}"), [{ x: "X" }, { sc: 1, c: [{ x: "0" }] }]);
  assert.equal(ok("[X^{0} a]").tri, false); assert.equal(ok("[X^{0}^ a]").tri, true); assert.equal(ok("[X\\^ a]").tri, false);
  assert.equal(L.plain("X'", true), "X′"); assert.equal(L.plain("太郎's", false), "太郎's"); assert.equal(L.plain("V''_i", true), "V″i"); assert.equal(L.plain("\\0"), "∅");
  assert.deepEqual(ok("[NP　赤い　本]").c.length, 2);
});
test("誤りの位置", () => {
  const e = s => { const r = T.parse(s); assert.ok(r.error, s); return r.error; };
  let r = e("[S [NP 太郎が] [VP [NP 本を] [V 読んだ]]"); assert.equal(r.code, "missing"); assert.equal(r.need, 1); assert.deepEqual([r.line, r.col], [1, 1]); assert.match(r.msg, /1 行目の 1 文字目の \[S/);
  r = e("[S\n  [NP 太郎が]\n  [VP 読んだ"); assert.equal(r.need, 2); assert.deepEqual([r.line, r.col], [3, 3]); assert.deepEqual(r.marks, [0, 16]);
  r = e("[S [NP 太郎が]]]"); assert.equal(r.code, "extra"); assert.equal(r.col, 13);
  assert.equal(e("[S [NP 太郎が]] 本").code, "outside"); assert.equal(e("[S a] [S b]").code, "two"); assert.equal(e("").code, "empty");
  assert.equal(e('[S "New York]').code, "quote"); assert.equal(e("[N_{sg a]").code, "brace"); assert.match(e("［S a］").msg, /全角/);
  assert.equal(e("[S 𠮷 a]]").col, 8);
});
const rnd = seed => () => (seed = seed * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff;
export function randTree(r, d = 0) {
  const P = ["NP", "V'", "X^{0}", "N_{sg}", "", "New York", "\\[a\\]", "a\\_b", "ɕiɴbɯɴ", "太郎が", "\\i{e}_i", "∅", "\\\"q\\\"", "t_{i j}", "a\\^", "\\\\", "5}", "{a", "\\b{x y}"];
  const t = P[Math.floor(r() * P.length)];
  if (d > 1 && r() < .4 || d > 6) return { k: "w", t, tri: false, c: [] };
  return { k: "n", t, tri: r() < .1, c: Array.from({ length: Math.floor(r() * 4) }, () => randTree(r, d + 1)) };
}
test("どんな木も、文字列にして読み直すと同じになる", () => {
  const r = rnd(7);
  for (let i = 0; i < 3000; i++) { const t = randTree(r); if (t.k === "w") continue; for (const p of [false, true]) { const s = T.toText(t, p); same(ok(s), t); assert.equal(T.toText(ok(s), p), s); } }
});
test("名前の欄の文字を整えたものは、そのまま読める", () => {
  for (const s of ["N_", "a[b]", 'a"b"', "\\", "_{x", "\\i{a", "a^b^", "_", "^", "a \\", "x_^", "\\b{a}c}"]) { const { t, tri } = T.cleanLabel(s), n = { k: "n", t, tri, c: [{ k: "w", t: T.cleanLabel(s, false).t, tri: false, c: [] }] }; same(ok(T.toLine(n)), n); }
  assert.deepEqual(T.cleanLabel("NP^"), { t: "NP", tri: true });
});
test("図での編集を何度くり返しても、文字列から同じ木に戻る", () => {
  const r = rnd(42), pick = a => a[Math.floor(r() * a.length)];
  for (let k = 0; k < 60; k++) {
    const fig = { tree: ok(EX), nid: 1 }; T.number(fig);
    for (let i = 0; i < 40; i++) {
      const all = [...T.walk(fig.tree)].map(q => q.node.id), id = pick(all), to = pick(all), n = T.find(fig.tree, id).node;
      switch (Math.floor(r() * 10)) {
        case 0: T.addChild(fig.tree, id, "A"); break; case 1: T.addSibling(fig.tree, id, r() < .5 ? 1 : -1, "B"); break;
        case 2: fig.tree = T.addParent(fig.tree, id, "C").root; break; case 3: if (all.length > 6) T.remove(fig.tree, id); break;
        case 4: { const q = T.lift(fig.tree, id); if (q && q.root.k === "n") fig.tree = q.root; break; } case 5: case 6: T.move(fig.tree, id, to, Math.floor(r() * 3)); break;
        case 7: T.swap(fig.tree, id, 1); break; case 8: Object.assign(n, { t: pick(["D'", "a b", "x_1", "ŋ"]) }); if (n.k === "n") n.tri = !n.tri; break; case 9: T.moveWithTrace(fig.tree, id, to);
      }
      T.number(fig); const back = ok(T.toLine(fig.tree)); same(back, fig.tree);
      const ids = [...T.walk(fig.tree)].map(q => q.node.id); assert.equal(new Set(ids).size, ids.length);
      T.carry(fig.tree, back); assert.deepEqual([...T.walk(back)].map(q => q.node.id), ids);
    }
  }
});
test("文字列を書き直しても、節の番号を引き継ぐ", () => {
  const fig = { tree: ok(EX) }; T.number(fig); const id = (t, w) => [...T.walk(t)].find(q => q.node.t === w).node.id, a = fig.tree;
  for (const s of ["[S [NP 花子が] [VP [NP 本を] [V 読んだ]]]", "[CP [S [NP 太郎が] [VP [NP 本を] [V 読んだ]]]]", "[S [NP 太郎が] [AdvP 昨日] [VP [NP 本を] [V 読んだ]]]", "[S [NP 本を] [NP 太郎が] [VP [V 読んだ]]]"]) { const b = T.carry(a, ok(s)); for (const w of ["読んだ", "本を", "S"]) assert.equal(id(b, w), id(a, w), s + w); }
});
test("痕跡を残して動かす", () => {
  const fig = { tree: ok("[CP [DP] [C' C [TP 太郎が [VP [DP 何を] 読んだ]]]]") }; T.number(fig); const all = [...T.walk(fig.tree)].map(q => q.node), to = all.find(n => n.t === "DP" && !n.c.length), from = all.find(n => n.t === "DP" && n.c.length);
  const q = T.moveWithTrace(fig.tree, from.id, to.id); T.number(fig); assert.equal(T.toLine(fig.tree), "[CP [DP_i 何を] [C' C [TP 太郎が [VP [DP t_i] 読んだ]]]]"); assert.equal(q.moved, from); assert.equal(q.trace.t, "t_i");
});
test("飾りの付け外し", () => {
  assert.equal(L.toggleBar("X"), "X'"); assert.equal(L.toggleBar("X'_i"), "X_i"); assert.equal(L.toggleBar("X_{sg}"), "X'_{sg}");
  assert.equal(L.toggleStyle("a", "i"), "\\i{a}"); assert.equal(L.toggleStyle("\\i{a}", "i"), "a"); assert.equal(L.toggleStyle(L.toggleStyle("a", "i"), "b"), "\\b{\\i{a}}"); assert.equal(L.toggleStyle("\\b{\\i{a}}", "i"), "\\b{a}"); assert.ok(L.hasStyle("\\b{\\i{a}}", "i"));
});
