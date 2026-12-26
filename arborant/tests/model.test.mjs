import test from "node:test"; import assert from "node:assert/strict";
import * as M from "../js/model.js"; import * as T from "../js/tree.js"; import { SAMPLES, fromSample } from "../js/samples.js"; import { layout } from "../js/layout.js"; import { loadAll, clashes } from "./fonts.mjs";
loadAll();
test("ひな形はすべて正しく読め、重ならず、足りない字もない", () => { for (const [, L] of SAMPLES) for (const s of L) { const f = fromSample(s); assert.ok(!T.parse(f.src).error, s[0]); for (const leaf of ["stay", "bottom"]) { const l = layout(f, { leaf }); assert.deepEqual(clashes(l), [], s[0] + leaf); assert.deepEqual(l.miss, []); assert.equal(l.arrows.length, f.arrows.length); } } });
test("作業用ファイルに書き出して読み直しても、同じ作品になる", () => { const d = M.newDoc(fromSample(SAMPLES[2][1][0])); d.figs.push(fromSample(SAMPLES[3][1][0])); d.figs[0].src += "]"; d.style.bg = null; assert.deepEqual(M.fromFile(M.toFile(d)), JSON.parse(JSON.stringify(d))); });
test("壊れたファイルや、悪い値を通さない", () => {
  assert.throws(() => M.fromFile("{")); assert.throws(() => M.fromFile("{}")); assert.throws(() => M.fromFile('{"app":"arborant","doc":{"figs":[]}}'));
  const d = M.newDoc(); d.style.ink = '"><script>'; d.style.size = 1e9; d.figs[0].tree.t = "a[b"; d.figs[0].arrows = [{ id: '"', from: "n1", to: "x" }, { id: '"', from: "n1", to: "n2" }]; const r = M.fromFile(M.toFile(d)); assert.equal(r.style.ink, "#16181d"); assert.equal(r.style.size, 48); assert.equal(r.figs[0].arrows.length, 1); assert.match(r.figs[0].arrows[0].id, /^a\w+$/);
});
test("誤りのある間は、直前の正しい木を残す", () => { const f = M.newFig(), t = f.tree; assert.equal(M.setText(f, f.src.slice(0, -1)).code, "missing"); assert.equal(f.tree, t); assert.equal(M.setText(f, M.EXAMPLE), null); assert.equal(f.tree.id, t.id); });
