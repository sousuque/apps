// 選択と道具
import { $, h, s, uid, r2, clamp, DATE_FORMATS, keyLabel } from "./util.js";
import { D, on, emit, live, commit, revert, patchObjs, addObj, dropObjs, mapPage, pageIdx, assetUrl } from "./doc.js";
import { V, scale, viewOf, repaint, targetPages } from "./viewer.js";
import { viewMat, viewSize, inv, ap, mapRect, union, hits, objBox, fromView, moved, rotAt, norm360 } from "./geom.js";
import { FONTS, fitText, loadFonts, fontKey, strokeD, pathStr, NOTE, textW } from "./prims.js";
import { ls } from "./store.js";
import { toast } from "./ui.js";

/* ---------- 道具の一覧 ---------- */
export const TOOLS = {
  select: ["選択", "V", "select", "クリックで選択、ドラッグで移動。Shift で追加。文字の上では文字を選べる"],
  hand: ["手のひら", "H", "hand", "ドラッグで表示を動かす"],
  highlight: ["ハイライト", "U", "marker", "文字をなぞって色を付ける。文字のない所では四角で付く"],
  underline: ["下線", "N", "underline", "文字をなぞって下線を引く"],
  strike: ["取り消し線", "K", "strike", "文字をなぞって取り消し線を引く"],
  ink: ["ペン", "D", "pencil", "ドラッグで描く"],
  eraser: ["消しゴム", "E", "eraser", "ペンの線に触れて消す"],
  note: ["付箋", "S", "note", "クリックした所に付箋を置く"],
  rect: ["長方形", "R", "rect", "ドラッグで描く。Shift で正方形"],
  ellipse: ["楕円形", "O", "ellipse", "ドラッグで描く。Shift で正円"],
  line: ["直線", "L", "line", "ドラッグで描く。Shift で 45° ごと"],
  arrow: ["矢印", "A", "arrow", "ドラッグで描く。Shift で 45° ごと"],
  stamp: ["スタンプ", "P", "stamp", "右で選んで、置く所をクリック"],
  text: ["テキスト", "T", "text", "クリックで 1 行、ドラッグで幅を決めて入力"],
  image: ["画像", "M", "image", "画像を選んでページに置く"],
  sign: ["署名", "G", "sign", "置く所をクリック"],
  date: ["日付", "Y", "date", "置く所をクリックすると、今日の日付が入る"],
  check: ["チェック", "C", "check", "右で選んで、置く所をクリック"],
};
export const MODES = {
  page: ["ページ", []],
  note: ["注釈", ["select", "hand", "-", "highlight", "underline", "strike", "-", "ink", "eraser", "note", "-", "rect", "ellipse", "line", "arrow", "-", "stamp"]],
  edit: ["編集", ["select", "hand", "-", "text", "image"]],
  sign: ["署名", ["select", "hand", "-", "sign", "date", "check"]],
};
export const STAMPS = ["承認済", "確認済", "要修正", "校了", "差戻し", "至急", "社外秘", "済"];

/* ---------- 今の道具と、種類ごとの初期値 ---------- */
export const BASE = {
  highlight: { color: "#ffd84d", op: .6 }, underline: { color: "#2f7d4f", op: 1 }, strike: { color: "#d0392b", op: 1 },
  ink: { color: "#d0392b", width: 2, op: 1 }, note: { color: "#ffd84d" },
  shape: { stroke: "#d0392b", width: 1.5, fill: null, dash: false, op: 1 }, line: { stroke: "#d0392b", width: 1.5, dash: false, op: 1 },
  text: { font: "gothic", bold: false, size: 12, lh: 1.5, align: "left", color: "#16181d", bg: null, op: 1 },
  stamp: { kind: "rect", label: "承認済", sub: "", sub2: "", color: "#c8321f", op: 1 }, check: { kind: "check", color: "#16181d", op: 1 },
  image: { op: 1 }, sign: { color: "#16181d", op: 1 }, date: { fmt: "ja" },
};
const saved = ls.get("styles", {});
export const T = { mode: "note", tool: "select", sel: { pid: null, ids: new Set() }, sty: Object.fromEntries(Object.keys(BASE).map(k => [k, { ...BASE[k], ...saved[k] }])), sign: null, snap: ls.get("snap", true) };
export const styKey = o => typeof o === "string" ? ({ rect: "shape", ellipse: "shape", arrow: "line" })[o] || o : o.type === "mark" ? o.kind : o.type === "ink" && o.sig ? "sign" : o.type === "stamp" && !["rect", "round"].includes(o.kind) ? "check" : o.type;
export function setSty(k, patch) { Object.assign(T.sty[k], patch); const { label, sub, sub2, ...rest } = T.sty[k]; ls.set("styles", { ...ls.get("styles", {}), [k]: rest }); }

export function setMode(m) { endText(); T.mode = m; clearSel(); setTool("select"); emit("mode"); }
export function setTool(t) {
  endText(); if (t !== "select") clearSel(); T.tool = t; $("#work").dataset.tool = t; $("#work").classList.toggle("texty", ["select", "highlight", "underline", "strike"].includes(t)); getSelection()?.removeAllRanges(); emit("tool");
}
export const toolMode = t => Object.keys(MODES).find(m => MODES[m][1].includes(t) && (m === T.mode)) || Object.keys(MODES).find(m => MODES[m][1].includes(t));

/* ---------- 選択 ---------- */
export const selPage = () => D.state?.pages[pageIdx(T.sel.pid)];
export const selObjs = () => selPage()?.objs.filter(o => T.sel.ids.has(o.id)) || [];
export function select(pid, ids) { const old = T.sel.pid; T.sel = { pid, ids: new Set(ids) }; if (old && old !== pid) drawSel(old); drawSel(pid); emit("sel"); }
export function clearSel() { if (!T.sel.ids.size) return; const p = T.sel.pid; T.sel = { pid: null, ids: new Set() }; drawSel(p); emit("sel"); }
export const pageOf = pid => D.state.pages[pageIdx(pid)];
/** 選んだものを変える。done のときだけ履歴に残す */
export function patchSel(f, label, done) { const { pid, ids } = T.sel; if (!ids.size) return; const st = patchObjs(D.state, pid, ids, o => { const n = typeof f === "function" ? f(o) : { ...o, ...f }; return n.type === "text" ? fitText(n) : n; }); done ? commit(label, st) : live(st); }
export function deleteSel() { const { pid, ids } = T.sel; if (!ids.size) return; const st = dropObjs(D.state, pid, ids), n = ids.size; clearSel(); commit(n > 1 ? `${n} 個を削除` : "削除", st); }
export function order(front) { const { pid, ids } = T.sel; commit(front ? "最前面へ" : "最背面へ", mapPage(D.state, pid, p => { const a = p.objs.filter(o => ids.has(o.id)), b = p.objs.filter(o => !ids.has(o.id)); return { ...p, objs: front ? [...b, ...a] : [...a, ...b] }; })); }
export function selectAll() { const p = D.state.pages[V.cur]; if (!p.objs.length) return; if (T.tool !== "select") setTool("select"); select(p.id, p.objs.map(o => o.id)); }

let clip = [];
export function copySel() { clip = selObjs().map(o => structuredClone(o)); return clip.length; }
export const hasClip = () => clip.length > 0;
export function pasteObjs(dup) {
  const src = dup ? selObjs() : clip; if (!src.length) return; const pid = dup ? T.sel.pid : D.state.pages[V.cur].id, k = 12;
  const L = src.map(o => ({ ...moved(o.type === "mark" ? { ...o, rects: o.rects.map(r => ({ ...r, x: r.x + k, y: r.y + k })) } : o, k, k), id: uid(), at: Date.now() })); if (!dup) clip = L;
  if (T.tool !== "select") setTool("select"); commit(dup ? "複製" : "貼り付け", addObj(D.state, pid, ...L)); select(pid, L.map(o => o.id));
}
export function nudge(dx, dy) { const p = selPage(); if (!p) return; const i = inv(viewMat(p)); patchSel(o => moved(o, i[0] * dx + i[2] * dy, i[1] * dx + i[3] * dy), "移動", true); }

/* ---------- 選択の枠 ---------- */
const sizable = o => !["mark", "note", "line"].includes(o.type), locksRatio = o => ["image", "stamp"].includes(o.type) || (o.type === "ink");
let guide = null, badge = null, dragging = false;
export function drawSel(pid = T.sel.pid) {
  const v = viewOf(pid), p = pid && pageOf(pid); if (!v || !p) return; const z = scale(), k = 1 / z, m = viewMat(p), z2 = viewSize(p); v.sel.setAttribute("viewBox", `0 0 ${z2.w} ${z2.h}`); v.sel.replaceChildren();
  if (guide?.pid === pid) for (const [ax, c] of guide.L) v.sel.append(s("path", { class: "ln", d: ax === "x" ? `M${c} 0V${z2.h}` : `M0 ${c}H${z2.w}`, "stroke-width": k }));
  if (guide?.pid === pid && guide.rect) { const r = guide.rect; v.sel.append(s("rect", { x: r.x, y: r.y, width: r.w, height: r.h, class: "mq", "stroke-width": k })); }
  if (T.sel.pid !== pid) return; const L = p.objs.filter(o => T.sel.ids.has(o.id) && o.id !== V.editing), one = L.length === 1 && !dragging, g = s("g", { transform: `matrix(${m.join(" ")})` }); v.sel.append(g);
  const two = mk => [mk("halo", 3 * k), mk("ln", k)];
  for (const o of L) {
    if (o.type === "line") g.append(...two((c, w) => s("path", { class: c, d: `M${o.x1} ${o.y1}L${o.x2} ${o.y2}`, "stroke-width": w })));
    else if (o.type === "mark") for (const r of o.rects) g.append(...two((c, w) => s("rect", { class: c, x: r.x, y: r.y, width: r.w, height: r.h, "stroke-width": w })));
    else g.append(...two((c, w) => s("rect", { class: c, x: o.x, y: o.y, width: o.w, height: o.h, "stroke-width": w, transform: o.rot ? `rotate(${o.rot} ${o.x + o.w / 2} ${o.y + o.h / 2})` : null })));
  }
  if (one) {
    const o = L[0], coarse = matchMedia("(pointer:coarse)").matches, S = (coarse ? 11 : 8) * k, hitS = (coarse ? 30 : 16) * k;
    const hd = (x, y, n, cur) => [s("rect", { class: "h", x: x - S / 2, y: y - S / 2, width: S, height: S, "stroke-width": k }), s("rect", { x: x - hitS / 2, y: y - hitS / 2, width: hitS, height: hitS, fill: "transparent", "data-h": n, style: "cursor:" + cur })];
    if (o.type === "line") g.append(...hd(o.x1, o.y1, "p1", "crosshair"), ...hd(o.x2, o.y2, "p2", "crosshair"));
    else if (sizable(o)) {
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2, q = s("g", { transform: `rotate(${o.rot || 0} ${cx} ${cy})` }), top = o.y - 22 * k;
      q.append(s("path", { class: "ln", d: `M${cx} ${o.y}V${top}`, "stroke-width": k }), s("circle", { class: "h", cx, cy: top, r: S * .56, "stroke-width": k }), s("circle", { cx, cy: top, r: hitS / 2, fill: "transparent", "data-h": "rot", style: "cursor:grab" }));
      const ang = norm360((o.rot || 0) + p.rot), cs = a => ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"][Math.round(norm360(a + ang) / 45) % 4];
      const all = o.type === "text" ? ["nw", "ne", "se", "sw", "e", "w"] : ["nw", "ne", "se", "sw", "n", "e", "s", "w"], A = { e: 0, se: 45, s: 90, sw: 135, w: 180, nw: 225, n: 270, ne: 315 };
      for (const n of all.reverse()) { if (n.length === 1 && Math.min(o.w, o.h) * z < 26) continue; q.append(...hd(n.includes("w") ? o.x : n.includes("e") ? o.x + o.w : cx, n.includes("n") ? o.y : n.includes("s") ? o.y + o.h : cy, n, cs(A[n]))); }
      g.append(q);
    }
  }
  if (badge && L.length) { const b = union(L.map(o => mapRect(m, objBox(o)))), w = (badge.length * 6.6 + 20) * k, hh = 20 * k, x = b.x + b.w / 2, y = Math.min(b.y + b.h + 12 * k, z2.h - hh - 4 * k); v.sel.append(s("rect", { class: "bdg", x: x - w / 2, y, width: w, height: hh, rx: hh / 2 }), Object.assign(s("text", { class: "bdt", x, y: y + 14 * k, "text-anchor": "middle", "font-size": 11 * k }), { textContent: badge })); }
}
on("painted", v => { if (T.sel.pid === v.id) drawSel(v.id); });
on("zoom", () => { if (T.sel.pid) drawSel(); if (ed) placeEd(); });
on("travel", () => { const p = selPage(); if (!p) return clearSel(); const have = new Set(p.objs.map(o => o.id)); T.sel.ids = new Set([...T.sel.ids].filter(i => have.has(i))); drawSel(); emit("sel"); });

/* ---------- 位置の計算 ---------- */
function where(e, pid) {
  const el = pid ? viewOf(pid)?.el : document.elementsFromPoint(e.clientX, e.clientY).find(x => x.classList?.contains("page")); if (!el) return null;
  const r = el.getBoundingClientRect(), z = scale(), p = pageOf(el.pv.id), vx = (e.clientX - r.left) / z, vy = (e.clientY - r.top) / z; return { p, v: el.pv, vx, vy, pt: ap(inv(viewMat(p)), vx, vy) };
}
/** 見た目の四角を、ページの端・中央とほかのものに吸い付ける */
function snap(p, r, skip, off) {
  if (!T.snap || off) return { dx: 0, dy: 0, L: [] }; const z = viewSize(p), m = viewMat(p), tol = 6 / scale(), X = [0, z.w / 2, z.w], Y = [0, z.h / 2, z.h];
  for (const o of p.objs) if (!skip.has(o.id) && o.type !== "mark") { const b = mapRect(m, objBox(o)); X.push(b.x, b.x + b.w / 2, b.x + b.w); Y.push(b.y, b.y + b.h / 2, b.y + b.h); }
  const f = (cs, ps) => { let best = null; for (const c of cs) for (const q of ps) if (Math.abs(c - q) < (best ? Math.abs(best[0]) : tol)) best = [c - q, c]; return best; };
  const a = f(X, [r.x, r.x + r.w / 2, r.x + r.w]), b = f(Y, [r.y, r.y + r.h / 2, r.y + r.h]); return { dx: a?.[0] || 0, dy: b?.[0] || 0, L: [...(a ? [["x", a[1]]] : []), ...(b ? [["y", b[1]]] : [])] };
}

/* ---------- 指・マウス ---------- */
let act = null, lastUp = { t: 0, id: "" }, space = false;
export const busy = () => !!act;
export function cancelAct() { if (!act) return false; const a = act; act = null; finish(a); a.cancel?.(); return true; }
function finish(a) { a.off(); D.hold = false; dragging = false; badge = null; const g = guide; guide = null; if (g) drawSel(g.pid); if (T.sel.pid) drawSel(); }
/** move / up を受け持つ。Esc か 2 本目の指でやめる */
function start(e, { move, up, cancel }) {
  const el = $("#scroll"); try { el.setPointerCapture(e.pointerId); } catch { /* もう離れている */ }
  const mv = ev => { if (ev.pointerId === e.pointerId) move?.(ev); }, u = ev => { if (ev.pointerId !== e.pointerId || !act) return; const a = act; act = null; a.off(); up?.(ev); finish(a); }, c = ev => { if (ev.pointerId === e.pointerId) cancelAct(); };
  el.addEventListener("pointermove", mv); el.addEventListener("pointerup", u); el.addEventListener("pointercancel", c); D.hold = true;
  act = { cancel, off() { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", u); el.removeEventListener("pointercancel", c); } };
}
export function initTools({ onNote, onSign, onText }) {
  const box = $("#scroll"); hooks = { onNote, onSign, onText };
  on("pinch", cancelAct);
  box.addEventListener("mousedown", e => { if (!e.target.closest("textarea")) e.preventDefault(); }); // ブラウザの文字選択は使わず、自分で選ぶ
  box.addEventListener("pointerdown", down);
  addEventListener("keydown", e => { if (e.code === "Space" && !e.target.closest("input,textarea,select,button,dialog") && !e.repeat) { space = true; $("#work").classList.add("grab"); } });
  addEventListener("keyup", e => { if (e.code === "Space") { space = false; $("#work").classList.remove("grab"); } });
}
let hooks = {};

function down(e) {
  if (e.target.closest(".ted")) return; document.activeElement?.blur?.(); if (act || V.pinch || !D.state) return;
  if (e.button === 1 || (e.button === 0 && (space || T.tool === "hand"))) { e.preventDefault(); return pan(e); } if (e.button) return;
  if (ed) { endText(); if (T.tool === "text") { setTool("select"); return; } }
  const hd = e.target.dataset?.h, w = where(e); if (hd && T.sel.ids.size === 1) return hd === "rot" ? rotate(e) : hd[0] === "p" ? endpoint(e, hd) : resize(e, hd);
  if (!w) { clearSel(); getSelection().removeAllRanges(); return; } const t = T.tool;
  if (t === "select") return pick(e, w); if (["highlight", "underline", "strike"].includes(t)) return mark(e, w); if (t === "ink") return ink(e, w); if (t === "eraser") return erase(e, w);
  if (["rect", "ellipse"].includes(t)) return box_(e, w, r => ({ type: "shape", kind: t, ...T.sty.shape, ...fromView(w.p, r) }), TOOLS[t][0]);
  if (t === "line" || t === "arrow") return line(e, w); if (t === "text") return textBox(e, w); if (t === "image") return;
  tap(e, w, t);
}
function pan(e) { const b = $("#scroll"), x = e.clientX + b.scrollLeft, y = e.clientY + b.scrollTop; $("#work").classList.add("grabbing"); const end = () => $("#work").classList.remove("grabbing"); start(e, { move: ev => { b.scrollLeft = x - ev.clientX; b.scrollTop = y - ev.clientY; }, up: end, cancel: end }); }

/* 選ぶ・動かす・範囲選択・文字の選択 */
function pick(e, w) {
  const id = e.target.closest?.("[data-id]")?.dataset.id;
  if (id) {
    getSelection().removeAllRanges(); const same = T.sel.pid === w.p.id, had = same && T.sel.ids.has(id);
    if (e.shiftKey) { const n = new Set(same ? T.sel.ids : []); had ? n.delete(id) : n.add(id); select(w.p.id, n); if (had) return; } else if (!had) select(w.p.id, [id]);
    const now = performance.now(), dbl = lastUp.id === id && now - lastUp.t < 400; lastUp = { t: now, id }; const o = w.p.objs.find(x => x.id === id); if (dbl && o.type === "text") { e.preventDefault(); return editText(w.p.id, o); } if (dbl && o.type === "note") return hooks.onNote(); return move(e, w);
  }
  const span = e.target.closest?.(".textLayer span"); if (!e.shiftKey) clearSel(); if (span && e.pointerType !== "touch") return textSel(e, w, null); getSelection().removeAllRanges(); if (e.pointerType === "touch") return pan(e); // 指では、何もない所のドラッグは移動にする
  const x0 = w.vx, y0 = w.vy, base = T.sel.pid === w.p.id ? [...T.sel.ids] : [];
  start(e, { move: ev => { const q = where(ev, w.p.id), r = rectOf(x0, y0, q.vx, q.vy), m = viewMat(w.p); guide = { pid: w.p.id, L: [], rect: r }; T.sel = { pid: w.p.id, ids: new Set([...base, ...w.p.objs.filter(o => hits(r, mapRect(m, objBox(o)))).map(o => o.id)]) }; drawSel(w.p.id); }, up: () => emit("sel"), cancel: () => select(w.p.id, base) });
}
const rectOf = (a, b, c, d) => ({ x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a), h: Math.abs(d - b) });
function move(e, w) {
  const pid = w.p.id, st0 = D.state, objs = w.p.objs.filter(o => T.sel.ids.has(o.id)), m = viewMat(w.p), i = inv(m); if (objs.every(o => o.type === "mark")) return; const b0 = union(objs.filter(o => o.type !== "mark").map(o => mapRect(m, objBox(o)))); let mv = false;
  start(e, {
    move: ev => {
      const q = where(ev, pid); let dx = q.vx - w.vx, dy = q.vy - w.vy; if (!mv) { if (Math.hypot(dx, dy) * scale() < 4) return; mv = dragging = true; }
      if (ev.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0; const sn = snap(w.p, { ...b0, x: b0.x + dx, y: b0.y + dy }, T.sel.ids, ev.altKey); dx += sn.dx; dy += sn.dy; guide = { pid, L: sn.L }; badge = `${r2(b0.x + dx).toFixed(0)}, ${r2(b0.y + dy).toFixed(0)}`;
      live(patchObjs(st0, pid, T.sel.ids, o => moved(o, i[0] * dx + i[2] * dy, i[1] * dx + i[3] * dy))); drawSel(pid);
    }, up: () => { if (mv) commit("移動"); }, cancel: () => { if (mv) revert(); },
  });
}
function resize(e, n) {
  const pid = T.sel.pid, st0 = D.state, o = selObjs()[0], cx = o.x + o.w / 2, cy = o.y + o.h / 2, back = inv(rotAt(o.rot || 0, cx, cy)), fw = rotAt(o.rot || 0, 0, 0), corner = n.length === 2; dragging = true;
  start(e, {
    move: ev => {
      const [lx, ly] = ap(back, ...where(ev, pid).pt); let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h; if (n.includes("w")) x0 = Math.min(lx, x1 - 4); if (n.includes("e")) x1 = Math.max(lx, x0 + 4); if (n.includes("n")) y0 = Math.min(ly, y1 - 4); if (n.includes("s")) y1 = Math.max(ly, y0 + 4);
      let w = x1 - x0, hh = y1 - y0; if (corner && (locksRatio(o) || o.type === "text" || ev.shiftKey)) { const k = Math.max(w / o.w, hh / o.h); w = o.w * k; hh = o.h * k; if (n.includes("w")) x0 = x1 - w; if (n.includes("n")) y0 = y1 - hh; }
      const ncx = x0 + w / 2, ncy = y0 + hh / 2, [wx, wy] = ap(fw, ncx - cx, ncy - cy), at = { x: cx + wx - w / 2, y: cy + wy - hh / 2, w, h: hh };
      let q; if (o.type === "text") q = corner ? { ...o, ...at, size: clamp(r2(o.size * w / o.w), 2, 400) } : { ...o, ...at, h: o.h, y: at.y, auto: false }; else q = { ...o, ...at };
      if (o.type === "text") q = fitText(q); badge = o.type === "text" && corner ? `${q.size} pt` : `${q.w.toFixed(0)} × ${q.h.toFixed(0)}`; live(patchObjs(st0, pid, T.sel.ids, () => q)); drawSel(pid);
    }, up: () => commit("大きさ"), cancel: revert,
  });
}
function rotate(e) {
  const pid = T.sel.pid, st0 = D.state, o = selObjs()[0], cx = o.x + o.w / 2, cy = o.y + o.h / 2; dragging = true;
  start(e, { move: ev => { const w = where(ev, pid), [x, y] = w.pt; let a = Math.atan2(y - cy, x - cx) * 180 / Math.PI + 90, v = norm360(a + w.p.rot); if (ev.shiftKey) v = Math.round(v / 15) * 15; else for (const q of [0, 90, 180, 270, 360]) if (Math.abs(v - q) < 2) v = q; v = norm360(Math.round(v)); badge = `${v > 180 ? v - 360 : v}°`; live(patchObjs(st0, pid, T.sel.ids, x => ({ ...x, rot: norm360(v - w.p.rot) }))); drawSel(pid); }, up: () => commit("回転"), cancel: revert });
}
const snap45 = (x0, y0, x, y) => { const L = Math.hypot(x - x0, y - y0), a = Math.round(Math.atan2(y - y0, x - x0) / (Math.PI / 4)) * Math.PI / 4; return [x0 + Math.cos(a) * L, y0 + Math.sin(a) * L]; };
function endpoint(e, n) { const pid = T.sel.pid, st0 = D.state, o = selObjs()[0]; start(e, { move: ev => { let [x, y] = where(ev, pid).pt; if (ev.shiftKey) [x, y] = n === "p1" ? snap45(o.x2, o.y2, x, y) : snap45(o.x1, o.y1, x, y); live(patchObjs(st0, pid, T.sel.ids, q => n === "p1" ? { ...q, x1: x, y1: y } : { ...q, x2: x, y2: y })); drawSel(pid); }, up: () => commit("線の端"), cancel: revert }); }

/* 文字をなぞる */
function spansOf(v) { const b = v.el.getBoundingClientRect(); return [...v.text.querySelectorAll("span")].filter(x => x.firstChild?.nodeType === 3 && x.textContent.length).map(x => { const r = x.getBoundingClientRect(); return { n: x.firstChild, x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }; }); }
function caret(v, S, ev) {
  const b = v.el.getBoundingClientRect(), x = ev.clientX - b.left, y = ev.clientY - b.top; let best, bd = 1e9; for (const q of S) { const dx = Math.max(q.x - x, 0, x - q.x - q.w), dy = Math.max(q.y - y, 0, y - q.y - q.h), d = dx + dy * 4; if (d < bd) { bd = d; best = q; } } if (!best) return null;
  const tall = best.h > best.w * 1.5 && best.n.length > 1, r = document.createRange(), c = tall ? ev.clientY : ev.clientX; let k = 0, md = 1e9;
  for (let i = 0; i < best.n.length; i++) { r.setStart(best.n, i); r.setEnd(best.n, i + 1); const q = r.getBoundingClientRect(), a = tall ? q.top : q.left, z = tall ? q.bottom : q.right; if (Math.abs(c - a) < md) { md = Math.abs(c - a); k = i; } if (Math.abs(c - z) < md) { md = Math.abs(c - z); k = i + 1; } } return [best.n, k];
}
function textSel(e, w, done) { const S = spansOf(w.v), a = caret(w.v, S, e), g = getSelection(); g.removeAllRanges(); start(e, { move: ev => { const b = caret(w.v, S, ev); if (a && b) g.setBaseAndExtent(...a, ...b); }, up: () => done?.(), cancel: () => g.removeAllRanges() }); }
/** 選んだ文字を、行ごとの四角にまとめる（見た目の座標） */
function selRects(v) {
  const g = getSelection(); if (!g.rangeCount || g.isCollapsed) return []; const R = g.getRangeAt(0), b = v.el.getBoundingClientRect(), z = scale(), out = [];
  for (const n of v.text.querySelectorAll("span")) { const t = n.firstChild; if (t?.nodeType !== 3 || !R.intersectsNode(t)) continue; const r = document.createRange(); r.setStart(t, t === R.startContainer ? R.startOffset : 0); r.setEnd(t, t === R.endContainer ? R.endOffset : t.length); if (r.collapsed || !r.toString().trim()) continue; const q = r.getBoundingClientRect(); if (q.width < .5 || q.height < .5) continue; out.push({ x: (q.left - b.left) / z, y: (q.top - b.top) / z, w: q.width / z, h: q.height / z }); }
  const m = []; for (const r of out) { const l = m.at(-1); if (l) { const ov = Math.min(l.y + l.h, r.y + r.h) - Math.max(l.y, r.y), gap = Math.max(r.x - l.x - l.w, l.x - r.x - r.w); if (ov > Math.min(l.h, r.h) * .6 && gap < Math.max(l.h, r.h) * .8 && r.h < r.w * 3 + l.h) { Object.assign(l, union([l, r])); continue; } } m.push(r); } return m;
}
function mark(e, w) {
  const kind = T.tool, put = rs => { if (!rs.length) return; const i = inv(viewMat(w.p)); commit(TOOLS[kind][0], addObj(D.state, w.p.id, { id: uid(), type: "mark", kind, rects: rs.map(r => mapRect(i, r)), dir: w.p.rot, ...T.sty[kind], at: Date.now() })); };
  if (e.target.closest(".textLayer span")) return textSel(e, w, () => { const r = selRects(w.v); getSelection().removeAllRanges(); put(r); }); const x0 = w.vx, y0 = w.vy; let r;
  start(e, { move: ev => { const q = where(ev, w.p.id); r = rectOf(x0, y0, q.vx, q.vy); guide = { pid: w.p.id, L: [], rect: r }; drawSel(w.p.id); }, up: () => { if (r && r.w > 3 && r.h > 3) put([r]); } });
}

/* 描く */
function ink(e, w) {
  const pid = w.p.id, P = [...w.pt], S = T.sty.ink, g = s("path", { fill: "none", stroke: S.color, "stroke-width": S.width, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: S.op, transform: `matrix(${viewMat(w.p).join(" ")})` }); w.v.ov.append(g);
  const add = ev => { for (const c of ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]) { const [x, y] = where(c, pid).pt, n = P.length; if (Math.hypot(x - P[n - 2], y - P[n - 1]) * scale() > 1.2) P.push(x, y); } g.setAttribute("d", pathStr(strokeD(P))); };
  start(e, { move: add, cancel: () => g.remove(), up: () => {
    g.remove(); const pts = simplify(P, .5 / scale()), pg = pageOf(pid), last = pg.objs.at(-1), now = Date.now(), abs = [pts];
    // 続けて書いた線は、1 つの注釈にまとめる
    const join = last?.type === "ink" && !last.sig && !last.rot && now - last.at < 1200 && last.color === S.color && last.width === S.width && last.op === S.op && last.w === last.bw && last.h === last.bh; if (join) abs.unshift(...last.strokes.map(q => q.map((c, i) => c + (i % 2 ? last.y : last.x))));
    const o = inkObj(abs, { ...S, id: join ? last.id : uid(), at: now }); commit("ペン", mapPage(D.state, pid, p => ({ ...p, objs: [...(join ? p.objs.slice(0, -1) : p.objs), o] })));
  } }); add(e);
}
export function inkObj(abs, rest) { const xs = abs.flatMap(q => q.filter((_, i) => !(i % 2))), ys = abs.flatMap(q => q.filter((_, i) => i % 2)), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x), hh = Math.max(1, Math.max(...ys) - y); return { type: "ink", ...rest, x, y, w, h: hh, bw: w, bh: hh, rot: 0, strokes: abs.map(q => q.map((c, i) => r2(c - (i % 2 ? y : x)))) }; }
export function simplify(p, tol) {
  const n = p.length / 2; if (n < 3) return p; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]];
  while (st.length) { const [a, b] = st.pop(), ax = p[a * 2], ay = p[a * 2 + 1], dx = p[b * 2] - ax, dy = p[b * 2 + 1] - ay, L = Math.hypot(dx, dy) || 1e-9; let m = 0, k = 0; for (let i = a + 1; i < b; i++) { const d = L < 1e-6 ? Math.hypot(p[i * 2] - ax, p[i * 2 + 1] - ay) : Math.abs((p[i * 2] - ax) * dy - (p[i * 2 + 1] - ay) * dx) / L; if (d > m) { m = d; k = i; } } if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); } }
  return p.filter((_, i) => keep[i >> 1]);
}
function erase(e, w) {
  const pid = w.p.id; let hit = false;
  const rub = ev => { const [x, y] = where(ev, pid).pt, R = 7 / scale(); const st = mapPage(D.state, pid, p => { let ch = false; const objs = p.objs.flatMap(o => { if (o.type !== "ink" || o.sig) return [o]; const b = o.rot ? ap(inv(rotAt(o.rot, o.x + o.w / 2, o.y + o.h / 2)), x, y) : [x, y], sx = o.w / o.bw, sy = o.h / o.bh, left = o.strokes.filter(q => { for (let i = 0; i < q.length; i += 2) { const ax = o.x + q[i] * sx, ay = o.y + q[i + 1] * sy, j = Math.min(i + 2, q.length - 2), dx = o.x + q[j] * sx - ax, dy = o.y + q[j + 1] * sy - ay, t = clamp(((b[0] - ax) * dx + (b[1] - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); if (Math.hypot(b[0] - ax - dx * t, b[1] - ay - dy * t) < R + o.width / 2) return false; } return true; }); if (left.length === o.strokes.length) return [o]; ch = hit = true; return left.length ? [{ ...o, strokes: left }] : []; }); return ch ? { ...p, objs } : p; }); if (st.pages[pageIdx(pid)] !== D.state.pages[pageIdx(pid)]) live(st); };
  start(e, { move: rub, up: () => { if (hit) commit("消しゴム"); }, cancel: () => { if (hit) revert(); } }); rub(e);
}
/** 置いたら「選択」に戻し、置いたものを選んでおく */
function place(pid, o, label) { const n = { id: uid(), at: Date.now(), ...o }; setTool("select"); commit(label, addObj(D.state, pid, n)); select(pid, [n.id]); return n; }
export const placeObj = place;
function box_(e, w, mk, label) {
  const pid = w.p.id, st0 = D.state, x0 = w.vx, y0 = w.vy, id = uid(); let o; dragging = true;
  start(e, { move: ev => { const q = where(ev, pid); let x = q.vx, y = q.vy; if (ev.shiftKey) { const k = Math.max(Math.abs(x - x0), Math.abs(y - y0)); x = x0 + Math.sign(x - x0 || 1) * k; y = y0 + Math.sign(y - y0 || 1) * k; } const r = rectOf(x0, y0, x, y); if (r.w < 2 && r.h < 2) return; o = { ...mk(r), id, at: Date.now() }; badge = `${r.w.toFixed(0)} × ${r.h.toFixed(0)}`; live(addObj(st0, pid, o)); T.sel = { pid, ids: new Set([id]) }; drawSel(pid); }, up: () => { if (!o) return; commit(label); setToolKeep(); emit("sel"); }, cancel: () => { T.sel = { pid: null, ids: new Set() }; if (o) revert(); } });
}
function setToolKeep() { const q = T.sel; T.sel = { pid: null, ids: new Set() }; setTool("select"); T.sel = q; }
function line(e, w) {
  const pid = w.p.id, st0 = D.state, [x0, y0] = w.pt, id = uid(), arrow = T.tool === "arrow"; let o;
  start(e, { move: ev => { let [x, y] = where(ev, pid).pt; if (ev.shiftKey) [x, y] = snap45(x0, y0, x, y); if (Math.hypot(x - x0, y - y0) < 2) return; o = { id, type: "line", x1: x0, y1: y0, x2: x, y2: y, arrow, ...T.sty.line, at: Date.now() }; live(addObj(st0, pid, o)); }, up: () => { if (!o) return; commit(TOOLS[arrow ? "arrow" : "line"][0]); T.sel = { pid, ids: new Set([id]) }; setToolKeep(); emit("sel"); }, cancel: () => { if (o) revert(); } });
}
/** 中心が押した所に来るように置く四角。紙からはみ出さないように寄せる */
function around(p, vx, vy, w, h_) { const z = viewSize(p); return fromView(p, { x: clamp(vx - w / 2, 0, Math.max(0, z.w - w)), y: clamp(vy - h_ / 2, 0, Math.max(0, z.h - h_)), w, h: h_ }); }
export const stampSize = o => o.kind === "round" ? [64, 64] : o.kind === "rect" ? [Math.max(64, textW(o.label || "　", 16, "gothic", true) + 26), o.sub ? 42 : 30] : [18, 18];
async function tap(e, w, t) {
  const p = w.p, { vx, vy } = w;
  if (t === "note") { const r = fromView(p, { x: vx - 2, y: vy - NOTE + 2, w: NOTE, h: NOTE }); place(p.id, { type: "note", ...r, note: "", ...T.sty.note }, "付箋"); return hooks.onNote(); }
  if (t === "stamp" || t === "check") { await loadFonts([fontKey("gothic", true)]); const S = T.sty[t]; return place(p.id, { type: "stamp", ...S, ...around(p, vx, vy, ...stampSize(S)) }, TOOLS[t][0]); }
  if (t === "date") { const S = T.sty.text; await loadFonts([fontKey(S.font, S.bold)]); const o = fitText({ type: "text", ...S, bg: null, text: DATE_FORMATS[T.sty.date.fmt](new Date()), auto: true, x: 0, y: 0, w: 1, h: 1 }); return place(p.id, { ...o, ...around(p, vx, vy, o.w, o.h) }, "日付"); }
  if (t === "sign") { if (!T.sign) return hooks.onSign(); placeSign(p, vx, vy); }
}
export function placeSign(p, vx, vy) { const S = T.sign, k = Math.min(160 / S.w, 70 / S.h), r = around(p, vx, vy, S.w * k, S.h * k); return place(p.id, S.strokes ? { type: "ink", sig: true, strokes: S.strokes, bw: S.w, bh: S.h, width: S.width * 1, ...T.sty.sign, ...r } : { type: "image", sig: true, asset: S.asset(), op: 1, ...r }, "署名"); }
/** 画像を今見えている所の中央に置く */
export function placeImage(asset, at) {
  const a = D.assets.get(asset), p = at?.p || D.state.pages[V.cur], z = viewSize(p), k = Math.min(1, z.w * .6 / (a.w * .75), z.h * .6 / (a.h * .75)) * .75, v = viewOf(p.id), b = $("#scroll").getBoundingClientRect(), r = v.el.getBoundingClientRect(), Z = scale();
  const vx = at?.vx ?? clamp((b.left + b.width / 2 - r.left) / Z, 0, z.w), vy = at?.vy ?? clamp((b.top + b.height / 2 - r.top) / Z, 0, z.h); place(p.id, { type: "image", asset, op: T.sty.image.op, ...around(p, vx, vy, a.w * k, a.h * k) }, "画像");
}
export const pointOf = where;

/* ---------- 文字の入力 ---------- */
let ed = null;
function textBox(e, w) { const x0 = w.vx, y0 = w.vy; let r; start(e, { move: ev => { const q = where(ev, w.p.id); r = rectOf(x0, y0, q.vx, q.vy); guide = { pid: w.p.id, L: [], rect: r }; drawSel(w.p.id); }, up: () => { const S = T.sty.text, lh = S.size * S.lh, wide = r && r.w > 12; const v = wide ? { x: r.x, y: r.y, w: r.w, h: lh } : { x: x0, y: y0 - lh / 2, w: 1, h: lh }; setTimeout(() => editText(w.p.id, { id: uid(), at: Date.now(), type: "text", text: "", ...S, ...fromView(w.p, v), auto: !wide }, true)); } }); }
export async function editText(pid, o, fresh) {
  endText(); await loadFonts([fontKey(o.font, o.bold)]); const v = viewOf(pid); if (!v) return; const ta = h("textarea", { class: "ted", spellcheck: "false", "aria-label": "テキスト", value: o.text });
  ed = { pid, o: fitText(o), ta, fresh, v }; V.editing = o.id; if (!fresh) select(pid, [o.id]); repaint(pid); v.el.append(ta); placeEd(); ta.focus({ preventScroll: true }); if (fresh) emit("sel"); else ta.select();
  ta.addEventListener("input", () => { ed.o = fitText({ ...ed.o, text: ta.value }); placeEd(); }); ta.addEventListener("keydown", ev => { ev.stopPropagation(); if ((ev.key === "Escape" && !ev.isComposing) || (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey))) { ev.preventDefault(); endText(); if (T.tool === "text") setTool("select"); } });
  ta.addEventListener("blur", () => setTimeout(() => { if (ed?.ta === ta && !document.activeElement?.closest?.(".panel,.pop")) { endText(); if (T.tool === "text") setTool("select"); } }));
}
function placeEd() {
  const { o, ta, pid } = ed, p = pageOf(pid), z = scale(), [cx, cy] = ap(viewMat(p), o.x + o.w / 2, o.y + o.h / 2), w = o.w + (o.auto ? o.size : 0), off = o.auto ? (o.align === "center" ? -.5 : o.align === "right" ? -1 : 0) * o.size : 0;
  Object.assign(ta.style, { width: w * z + "px", height: o.h * z + "px", left: (cx - o.w / 2 + off) * z + "px", top: (cy - o.h / 2) * z + "px", transformOrigin: `${(o.w / 2 - off) * z}px 50%`, transform: `rotate(${norm360((o.rot || 0) + p.rot)}deg)`, fontFamily: `"${FONTS[o.font].css}"`, fontWeight: o.bold ? 700 : 400, fontSize: o.size * z + "px", lineHeight: o.size * o.lh * z + "px", textAlign: o.align, color: o.color, background: o.bg || "transparent", whiteSpace: o.auto ? "pre" : "pre-wrap" });
}
/** 入力中の文字の見た目を変える（右のパネルから） */
export function patchEd(patch) { if (!ed) return false; ed.o = { ...ed.o, ...patch }; loadFonts([fontKey(ed.o.font, ed.o.bold)]).then(() => { if (ed) { ed.o = fitText(ed.o); placeEd(); } }); return true; }
export const editingObj = () => ed?.o;
export function endText() {
  if (!ed) return; const { pid, o, ta, fresh } = ed; ed = null; V.editing = null; ta.remove(); const old = pageOf(pid)?.objs.find(x => x.id === o.id); if (!pageOf(pid)) return;
  if (!o.text.trim()) { if (old) { clearSel(); commit("テキストを削除", dropObjs(D.state, pid, new Set([o.id]))); } else emit("sel"); } else if (fresh) { commit("テキスト", addObj(D.state, pid, o)); select(pid, [o.id]); } else if (JSON.stringify(old) !== JSON.stringify(o)) commit("テキストの変更", patchObjs(D.state, pid, new Set([o.id]), () => o)); repaint(pid); if (T.sel.pid) drawSel();
}
