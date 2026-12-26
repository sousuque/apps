// 画面と操作
import { $, $$, h, icon, clamp, uid, fmtDate, safeName, download, pickFiles, isMac } from "./util.js";
import * as U from "./ui.js";
import { ls, works } from "./store.js";
import * as T from "./tree.js";
import * as L from "./label.js";
import * as M from "./model.js";
import { layout, STYLE } from "./layout.js";
import { loadFace, face, LATIN, JA } from "./font.js";
import { figSvg, toSvg, toPdf, esc } from "./render.js";
import { toLatex } from "./latex.js";
import { SAMPLES, fromSample } from "./samples.js";

const { toast, dialog } = U, Keep = window.AppKeep?.ok ? window.AppKeep : null;
/* sel: 選んだ節、arrow: 選んだ矢印、mode: "" / "arrow" / "trace"、from: 矢印の出どころ、all: 並べて見る、fit: 図の大きさに合わせている */
const S = { doc: null, fi: 0, sel: null, arrow: null, mode: "", from: null, all: false, err: null, hist: [], pos: 0, view: { x: 0, y: 0, k: 1 }, fit: true, lay: null, dirty: false };
const E = $("#editor"), src = $("#src"), stage = $("#stage"), ren = $("#ren");
const fig = () => S.doc.figs[S.fi], selNode = () => S.sel && T.find(fig().tree, S.sel);

/* ---------- 履歴と保存 ---------- */
let lastKey = "", lastAt = 0, timer = 0, saving = Promise.resolve(true);
const snap = () => ({ doc: S.doc, fi: S.fi, sel: S.sel });
/** 変更はすべてここを通す。key が同じ変更が続いたら、1 つにまとめる */
function commit(fn, key = "") {
  if (window.AppKeep?.away) return false;
  const d = structuredClone(S.doc); if (fn(d.figs[S.fi], d) === false) return false;
  d.updated = Date.now(); S.doc = d; S.fi = clamp(S.fi, 0, d.figs.length - 1);
  if (key && key === lastKey && Date.now() - lastAt < 1200 && S.pos === S.hist.length - 1 && S.pos > 0) S.hist[S.pos] = snap(); else { S.hist.length = S.pos + 1; S.hist.push(snap()); if (S.hist.length > 200) S.hist.shift(); S.pos = S.hist.length - 1; }
  lastKey = key; lastAt = Date.now(); touch(); refresh(); return true;
}
function travel(d) { const p = S.pos + d; if (p < 0 || p >= S.hist.length || window.AppKeep?.away) return; S.pos = p; lastKey = ""; closeRen(false); const q = S.hist[p]; Object.assign(S, { doc: q.doc, fi: q.fi, sel: q.sel, arrow: null }); touch(); refresh(true); }
const state = (t, err) => { const e = $("#sstate"); e.textContent = t; e.classList.toggle("err", !!err); };
function touch() { S.dirty = true; state("保存中…"); clearTimeout(timer); timer = setTimeout(save, 500); }
function save() {
  clearTimeout(timer); if (!S.doc || !S.dirty || window.AppKeep?.away) return saving; const doc = S.doc;
  return saving = saving.then(async () => {
    try { const old = await works.get(doc.id); await works.put({ id: doc.id, title: doc.title, at: doc.updated, thumb: await thumbOf(doc).catch(() => null) || old?.thumb || null, doc }); if (S.doc === doc) { S.dirty = false; state("保存済み"); } Keep?.saved(); return true; }
    catch (e) { console.warn(e); if (S.doc?.id === doc.id) state("保存できません", true); return false; }
  });
}
async function thumbOf(doc) { const l = layout(doc.figs[0], doc.style); if ([...l.need].some(k => !face(k))) return null; const { svg, w, h: hh } = toSvg([l], { bg: doc.style.bg || "#ffffff" }); const c = await raster(svg, w, hh, Math.min(1, 240 / w, 160 / hh)); return c.toDataURL("image/webp", .8); }
async function raster(svg, w, hh, k) {
  const u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k)); const x = c.getContext("2d"); if (!x) throw new Error("絵が大きすぎます"); x.drawImage(i, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); }
}
/** 図を配置する。足りない書体があれば、読んでから描き直す */
let waiting = 0;
function lay(f, i) { const l = layout(f, S.doc.style, { number: M.numberOf(S.doc, i) }), need = [...l.need].filter(k => !face(k)); l.waits = need; return l; }
function fetchFaces(keys) { if (!keys.length) return; waiting++; $("#busy").hidden = !!face(keys[0]); Promise.all(keys.map(loadFace)).then(() => { waiting--; if (!waiting) $("#busy").hidden = true; if (keys.some(k => face(k)) && S.doc) { draw(); } else if (S.doc && !navigator.onLine) toast("書体を読み込めません。通信を確かめてください", true); }); }
/** 書き出し用：必要な書体がそろうまで待って配置する */
async function ready(list) { for (let n = 0; n < 4; n++) { const ls = list.map(i => lay(S.doc.figs[i], i)), need = [...new Set(ls.flatMap(l => l.waits))]; if (!need.length) return ls; await Promise.all(need.map(loadFace)); if (need.every(k => !face(k))) throw new Error("書体を読み込めませんでした。通信を確かめてください"); } return list.map(i => lay(S.doc.figs[i], i)); }

/* ---------- 描く ---------- */
function refresh(force) {
  const f = fig(); if (src.value !== f.src) { const at = src.selectionStart; src.value = f.src; if (document.activeElement === src) src.setSelectionRange(Math.min(at, f.src.length), Math.min(at, f.src.length)); }
  S.err = T.parse(f.src).error || null; if (S.sel && !T.find(f.tree, S.sel)) S.sel = null; if (S.arrow && !f.arrows.some(a => a.id === S.arrow)) S.arrow = null;
  if ($("#dname").value !== S.doc.title && document.activeElement !== $("#dname")) $("#dname").value = S.doc.title; document.title = S.doc.title + " — Arborant";
  draw(); marks(); error(); figsBar(); props(force); tools();
}
function marks() {
  const f = fig(), R = []; const n = !S.err && selNode()?.node; if (n) R.push([n.s, n.e, ""]);
  if (S.err) for (const at of S.err.marks) R.push([at, at + Math.max(1, S.err.marks.length === 1 ? S.err.len : 1), "bad"]);
  let s = "", p = 0; for (const [a, b, c] of R.sort((x, y) => x[0] - y[0])) { if (a < p) continue; s += esc(f.src.slice(p, a)) + `<mark${c ? ' class="bad"' : ""}>${esc(f.src.slice(a, b)) || " "}</mark>`; p = b; }
  $("#hl").innerHTML = s + esc(f.src.slice(p)) + "\n"; $("#hl").scrollTop = src.scrollTop;
}
function error() {
  const e = S.err, box = $("#err"); box.hidden = !e; src.setAttribute("aria-invalid", String(!!e)); if (!e) { box.replaceChildren(); return; }
  const jump = at => { src.focus(); src.setSelectionRange(at, at + 1); };
  box.replaceChildren(h("p", {}, e.msg), h("div", { class: "row" }, e.code !== "empty" && h("button", { type: "button", class: "link", onclick: () => jump(e.marks.at(-1)) }, "その場所へ"), e.code === "missing" && h("button", { type: "button", class: "link", onclick: () => commit(q => { M.setText(q, q.src.trimEnd() + "]".repeat(e.need)); }) }, `終わりに ] を ${e.need} つ補う`), h("button", { type: "button", class: "link", onclick: () => commit(q => { M.setTree(q); }) }, "直前の正しい図に戻す")));
}
const shownFigs = () => S.all ? S.doc.figs.map((_, i) => i) : [S.fi];
function draw() {
  if (!S.doc) return; const list = shownFigs(), L0 = list.map(i => lay(S.doc.figs[i], i)), waits = [...new Set(L0.flatMap(l => l.waits))]; fetchFaces(waits.filter(k => !k.startsWith("!")));
  let y = 0, W = 0; S.parts = L0.map((l, n) => { const p = { l, i: list[n], x: -l.box.x, y: y - l.box.y, top: y }; y += l.box.h + (S.all ? 24 : 0); W = Math.max(W, l.box.w); return p; }); const H = Math.max(1, y - (S.all ? 24 : 0)); S.size = [W, H]; S.lay = L0[list.indexOf(S.fi)];
  if (S.fit) fitView();
  const bg = S.doc.style.bg; let s = `<defs><pattern id="chk" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#fff"/><path d="M0 0h8v8H0zM8 8h8v8H8z" fill="#e3e5e8"/></pattern></defs><g id="cam">`;
  for (const p of S.parts) { const f = S.doc.figs[p.i]; s += `<g data-fig="${p.i}"><rect class="paper" x="0" y="${p.top}" width="${S.all ? W : p.l.box.w}" height="${p.l.box.h}" fill="${bg || "url(#chk)"}"/>${figSvg(p.l, p.x, p.y, { ids: true })}${[...p.l.nodes].map(([id, n]) => `<rect class="box" data-id="${id}" x="${p.x + n.x - 6}" y="${p.y + n.y - 2}" width="${n.w + 12}" height="${n.h + 4}"/>`).join("")}</g>`; void f; }
  stage.innerHTML = s + `<g id="mark"></g></g>`; camera(); picked();
  const miss = [...new Set(L0.flatMap(l => l.miss))]; $("#missing").textContent = miss.length ? `書体にない字：${miss.slice(0, 8).join(" ")}` : "";
}
const here = () => S.parts.find(p => p.i === S.fi);
function picked(drop = "") {
  const g = $("#mark"); if (!g) return; const p = here(), k = 1.5 / S.view.k, one = (id, c) => { const n = p.l.nodes.get(id); return n ? `<rect class="${c}" x="${p.x + n.x - 6}" y="${p.y + n.y - 2}" width="${n.w + 12}" height="${n.h + 4}" stroke-width="${k}"/>` : ""; };
  g.innerHTML = (S.sel ? one(S.sel, "n-sel") : "") + (S.from ? one(S.from, "n-from") : "") + drop;
  $$("#stage g[data-arrow]").forEach(a => a.classList.toggle("on", a.dataset.arrow === S.arrow && +a.closest("[data-fig]").dataset.fig === S.fi));
  const n = selNode()?.node; $("#where").textContent = n ? `${L.nameOf(n)}（${n.k === "w" ? "語" : `子 ${n.c.length}`}）` : "";
  stage.setAttribute("aria-label", "樹形図" + (n ? "。選択中：" + L.nameOf(n) : ""));
}
function camera() { const v = S.view; $("#cam")?.setAttribute("transform", `translate(${v.x} ${v.y}) scale(${v.k})`); $("#zoom").textContent = Math.round(v.k * 100) + "%"; }
function fitView() { const r = stage.getBoundingClientRect(), [w, hh] = S.size, k = clamp(Math.min((r.width - 32) / w, (r.height - 32) / hh), .05, 1.4); S.view = { k, x: (r.width - w * k) / 2, y: (r.height - hh * k) / 2 }; }
function zoomTo(k, cx, cy) { const r = stage.getBoundingClientRect(), v = S.view; cx ??= r.width / 2; cy ??= r.height / 2; k = clamp(k, .05, 8); S.view = { k, x: cx - (cx - v.x) * k / v.k, y: cy - (cy - v.y) * k / v.k }; S.fit = false; camera(); picked(); }
const fitNow = () => { S.fit = true; fitView(); camera(); picked(); };
new ResizeObserver(() => { if (S.doc && S.size) { if (S.fit) fitView(); camera(); picked(); } }).observe($("#work"));

/* ---------- 選ぶ ---------- */
function select(id, { arrow = null, caret = false } = {}) {
  S.sel = id; S.arrow = arrow; lastKey = ""; marks(); picked(); props(); tools();
  if (id && !caret && !S.err) { const m = $("#hl mark"); if (m) { const t = m.offsetTop, b = t + m.offsetHeight; if (t < src.scrollTop || b > src.scrollTop + src.clientHeight) src.scrollTop = Math.max(0, t - 40); $("#hl").scrollTop = src.scrollTop; } }
}
function setMode(m, from = null) { S.mode = m; S.from = from; stage.classList.toggle("pick", !!m); picked(); tools(); }
/* 矢印と「痕跡を残して移動」は、2 つの節を順に選ぶ */
function pick(id) {
  if (!S.from) { S.from = id; picked(); tools(); return; }
  const a = S.from, m = S.mode; if (a === id) return;
  if (m === "arrow") { const aid = "a" + uid(); setMode(""); commit(f => { f.arrows.push({ id: aid, from: a, to: id, label: "", dash: false, both: false, depth: 0 }); }); select(null, { arrow: aid }); return; }
  let moved = null; const aid = "a" + uid();
  const okd = commit(f => { const r = T.moveWithTrace(f.tree, a, id); if (!r) return false; T.number(f); moved = r.moved.id; const t = r.trace.id; for (const q of f.arrows) if (q.to === moved) q.to = t; M.setTree(f); f.arrows.push({ id: aid, from: t, to: moved, label: "", dash: false, both: false, depth: 0 }); });
  if (!okd) { toast("その節へは動かせません。動かす節の中ではない節を選んでください", true); return; } setMode(""); select(moved);
}
const arrowStart = m => { if (blocked()) return; if (S.all) setAll(false); setMode(S.mode === m ? "" : m, S.mode === m ? null : S.sel); if (S.mode) stage.focus({ preventScroll: true }); };

/* ---------- 図での編集 ---------- */
const blocked = () => { if (S.err) { toast("文字列に誤りがあります。直してから図を編集してください", true); return true; } return false; };
/** fn(木, 選んだ番号, 図) が、次に選ぶ節を返す */
function edit(fn, { rename = false } = {}) {
  if (!S.sel || blocked()) return; let next = null;
  if (!commit(f => { const r = fn(f.tree, S.sel, f); if (!r) return false; M.setTree(f); next = r.id; S.sel = next; })) return; S.hist[S.pos].sel = next; select(next); if (rename) startRen(true);
}
const ops = {
  child: () => edit((t, id) => T.addChild(t, id), { rename: true }), left: () => edit((t, id) => T.addSibling(t, id, -1), { rename: true }), right: () => edit((t, id) => T.addSibling(t, id, 1), { rename: true }),
  parent: () => edit((t, id, f) => { const r = T.addParent(t, id); f.tree = r.root; return r.node; }, { rename: true }),
  del: () => { if (S.arrow) { const a = S.arrow; commit(f => { f.arrows = f.arrows.filter(q => q.id !== a); }); return; } if (S.sel === fig().tree.id) { toast("頂点は消せません"); return; } edit((t, id) => T.remove(t, id)); },
  lift: () => { const n = selNode(); if (n && !n.parent && (n.node.c.length !== 1 || n.node.c[0].k === "w")) { toast("頂点を外せるのは、子の節が 1 つだけのときです"); return; } edit((t, id, f) => { const r = T.lift(t, id); if (!r) return null; f.tree = r.root; return r.node; }); },
  tri: () => edit((t, id) => { const n = T.find(t, id).node; if (n.k === "w") return null; n.tri = !n.tri; return n; }), prev: () => edit((t, id) => T.swap(t, id, -1)), next: () => edit((t, id) => T.swap(t, id, 1)),
  bar: () => label(L.toggleBar), italic: () => label(t => L.toggleStyle(t, "i")), bold: () => label(t => L.toggleStyle(t, "b")),
};
const label = fn => edit((t, id) => { const n = T.find(t, id).node; n.t = T.cleanLabel(fn(n.t), false).t; return n; });
/* 図の上で名前を書き換える */
let renId = null;
function startRen(all = true) {
  const n = selNode()?.node; if (!n || blocked()) return; if (S.all) setAll(false); const p = here(), b = p.l.nodes.get(n.id); if (!b) { $("#props input")?.focus(); return; }
  renId = n.id; ren.value = n.t + (n.tri ? "^" : ""); ren.hidden = false; const v = S.view, w = Math.max(110, b.w * v.k + 40), W = $("#work").clientWidth, H = $("#work").clientHeight; Object.assign(ren.style, { width: w + "px", left: clamp(v.x + (p.x + b.cx) * v.k - w / 2, 4, Math.max(4, W - w - 4)) + "px", top: clamp(v.y + (p.y + b.y + b.h / 2) * v.k - 17, 4, Math.max(4, H - 40)) + "px" }); ren.focus({ preventScroll: true }); if (all) ren.select();
}
function closeRen(ok) {
  if (!renId) return; const id = renId, v = ren.value; renId = null; const had = document.activeElement === ren; ren.hidden = true; if (had) stage.focus({ preventScroll: true });
  if (ok) rename(id, v);
}
function rename(id, v, key) {
  if (S.err) return; const n = T.find(fig().tree, id)?.node; if (!n) return; const c = T.cleanLabel(v, n.k === "n"); if (c.t === n.t && c.tri === n.tri) return;
  commit(f => { const q = T.find(f.tree, id).node; q.t = c.t; if (q.k === "n") q.tri = c.tri; M.setTree(f); }, key);
}
ren.addEventListener("keydown", e => { if (e.isComposing) return; if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); closeRen(true); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeRen(false); } });
ren.addEventListener("blur", () => closeRen(true));

/* ---------- 図の上の指とマウス ---------- */
const pts = new Map(); let act = null;
const at = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const world = ([x, y]) => [(x - S.view.x) / S.view.k, (y - S.view.y) / S.view.k];
/** 置く先：節の左右の端なら隣、中ほどなら子 */
function dropAt(p, id) {
  const q = here(), [x, y] = world(p); let best = null, bd = 1e9;
  for (const [n, b] of q.l.nodes) { if (!T.canMove(fig().tree, id, n)) continue; const dx = Math.max(b.x + q.x - 10 - x, 0, x - (b.x + b.w + q.x + 10)), dy = Math.max(b.y + q.y - 14 - y, 0, y - (b.y + b.h + q.y + 14)), d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = [n, b]; } }
  if (!best || bd > 26) return null; const [n, b] = best, r = T.find(fig().tree, n), t = (x - q.x - b.x) / b.w, X = q.x + b.x, Y = q.y + b.y;
  if (r.parent && (t < .22 || t > .78)) { const s = t > .5 ? 1 : 0, lx = X + (s ? b.w + 9 : -9); return { to: r.parent.id, at: r.index + s, mark: `<path class="n-drop" d="M${lx} ${Y - 4}V${Y + b.h + 4}"/>` }; }
  const kids = r.node.c.filter(c => q.l.nodes.has(c.id)), k = kids.findIndex(c => x < q.x + q.l.nodes.get(c.id).cx); return { to: n, at: k < 0 ? r.node.c.length : r.node.c.indexOf(kids[k]), mark: `<rect class="n-drop" x="${X - 6}" y="${Y - 2}" width="${b.w + 12}" height="${b.h + 4}"/>` };
}
stage.addEventListener("pointerdown", e => {
  if (e.button > 1) return; closeRen(true); stage.focus({ preventScroll: true }); const p = at(e); pts.set(e.pointerId, p); try { stage.setPointerCapture(e.pointerId); } catch { /* 合成した操作 */ }
  if (pts.size === 2) { const [a, b] = [...pts.values()]; act = { t: "pinch", d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v: S.view }; picked(); $("#stage .ghost")?.remove(); return; }
  const g = e.target.closest?.("[data-fig]"), id = e.target.dataset?.id, ar = e.target.closest?.("[data-arrow]")?.dataset.arrow;
  if (g && +g.dataset.fig !== S.fi) { S.fi = +g.dataset.fig; S.sel = S.arrow = null; refresh(true); }
  act = { t: "down", p, v: S.view, id: e.button === 0 ? id : null, ar }; if (id && !S.mode && e.button === 0) select(id);
});
stage.addEventListener("pointermove", e => {
  if (!pts.has(e.pointerId) || !act) return; const p = at(e); pts.set(e.pointerId, p);
  if (act.t === "pinch") { if (pts.size < 2) return; const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k = clamp(act.v.k * d / act.d, .05, 8); S.view = { k, x: c[0] - (act.c[0] - act.v.x) * k / act.v.k, y: c[1] - (act.c[1] - act.v.y) * k / act.v.k }; S.fit = false; camera(); return; }
  if (act.t === "down" && Math.hypot(p[0] - act.p[0], p[1] - act.p[1]) > 5) { act.t = act.id && !S.mode && !S.all && !S.err && T.find(fig().tree, act.id)?.parent ? "move" : "pan"; stage.classList.add(act.t === "move" ? "drag" : "pan"); }
  if (act.t === "pan") { S.view = { ...act.v, x: act.v.x + p[0] - act.p[0], y: act.v.y + p[1] - act.p[1] }; S.fit = false; camera(); }
  else if (act.t === "move") { act.drop = dropAt(p, act.id); const q = here(), a = world(act.p), b = world(p), n = q.l.nodes.get(act.id); picked((act.drop?.mark || "") + `<rect class="n-sel ghost" x="${q.x + n.x - 6 + b[0] - a[0]}" y="${q.y + n.y - 2 + b[1] - a[1]}" width="${n.w + 12}" height="${n.h + 4}"/>`); }
});
const up = e => {
  if (!pts.delete(e.pointerId)) return; const a = act; if (pts.size) { act = null; return; } act = null; stage.classList.remove("pan", "drag"); if (!a) return;
  if (e.type === "pointercancel") { picked(); return; }
  if (a.t === "move") { if (a.drop) edit((t, id) => T.move(t, id, a.drop.to, a.drop.at)); picked(); }
  else if (a.t === "down") { if (S.mode) { if (a.id) pick(a.id); else setMode(""); } else if (a.ar) select(null, { arrow: a.ar }); else if (!a.id) select(null); }
};
stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
/* ポインターを捕まえているので、e.target ではなく、その場所にあるものを見る */
stage.addEventListener("dblclick", e => { const id = document.elementFromPoint(e.clientX, e.clientY)?.dataset?.id; if (id && !S.mode) { if (id !== S.sel) select(id); startRen(); } });
stage.addEventListener("contextmenu", e => { const id = e.target.dataset?.id; if (!id) return; e.preventDefault(); if (S.mode) return; select(id); U.openMenu(nodeMenu(), e.clientX, e.clientY); });
$("#work").addEventListener("wheel", e => { e.preventDefault(); const p = at(e); if (e.ctrlKey || e.metaKey) zoomTo(S.view.k * Math.exp(-e.deltaY * .0025), ...p); else { closeRen(true); S.view = { ...S.view, x: S.view.x - (e.shiftKey ? e.deltaY : e.deltaX), y: S.view.y - (e.shiftKey ? 0 : e.deltaY) }; S.fit = false; camera(); } }, { passive: false });

/* ---------- 文字列の欄 ---------- */
src.addEventListener("input", () => { const v = src.value; commit(f => { M.setText(f, v); }, "text" + S.fi); caret(); });
src.addEventListener("scroll", () => { $("#hl").scrollTop = src.scrollTop; });
function caret() { if (!S.doc || S.err || document.activeElement !== src) return; const n = T.nodeAt(fig().tree, src.selectionStart); if ((n?.id || null) !== S.sel) select(n?.id || null, { caret: true }); }
document.addEventListener("selectionchange", () => { if (document.activeElement === src) caret(); });
/** 飾り：文字列の欄にいればそこへ、図にいれば選んだ節へ */
function deco(kind) {
  const inText = lastArea === "text", W = { sub: ["_{", "}"], sup: ["^{", "}"], italic: ["\\i{", "}"], bold: ["\\b{", "}"], bar: ["'", ""], zero: ["∅", ""] }[kind];
  if (inText) { const a = src.selectionStart, b = src.selectionEnd, v = src.value, s = v.slice(a, b), r = kind === "bar" || kind === "zero" ? (kind === "bar" ? s : "") + W[0] : W[0] + s + W[1]; src.focus(); src.setRangeText(r, a, b, "end"); if (!s && W[1]) src.setSelectionRange(a + W[0].length, a + W[0].length); src.dispatchEvent(new Event("input")); return; }
  if (!S.sel) { toast("先に節を選んでください"); return; } if (blocked()) return;
  if (kind === "sub" || kind === "sup") { startRen(false); if (renId) { const v = ren.value.replace(/\^$/, ""), t = v !== ren.value ? "^" : ""; ren.value = v + W[0] + W[1] + t; const p = v.length + 2; ren.setSelectionRange(p, p); } return; }
  if (kind === "zero") { edit((t, id) => { const n = T.find(t, id).node; if (n.k === "w") { n.t = "∅"; return n; } n.c.push({ k: "w", t: "∅", tri: false, c: [] }); return n; }); return; } ops[kind]();
}
let lastArea = "text"; document.addEventListener("focusin", e => { if (e.target === src) lastArea = "text"; else if (e.target === stage || $("#rp").contains(e.target)) lastArea = "fig"; });
for (const [k, t, tip] of [["sub", "X₁", "下付き"], ["sup", "X¹", "上付き"], ["italic", "斜体", "斜体（Ctrl+I）"], ["bold", "太字", "太字（Ctrl+B）"], ["bar", "X′", "バー"], ["zero", "∅", "空の要素"]]) { const b = h("button", { type: "button", class: "chip", title: tip, "aria-label": tip.replace(/（.*/, "") }, t); b.addEventListener("pointerdown", e => e.preventDefault()); b.addEventListener("click", () => deco(k)); $("#deco").append(b); }
$("#fmt").onclick = () => { if (blocked()) return; const many = fig().src.trim().includes("\n"); commit(f => { M.setTree(f, !many); }); };

/* ---------- 道具の帯 ---------- */
const TOOLS = [["child", "child", "子を足す（Insert）"], ["left", "left", "左に足す"], ["right", "right", "右に足す（Shift+Enter）"], ["parent", "parent", "上に親をはさむ"], ["pen", () => startRen(), "名前を変える（Enter）"], ["tri", "tri", "三角形で省略（T）"], ["trash", "del", "消す（Delete）"], 0, ["arrow", () => arrowStart("arrow"), "矢印でつなぐ（A）"], ["trace", () => arrowStart("trace"), "痕跡を残して移動（M）"], 0, ["undo", () => travel(-1), "元に戻す（Ctrl+Z）"], ["redo", () => travel(1), "やり直す（Ctrl+Shift+Z）"]];
const tb = {}; for (const t of TOOLS) { if (!t) { $("#obar").append(h("span", { class: "vsep" })); continue; } const b = U.iconBtn(t[0], t[2], () => typeof t[1] === "string" ? ops[t[1]]() : t[1](), "sm"); tb[t[0]] = b; $("#obar").append(b); }
const tip = h("span", { class: "tip", role: "status" }); $("#obar").append(tip, h("span", { style: "flex:1" }), h("button", { type: "button", class: "btn sm only-m", onclick: () => E.classList.toggle("open-r") }, "設定"));
function tools() {
  const n = selNode(), w = n?.node.k === "w"; for (const k of ["child", "left", "right", "parent", "pen", "tri"]) tb[k].disabled = !n; tb.left.disabled = tb.right.disabled = !n?.parent; tb.tri.disabled = !n || w; tb.tri.setAttribute("aria-pressed", String(!!n?.node.tri)); tb.trash.disabled = !n?.parent && !S.arrow;
  for (const k of ["arrow", "trace"]) tb[k].setAttribute("aria-pressed", String(S.mode === k)); tb.undo.disabled = S.pos < 1; tb.redo.disabled = S.pos >= S.hist.length - 1;
  tip.textContent = S.mode ? (S.mode === "arrow" ? (S.from ? "矢印の行き先の節を選ぶ（Esc でやめる）" : "矢印の出どころの節を選ぶ") : S.from ? "動かす先の節を選ぶ。子のない節なら入れ替わり、子のある節ならその左端に入る" : "動かす節を選ぶ") : S.err ? "文字列に誤りがあるので、直前の正しい図を表示しています" : n ? "" : "節を選ぶと、ここの道具で編集できます。引っぱると移動、ダブルクリックで名前を変更";
}

/* ---------- 図の一覧 ---------- */
function figsBar() {
  const box = $("#figs"), x = box.scrollLeft; box.replaceChildren(...S.doc.figs.map((f, i) => { const b = h("button", { type: "button", class: "fig", role: "tab", "aria-selected": String(i === S.fi), title: "右クリックで、複製・並べ替え・削除", onclick: () => go(i), ondblclick: () => figName(i) }, (M.numberOf(S.doc, i) || `図 ${i + 1}`) + (f.title ? " " + f.title : "")); b.addEventListener("contextmenu", e => { e.preventDefault(); go(i); U.openMenu(figMenu(), e.clientX, e.clientY); }); return b; }),
    U.iconBtn("plus", "図を足す", () => addFig()), h("span", { class: "sp" }), h("button", { type: "button", class: "link", "aria-pressed": String(S.all), onclick: () => setAll(!S.all) }, "並べて見る")); box.scrollLeft = x;
}
function go(i) { closeRen(true); if (i === S.fi) return; S.fi = i; S.sel = S.arrow = null; lastKey = ""; setMode(""); if (!S.all) S.fit = true; refresh(true); }
function setAll(v) { closeRen(true); S.all = v; S.fit = true; setMode(""); refresh(); }
function addFig(f = M.newFig("[S [NP ] [VP ]]")) { closeRen(true); const n = S.fi + 1; S.sel = S.arrow = null; commit((_, d) => { d.figs.splice(n, 0, f); S.fi = n; }); S.fit = true; refresh(true); }
async function figName(i = S.fi) { const inp = h("input", { class: "in", value: S.doc.figs[i].title, maxlength: "200", autofocus: true }); const v = await dialog({ title: "図の名前", cls: "confirm", body: h("label", { class: "field" }, h("span", {}, "名前（一覧に出ます）"), inp), acts: [U.cancelAct, { label: "変更", cls: "pri", run: () => ({ v: inp.value.trim() }) }] }); if (v) commit((_, d) => { d.figs[i].title = v.v; }); }
const shift = d => commit((_, q) => { const j = S.fi + d; if (j < 0 || j >= q.figs.length) return false;[q.figs[S.fi], q.figs[j]] = [q.figs[j], q.figs[S.fi]]; S.fi = j; });
const figMenu = () => [{ label: "名前を変更…", run: () => figName() }, { label: "複製", run: () => addFig(M.copyFig(fig())) }, "-", { label: "前へ動かす", off: S.fi === 0, run: () => shift(-1) }, { label: "後ろへ動かす", off: S.fi === S.doc.figs.length - 1, run: () => shift(1) }, "-", { label: "この図を消す", off: S.doc.figs.length < 2, run: () => { S.sel = S.arrow = null; commit((_, d) => { d.figs.splice(S.fi, 1); }); refresh(true); } }];
const nodeMenu = () => { const n = selNode(), w = n.node.k === "w"; return [{ label: "名前を変える", key: "Enter", run: () => startRen() }, "-", { label: "子を足す", key: "Insert", run: ops.child }, { label: "左に足す", off: !n.parent, run: ops.left }, { label: "右に足す", key: "Shift+Enter", off: !n.parent, run: ops.right }, { label: "上に親をはさむ", run: ops.parent }, "-", { label: "三角形で省略", key: "T", on: n.node.tri, off: w, run: ops.tri }, { label: "左へ動かす", key: "Alt+←", off: !n.parent || !n.index, run: ops.prev }, { label: "右へ動かす", key: "Alt+→", off: !n.parent || n.index === n.parent.c.length - 1, run: ops.next }, { label: "矢印でつなぐ…", key: "A", run: () => arrowStart("arrow") }, { label: "痕跡を残して移動…", key: "M", off: !n.parent, run: () => arrowStart("trace") }, "-", { label: "この節だけ外す", off: !n.node.c.length, run: ops.lift }, { label: "下の枝ごと消す", key: "Delete", off: !n.parent, run: ops.del }]; };

/* ---------- 設定のパネル ---------- */
let sig = "", fields = [];
const F = o => { fields.push(o); return o.el; };
function props(force) {
  const f = fig(), n = selNode()?.node, ws = T.words(f.tree), now = JSON.stringify([S.doc.id, S.fi, n?.id, n?.k, S.arrow, ws.map(w => [w.id, w.t]), f.arrows.map(a => [a.id, nm(a.from), nm(a.to)])]);
  if (!force && now === sig) { fields.forEach(q => q.refresh()); return; } sig = now; fields = []; const box = $("#props"), y = box.scrollTop, get = (k, g) => () => g(fig(), k), st = k => ({ get: () => S.doc.style[k], set: v => commit((_, d) => { d.style[k] = v; }, "st" + k) }), sl = (label, k, step, unit) => F(U.slider({ label, min: M.LIMIT[k][0], max: M.LIMIT[k][1], step, unit, def: STYLE[k], ...st(k) })), colr = (label, k, none) => F(U.color({ label, ...st(k), presets: k === "bg" ? ["#ffffff"] : ["#16181d", "#1f4d5c", "#a3312a"], none })); void get;
  const node = !n ? [h("p", { class: "hint" }, "図の節か、文字列のかっこの中を選んでください。")] : [
    F(U.textField({ label: n.k === "w" ? "語" : "名前（終わりに ^ を付けると三角形）", get: () => { const q = selNode()?.node; return q ? q.t + (q.tri ? "^" : "") : ""; }, set: (v, done) => { if (done) rename(n.id, v); } })),
    ...(n.k === "w" ? [h("div", { style: "height:10px" }), gloss(n, "グロス")] : []),
    h("div", { class: "acts" }, [["親を足す", ops.parent], ["子を足す", ops.child], ["この節だけ外す", ops.lift]].map(([t, fn]) => h("button", { type: "button", class: "chip", onclick: fn }, t)))];
  const arrows = [...f.arrows.map(a => arrowRow(a)), h("div", { class: "acts" }, h("button", { type: "button", class: "chip", onclick: () => arrowStart("arrow") }, "矢印を足す"), h("button", { type: "button", class: "chip", onclick: () => arrowStart("trace") }, "痕跡を残して移動"))];
  const glo = [h("div", { class: "glo" }, ws.flatMap(w => [h("span", { title: L.nameOf(w) }, L.nameOf(w)), gloss(w)])), F(U.textField({ label: "訳文（図の下に出ます）", area: true, rows: 2, get: () => fig().trans, set: v => commit(q => { q.trans = v; }, "trans" + S.fi) }))];
  box.replaceChildren(h("div", { class: "accs" },
    U.section("node", "選んだ節", "node", node, true), U.section("arrow", "移動の矢印", "arrow", arrows, true), U.section("gloss", "語釈", "gloss", glo, false),
    U.section("look", "見た目", "style", [sl("文字の大きさ", "size", 1), sl("節の間隔", "gapX", 1), sl("段の間隔", "gapY", 1), sl("枝の角度", "angle", 1, "°"), sl("線の太さ", "line", .1),
      F(U.chips({ label: "葉の位置", opts: [["stay", "枝の長さのまま"], ["bottom", "最下段にそろえる"]], ...st("leaf") })), F(U.chips({ label: "欧文・音声記号の書体", opts: Object.entries(LATIN).map(([k, v]) => [k, v.label]), ...st("latin") })), F(U.chips({ label: "和文の書体", opts: Object.entries(JA).map(([k, v]) => [k, v.label]), ...st("ja") })),
      colr("節の文字", "ink"), colr("語の文字", "leafInk"), colr("枝", "edge"), colr("矢印", "arrow"), colr("背景", "bg", "透明"), h("div", { class: "acts" }, h("button", { type: "button", class: "link", onclick: () => commit((_, d) => { d.style = { ...STYLE }; }) }, "見た目を初めに戻す"))], false),
    U.section("num", "番号", "number", [F(U.check({ label: "図に番号を付ける", get: () => S.doc.num.on, set: v => commit((_, d) => { d.num.on = v; }) })), F(U.numField({ label: "始まり", min: 0, max: 9999, get: () => S.doc.num.start, set: v => commit((_, d) => { d.num.start = Math.round(v); }, "num") }))], false)));
  box.scrollTop = y;
}
const nm = id => { const n = T.find(fig().tree, id)?.node; return n ? L.nameOf(n) : null; };
const gloss = (w, label = "") => { const i = F(U.textField({ label, get: () => T.find(fig().tree, w.id)?.node.g || "", set: v => { if (S.err) return; commit(f => { const n = T.find(f.tree, w.id)?.node; if (!n) return false; const t = T.cleanLabel(v, false).t; if (t) n.g = t; else delete n.g; }, "g" + w.id); } })); i.querySelector("input").setAttribute("aria-label", L.nameOf(w) + " のグロス"); return i; };
function arrowRow(a) {
  const q = () => fig().arrows.find(x => x.id === a.id) || a, put = (k, key) => v => commit(f => { f.arrows.find(x => x.id === a.id)[k] = v; }, key && key + a.id), ix = () => { const n = T.find(fig().tree, q().to)?.node; return n ? L.plain(T.indexOf(n.t)) : ""; };
  return h("div", { class: "arw" + (S.arrow === a.id ? " on" : "") }, h("div", { class: "hd" }, h("span", {}, `${nm(a.from) ?? "（消えた節）"} → ${nm(a.to) ?? "（消えた節）"}`), U.iconBtn("trash", "矢印を消す", () => commit(f => { f.arrows = f.arrows.filter(x => x.id !== a.id); }), "sm del")),
    F(U.textField({ label: "説明", get: () => q().label, set: put("label", "al") })),
    F(U.toggles([{ label: "破線", get: () => q().dash, set: put("dash") }, { label: "両向き", get: () => q().both, set: put("both") }, { label: "添え字を付ける", get: ix, set: on => { if (blocked()) return; commit(f => { const x = q(), A = T.find(f.tree, x.from)?.node, B = T.find(f.tree, x.to)?.node; if (!A || !B) return false; const i = on ? T.indexOf(A.t) || T.freeIndex(f.tree) : ""; for (const n of [A, B]) n.t = T.setIndex(n.t, i); M.setTree(f); }); } }])),
    F(U.slider({ label: "深さ", min: 0, max: 120, def: 0, get: () => q().depth || 0, set: put("depth", "ad") })));
}

/* ---------- 書き出し ---------- */
const EXP = { fmt: "svg", scope: "one", text: "outline", scale: 2, bg: "same", full: "full" };
async function exportNow() {
  if (!S.doc) return; closeRen(true); const o = { ...EXP, ...ls.get("export", {}) }; if (S.doc.figs.length < 2) o.scope = "one"; const prev = h("div"), msg = h("p", { class: "hint" }), opts = h("div"); let out = null, run = 0;
  const base = () => safeName(S.doc.title) + (o.scope === "one" && S.doc.figs.length > 1 ? `-${S.fi + 1}` : ""), idx = () => o.scope === "one" ? [S.fi] : S.doc.figs.map((_, i) => i), bgOf = () => o.bg === "none" ? null : o.bg === "white" ? "#ffffff" : S.doc.style.bg;
  const line = () => idx().map(i => T.toText(S.doc.figs[i].tree, S.doc.figs[i].src.includes("\n"))).join("\n\n") + "\n";
  async function make() {
    const me = ++run, q = { ...o }; msg.textContent = "作っています…"; out = null; ctl?.acts.querySelectorAll(".btn.go").forEach(b => { b.disabled = true; });
    try {
      let r; const list = idx();
      if (q.fmt === "txt") r = { text: line(), name: base() + ".txt", type: "text/plain" };
      else {
        const ls = await ready(list), bg = bgOf();
        if (q.fmt === "tex") r = { text: toLatex(list.map((i, n) => ({ fig: S.doc.figs[i], lay: ls[n], number: M.numberOf(S.doc, i) })), { full: q.full === "full", title: S.doc.title }), name: base() + ".tex", type: "text/x-tex" };
        else if (q.fmt === "pdf") r = { blob: await toPdf(ls.map(l => ({ lays: [l], bg })), { title: S.doc.title }), name: base() + ".pdf", img: toSvg([ls[0]], { bg }).svg };
        else {
          const v = toSvg(ls, { text: q.fmt === "svg" && q.text === "text", bg, title: S.doc.title, desc: line().trim() });
          if (q.fmt === "svg") r = { blob: new Blob([v.svg], { type: "image/svg+xml" }), code: v.svg, name: base() + ".svg", img: v.svg };
          else { const k = Math.min(q.scale, 16000 / Math.max(v.w, v.h), Math.sqrt(2e8 / (v.w * v.h))), c = await raster(v.svg, v.w, v.h, k), b = await new Promise(z => c.toBlob(z, "image/png")); if (!b) throw new Error("絵が大きすぎて作れません。倍率を下げてください"); r = { blob: b, png: true, name: base() + ".png", img: v.svg, note: `${c.width} × ${c.height} px` + (k < q.scale ? "（大きすぎるので、倍率を下げました）" : "") }; }
        }
        const miss = [...new Set(ls.flatMap(l => l.miss))]; if (miss.length) r.note = (r.note ? r.note + "。" : "") + "書体にない字があります：" + miss.join(" ");
      }
      if (me !== run) return; out = r; msg.textContent = r.note || { svg: q.text === "text" ? "文字のまま。ほかのアプリで打ち直せますが、書体がないと別の書体で出ます" : "輪郭。どのアプリでも同じ見た目になりますが、文字としては直せません", tex: "LuaLaTeX か XeLaTeX で組版してください", pdf: q.scope === "all" ? "1 つの図が 1 ページになります" : "文字を選んでコピーできます", txt: "矢印・グロス・訳文・見た目は入りません" }[q.fmt];
      if (S.doc.figs.some((f, i) => idx().includes(i) && T.parse(f.src).error)) msg.textContent += "。誤りのある文字列は、直前の正しい図を書き出します";
      if (r.text) prev.replaceChildren(h("textarea", { class: "exprev", readonly: true, "aria-label": "書き出す内容", value: r.text })); else { const u = URL.createObjectURL(new Blob([r.img], { type: "image/svg+xml" })), im = h("img", { alt: "書き出す図", src: u }); im.onload = im.onerror = () => URL.revokeObjectURL(u); prev.replaceChildren(h("div", { class: "eximg" }, im)); }
      ctl?.acts.querySelectorAll(".btn.go").forEach(b => { b.disabled = false; }); const cp = ctl?.acts.querySelector(".cp"); if (cp) cp.disabled = q.fmt === "pdf";
    } catch (e) { if (me !== run) return; console.warn(e); prev.replaceChildren(); msg.textContent = "書き出せません：" + e.message; }
  }
  const c = (label, k, list) => U.chips({ label, opts: list, get: () => o[k], set: v => { o[k] = v; ls.set("export", { ...o, scope: undefined }); if (k === "fmt") show(); make(); } }).el;
  const show = () => opts.replaceChildren(...[S.doc.figs.length > 1 && c("範囲", "scope", [["one", "この図"], ["all", "すべての図"]]), o.fmt === "svg" && c("文字", "text", [["outline", "輪郭に変える"], ["text", "文字のまま"]]), o.fmt === "png" && c("倍率", "scale", [[1, "1 倍"], [2, "2 倍"], [3, "3 倍"], [4, "4 倍"], [8, "8 倍"]]), ["svg", "png", "pdf"].includes(o.fmt) && c("背景", "bg", [["same", "図の設定"], ["white", "白"], ["none", "透明"]]), o.fmt === "tex" && c("中身", "full", [["full", "文書全体"], ["body", "図だけ"]])].filter(Boolean));
  let ctl = null; show();
  await dialog({ title: "書き出す", small: "Export", cls: "wide", body: [c("形式", "fmt", [["svg", "SVG"], ["png", "PNG"], ["pdf", "PDF"], ["tex", "LaTeX"], ["txt", "文字列"]]), opts, prev, msg], ready: q => { ctl = q; make(); }, acts: [{ label: "閉じる", value: null },
    { label: "コピー", cls: "go cp", run: async () => { if (out) try { if (out.png) await navigator.clipboard.write([new ClipboardItem({ "image/png": out.blob })]); else await navigator.clipboard.writeText(out.text || out.code); toast("コピーしました"); } catch { toast("コピーできませんでした", true); } return false; } },
    { label: "保存", cls: "pri go", run: () => { if (!out) return false; download(out.blob || new Blob([out.text], { type: out.type + ";charset=utf-8" }), out.name); toast(out.name + " を保存しました"); } }] });
}

/* ---------- 作品を開く・閉じる ---------- */
function openDoc(doc, fresh) { Object.assign(S, { doc, fi: 0, sel: null, arrow: null, mode: "", from: null, all: false, fit: true, hist: [{ doc, fi: 0, sel: null }], pos: 0, dirty: false, lay: null }); lastKey = ""; document.body.classList.add("editing"); E.classList.remove("open-r"); stage.classList.remove("pick"); state("保存済み"); src.value = ""; refresh(true); src.scrollTop = 0; Keep?.enter(doc.id, { fresh }); if (fresh) touch(); }
async function openById(id) { const r = await works.get(id); if (!r) { toast("作品が見つかりません", true); return false; } openDoc(M.tidy(r.doc)); return true; }
async function goHome() {
  closeRen(true); if (S.doc && !window.AppKeep?.away && await save() === false && !await dialog({ title: "保存できていません", cls: "confirm", body: h("p", {}, "端末に保存できていない変更があります。「ファイル > 作業用ファイルに書き出す」で残してから閉じてください。このまま閉じると、変更は失われます。"), acts: [{ label: "編集に戻る", value: null, cls: "pri" }, { label: "閉じる", cls: "warn", value: true }] })) return false;
  Keep?.leave(); S.doc = null; S.dirty = false; clearTimeout(timer); document.body.classList.remove("editing"); document.title = "Arborant"; await renderHome(); return true;
}
async function renderHome() {
  let list = []; try { list = (await works.all()).sort((a, b) => b.at - a.at); } catch (e) { console.warn(e); $("#recent").replaceChildren(h("p", { class: "note" }, "端末の保存領域を使えません。作業用ファイルに書き出して残してください。")); return; }
  const free = async (r, fn) => { if (await Keep?.busy(r.id)) { toast("別のタブで編集しています。そのタブで操作してください", true); return; } await fn(); renderHome(); }, lk = (t, fn, c = "") => h("button", { type: "button", class: "link " + c, onclick: fn }, t);
  $("#recent").replaceChildren(list.length ? h("div", { class: "rcs" }, list.map(r => h("div", { class: "rc" }, h("button", { type: "button", class: "thb", "aria-label": r.title + " を開く", onclick: () => openById(r.id) }, r.thumb ? h("img", { class: "th", src: r.thumb, alt: "" }) : h("span", { class: "th" })), h("div", {}, h("button", { type: "button", class: "nm", onclick: () => openById(r.id) }, r.title), h("small", {}, `${fmtDate(r.at)} ・ 図 ${r.doc.figs.length}`)),
    h("div", { class: "acts" }, lk("複製", () => free(r, async () => { const id = uid(), title = r.title + " のコピー"; await works.put({ ...r, id, title, at: Date.now(), doc: { ...r.doc, id, title } }); })), lk("ファイルに書き出す", () => download(new Blob([M.toFile(r.doc)], { type: "application/json" }), safeName(r.title) + ".arborant")), lk("削除", () => free(r, async () => { if (await U.confirmDel("作品を削除", `「${r.title}」を削除します。この操作は元に戻せません。`)) { await works.del(r.id); await Keep?.drop(r.id).catch(() => { }); } }), "del"))))) : h("p", { class: "note" }, "まだ作品はありません。"));
}
async function openFile(file) {
  file ??= (await pickFiles(".arborant,.json,application/json", false))[0]; if (!file) return; let d; try { if (file.size > 3e7) throw new Error("ファイルが大きすぎます"); d = M.fromFile(await file.text()); } catch (e) { toast("開けません：" + e.message, true); return; }
  if (S.doc && !await goHome()) return; const old = await works.get(d.id).catch(() => null); if (old && JSON.stringify(M.tidy(old.doc)) !== JSON.stringify(d)) { const v = await dialog({ title: "同じ作品がすでにあります", cls: "confirm", body: h("p", {}, `「${old.title}」（${fmtDate(old.at)} に保存）が端末にあります。別の作品として開くと、両方が残ります。`), acts: [U.cancelAct, { label: "置き換える", value: "over" }, { label: "別の作品として開く", cls: "pri", value: "copy" }] }); if (!v) return; if (v === "copy") d.id = uid(); else if (await Keep?.busy(d.id)) { toast("別のタブで編集しています。そのタブを閉じてから開いてください", true); return; } else if (Keep) await Keep.put(d.id, snapOf(old.doc, old), { why: "ファイルに替える前" }).catch(console.warn); }
  openDoc(d, !old || old.id !== d.id); touch();
}
const saveFile = () => download(new Blob([M.toFile(S.doc)], { type: "application/json" }), safeName(S.doc.title) + ".arborant");
const snapOf = (doc, r = {}) => { const { updated, ...d } = doc; return { at: r.at || updated, title: doc.title, info: `図 ${doc.figs.length}`, thumb: r.thumb || null, data: JSON.stringify(d) }; };
Keep?.init({
  app: "arborant", toast, current: () => S.doc ? { doc: S.doc.id, name: S.doc.title } : null, save: async () => await save() !== false,
  snap: async (id, live) => { const r = await works.get(id); return live && S.doc?.id === id ? snapOf(S.doc, { thumb: r?.thumb }) : r ? snapOf(r.doc, r) : null; },
  reload: async id => { S.dirty = false; return openById(id); }, home: async () => { if (window.AppKeep.away) S.dirty = false; await goHome(); },
  restore: async ({ doc, title, data }, copy) => { const d = M.tidy({ ...JSON.parse(data), updated: Date.now() }); if (copy) { Object.assign(d, { id: uid(), title: title + " のコピー" }); await works.put({ id: d.id, title: d.title, at: Date.now(), thumb: null, doc: d }); if (S.doc && !await goHome()) return false; return openById(d.id); } if (S.doc?.id === doc) { S.sel = S.arrow = null; commit((_, q) => { Object.assign(q, d, { id: doc }); }); refresh(true); return await save() !== false; } const r = await works.get(doc); await works.put({ ...r, title: d.title, at: Date.now(), doc: { ...d, id: doc } }); return true; },
});

/* ---------- メニューと案内 ---------- */
const sampleMenu = () => SAMPLES.map(([t, l]) => ({ label: t, sub: l.map(s => ({ label: s[0], run: () => addFig(fromSample(s)) })) }));
U.menuBar($("#menus"), [
  ["ファイル", () => [{ label: "新しい作品", run: async () => { if (await goHome()) openDoc(M.newDoc(), true); } }, { label: "作業用ファイルを開く…", key: "Ctrl+O", run: () => openFile() }, { label: "保存", key: "Ctrl+S", run: saveNow }, { label: "作業用ファイルに書き出す", run: saveFile }, { label: "版の履歴…", off: !Keep, run: () => Keep.show() }, "-", { label: "書き出す…", key: "Ctrl+E", run: exportNow }, "-", { label: "起動画面に戻る", run: goHome }]],
  ["編集", () => [{ label: "元に戻す", key: "Ctrl+Z", off: S.pos < 1, run: () => travel(-1) }, { label: "やり直す", key: "Ctrl+Shift+Z", off: S.pos >= S.hist.length - 1, run: () => travel(1) }, ...(S.sel ? ["-", ...nodeMenu()] : [])]],
  ["ひな形", sampleMenu], ["図", () => [{ label: "図を足す", run: () => addFig() }, ...figMenu(), "-", { label: "並べて見る", on: S.all, run: () => setAll(!S.all) }, { label: "全体を表示", key: "0", run: fitNow }]],
  ["ヘルプ", () => [{ label: "文字列の書き方", run: () => help(0) }, { label: "キーボード操作", key: "?", run: () => help(1) }]],
]);
const RULES = [["[NP 本を]", "節 NP の下に「本を」を置く"], ["[NP^ 赤い本を]", "三角形で省略する"], ["N_1  N_{sg}", "下付き"], ["X^{0}", "上付き"], ["X'", "名前の終わりの ' は、バー（X′）になる"], ["\\i{v}  \\b{太}", "斜体、太字"], ["\\0", "空の要素（∅）"], ['"New York"', "空白を含む語を 1 つの葉にする"], ["\\[ \\] \\^ \\_", "記号そのものを書く"]];
const KEYS = [["↑ ↓ ← →", "親・子・隣の節を選ぶ"], ["Enter / F2", "名前を変える"], ["Insert", "子を足す"], ["Shift+Enter", "右に足す"], ["Alt+← / Alt+→", "左右の節と入れ替える"], ["T", "三角形で省略"], ["A", "矢印でつなぐ"], ["M", "痕跡を残して移動"], ["Delete", "消す"], ["Ctrl+C / X / V", "選んだ枝を文字列で写す・切る・貼る"], ["Ctrl+I / B", "斜体・太字"], ["Ctrl+Z / Ctrl+Shift+Z", "元に戻す・やり直す"], ["+ / - / 0", "拡大・縮小・全体"], ["Ctrl+S / E / O", "保存・書き出す・開く"]];
const help = k => dialog({ title: k ? "キーボード操作" : "文字列の書き方", cls: "wide", body: [h("table", { class: "kt rules" }, h("tbody", {}, (k ? KEYS : RULES).map(([a, b]) => h("tr", {}, h("td", {}, isMac ? a.replace(/Ctrl/g, "⌘") : a), h("td", {}, b))))), k ? h("p", { class: "hint", style: "margin-top:14px" }, "矢印や文字のキーは、図を選んでいるときに使えます。") : h("p", { class: "hint", style: "margin-top:14px" }, "矢印・グロス・訳文・見た目は、文字列には入りません。作業用ファイルに残ります。")], acts: [{ label: "閉じる", cls: "pri", value: null }] });
async function saveNow() { closeRen(true); S.dirty = true; if (await save()) toast("保存しました"); else toast("保存できませんでした", true); }

/* ---------- キーボード ---------- */
function walkTo(k) {
  const vis = id => S.lay.nodes.has(id), r = selNode(); if (!r) { select(fig().tree.id); return; } let n = null;
  if (k === "ArrowUp") n = r.parent; else if (k === "ArrowDown") n = r.node.c[0]; else { const d = k === "ArrowLeft" ? -1 : 1; n = r.parent?.c[r.index + d]; if (!n) { const y = S.lay.nodes.get(S.sel), row = [...S.lay.nodes].filter(([, b]) => Math.abs(b.y - y?.y) < 1).sort((a, b) => a[1].cx - b[1].cx), i = row.findIndex(q => q[0] === S.sel), q = row[i + d]; if (q) n = { id: q[0] }; } }
  while (n && !vis(n.id)) n = k === "ArrowUp" ? T.find(fig().tree, n.id).parent : n.c?.[0]; if (n) select(n.id);
}
document.addEventListener("keydown", e => {
  if (!S.doc || e.isComposing || $("dialog[open]") || U.menuOpen()) return; const c = e.ctrlKey || e.metaKey, k = e.key, low = k.toLowerCase(), A = document.activeElement, field = A?.matches?.("input,textarea,select") && A !== src, eat = fn => { e.preventDefault(); fn(); };
  if (c && !e.altKey) {
    if (low === "s") return eat(saveNow); if (low === "e") return eat(exportNow); if (low === "o") return eat(() => openFile());
    if (A === ren) return; if (low === "z") return eat(() => { A.blur?.(); travel(e.shiftKey ? 1 : -1); (A === src ? src : stage).focus({ preventScroll: true }); }); if (low === "y") return eat(() => travel(1));
    if (!field && (low === "i" || low === "b") && (A === src || S.sel)) return eat(() => { lastArea = A === src ? "text" : "fig"; deco(low === "i" ? "italic" : "bold"); });
    return;
  }
  if (k === "Escape") { if (S.mode) return eat(() => setMode("")); if (E.classList.contains("open-r")) return E.classList.remove("open-r"); if (A === stage && (S.sel || S.arrow)) return eat(() => select(null)); }
  if (A !== stage) return;
  if (e.altKey) { if (k === "ArrowLeft") eat(ops.prev); else if (k === "ArrowRight") eat(ops.next); return; }
  if (/^Arrow/.test(k)) return eat(() => walkTo(k));
  if (S.mode && (k === "Enter" || k === " ") && S.sel) return eat(() => pick(S.sel));
  if (k === "Enter" && e.shiftKey) return eat(ops.right); const m = { Enter: () => startRen(), F2: () => startRen(), Insert: ops.child, Delete: ops.del, Backspace: ops.del, t: ops.tri, a: () => arrowStart("arrow"), m: () => arrowStart("trace"), "+": () => zoomTo(S.view.k * 1.25), "=": () => zoomTo(S.view.k * 1.25), "-": () => zoomTo(S.view.k / 1.25), 0: fitNow, "?": () => help(1) }[k.length === 1 ? low : k]; if (m) eat(m);
});
for (const t of ["copy", "cut", "paste"]) document.addEventListener(t, e => {
  if (!S.doc || document.activeElement !== stage || !S.sel) return; const n = selNode().node;
  if (t !== "paste") { e.preventDefault(); e.clipboardData.setData("text/plain", T.toLine(n)); if (t === "cut") ops.del(); else toast("文字列をコピーしました"); return; }
  e.preventDefault(); const s = e.clipboardData.getData("text/plain").trim(), r = T.parse(s); if (r.error && s.startsWith("[")) { toast("貼り付けられません：" + r.error.msg, true); return; } if (!s) return;
  edit((tr, id) => { const p = T.find(tr, id).node, add = r.tree || { k: "w", t: T.cleanLabel(s, false).t, tri: false, c: [] }; p.k = "n"; delete p.g; p.c.push(add); return p; });
});

/* ---------- 始める ---------- */
U.setUsedColors(() => S.doc ? [...new Set(["ink", "leafInk", "edge", "arrow", "bg"].map(k => S.doc.style[k]).filter(Boolean))] : []);
U.initTheme(); U.initSplit($("#spl"), "--lw", "lw", 1, 220, 720); U.initSplit($("#spr"), "--rw", "rw", -1, 220, 480);
$("#zin").onclick = () => zoomTo(S.view.k * 1.25); $("#zout").onclick = () => zoomTo(S.view.k / 1.25); $("#zoom").onclick = fitNow; $("#exp").onclick = exportNow; $("#brand").onclick = goHome; $("#rpx").onclick = () => E.classList.remove("open-r");
$("#dname").addEventListener("change", e => { const v = e.target.value.trim() || "無題"; e.target.value = v; commit((_, d) => { d.title = v; }); }); $("#dname").addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) e.target.blur(); });
$("#newBtn").onclick = () => openDoc(M.newDoc(), true); $("#openBtn").onclick = () => openFile();
$("#samples").append(...SAMPLES.map(([t, l]) => h("div", {}, h("small", {}, t), h("div", { class: "chips" }, l.map(s => h("button", { type: "button", class: "chip", onclick: () => openDoc(M.newDoc(fromSample(s), s[0]), true) }, s[0]))))));
addEventListener("dragover", e => { if ([...e.dataTransfer?.types || []].includes("Files")) { e.preventDefault(); $("#drop").classList.add("over"); } }); addEventListener("dragleave", e => { if (!e.relatedTarget) $("#drop").classList.remove("over"); });
addEventListener("drop", e => { $("#drop").classList.remove("over"); const f = e.dataTransfer?.files[0]; if (f) { e.preventDefault(); openFile(f); } });
addEventListener("pagehide", () => save()); document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
addEventListener("beforeunload", e => { if (S.doc && S.dirty && !window.AppKeep?.away) { save(); e.preventDefault(); } });
renderHome();
if (["localhost", "127.0.0.1"].includes(location.hostname)) window.__a = { S, T, M, L, layout, select, commit, ready, raster }; // テスト用
