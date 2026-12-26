// 選別：写真を大きく見て、キーで素早く分ける
import { $, h, icon, clamp } from "./util.js";
import { chips, select } from "./ui.js";
import { S, change, photosInOrder, photoOf, used, redraw } from "./state.js";
import { RATE } from "./model.js";
import { dimsOf, hashOf } from "./geom.js";
import { ls, getBlob } from "./store.js";
import { urlOf } from "./thumbs.js";
import { syncCells, empty, RICON } from "./photos.js";

let filter = "all", grid = false, auto = ls.get("next", true), anchor = null, big = null, shown = "", seq = 0; const pick = new Set();
const FILT = [["all", "すべて"], ["0", "未選別"], ["1", "採用"], ["2", "保留"], ["3", "不採用"], ["new", "未使用"]];
const ok = (p, f = filter) => f === "all" || (f === "new" ? !used().get(p.id) : p.rate === +f);
export const list = () => photosInOrder().filter(p => ok(p));
export const isGrid = () => grid;
export const current = () => photoOf(S.photo);
/** 今の写真が絞り込みから外れたら、近い写真に移る */
function settle() { const L = list(); if (!L.length) { S.photo = null; return L; } if (!L.some(p => p.id === S.photo)) { const all = photosInOrder(), i = all.findIndex(p => p.id === S.photo); S.photo = (all.slice(Math.max(0, i)).find(p => ok(p)) || L.at(-1)).id; } return L; }
export function go(d) { const L = list(), i = L.findIndex(p => p.id === S.photo), q = L[clamp(i + d, 0, L.length - 1)]; if (q && q.id !== S.photo) { S.photo = q.id; unzoom(); redraw(); } }
export function rate(r) {
  const all = grid && pick.size ? pick : new Set(S.photo ? [S.photo] : []); if (!all.size) return; const ps = [...all].map(photoOf).filter(Boolean), off = ps.every(p => p.rate === r), v = off ? 0 : r;
  const L = list(), i = L.findIndex(p => p.id === S.photo), next = L[i + 1]?.id; change({ ...S.book, photos: S.book.photos.map(p => all.has(p.id) ? { ...p, rate: v } : p) }, ps.length > 1 ? `${ps.length} 枚を${RATE[v]}` : RATE[v]);
  if (!grid && auto && !off && next) { S.photo = next; unzoom(); }
}
export function turnPhoto(ids) { const s = new Set(ids); change({ ...S.book, photos: S.book.photos.map(p => s.has(p.id) ? { ...p, turn: (p.turn + 90) % 360 } : p) }, "写真を回転"); }
export const picked = () => grid && pick.size ? [...pick] : S.photo ? [S.photo] : [];
export function setGrid(v) { grid = v; pick.clear(); if (S.photo) pick.add(S.photo); redraw(); }
export function selectAll() { if (!grid) setGrid(true); for (const p of list()) pick.add(p.id); redraw(); }

/* ---------- 大きな写真 ---------- */
export function unzoom() { if (big) { URL.revokeObjectURL(big.url); big = null; } }
export async function zoom(px, py) {
  if (big) { unzoom(); draw(true); return; } const p = current(); if (!p) return; const st = $("#stage"), r = st.getBoundingClientRect(), d = dimsOf(p), fit = Math.min((r.width - 28) / d.w, (r.height - 28) / d.h), b = await getBlob(hashOf(p)); if (!b || S.photo !== p.id) return;
  /* 押した所が動かないように、100% の表示をずらす */
  const s = Math.max(1 / devicePixelRatio, fit), ux = px == null ? 0 : px - r.left - r.width / 2, uy = py == null ? 0 : py - r.top - r.height / 2; big = { url: URL.createObjectURL(b), s, x: ux - ux / fit * s, y: uy - uy / fit * s }; draw(true);
}
async function draw(force) {
  const st = $("#stage"), p = current(), id = p ? `${p.id}|${hashOf(p)}|${p.turn}|${big?.url || ""}` : ""; if (!p) { st.replaceChildren(); shown = ""; st.classList.remove("big"); return; }
  let img = st.querySelector("img"); if (id !== shown || force) {
    shown = id; const my = ++seq, src = big ? big.url : await urlOf(hashOf(p), "m"); if (my !== seq) return; const im = h("img", { alt: p.name, src }); try { await im.decode(); } catch { /* 読めない写真 */ } if (my !== seq) return; if (img) img.replaceWith(im); else st.append(im); img = im;
  }
  if (!img) return; const r = st.getBoundingClientRect(), d = dimsOf(p), s = big ? big.s : Math.min((r.width - 28) / d.w, (r.height - 28) / d.h), t = p.turn % 180;
  if (big) { const mx = Math.max(0, (d.w * s - r.width) / 2 + 40), my = Math.max(0, (d.h * s - r.height) / 2 + 40); big.x = clamp(big.x, -mx, mx); big.y = clamp(big.y, -my, my); }
  img.style.width = (t ? d.h : d.w) * s + "px"; img.style.height = (t ? d.w : d.h) * s + "px"; img.style.transform = `translate(-50%,-50%) translate(${big?.x || 0}px,${big?.y || 0}px) rotate(${p.turn}deg)`; st.classList.toggle("big", !!big);
  let b = st.querySelector(".st"); if (!b) st.append(b = h("span", { class: "st", role: "status" })); b.innerHTML = icon(RICON[p.rate]); b.append(RATE[p.rate] + (used().get(p.id) ? "・使用中" : ""));
}

export function init(addPhotos) {
  const st = $("#stage"); let dn = null;
  st.addEventListener("pointerdown", e => { if (e.button) return; dn = { x: e.clientX, y: e.clientY, bx: big?.x, by: big?.y, mv: false, touch: e.pointerType === "touch" }; st.setPointerCapture(e.pointerId); });
  st.addEventListener("pointermove", e => { if (!dn) return; const dx = e.clientX - dn.x, dy = e.clientY - dn.y; if (Math.hypot(dx, dy) > 4) dn.mv = true; if (dn.mv && big) { st.classList.add("drag"); big.x = dn.bx + dx; big.y = dn.by + dy; draw(); } });
  st.addEventListener("pointerup", e => { if (!dn) return; const dx = e.clientX - dn.x, q = dn; dn = null; st.classList.remove("drag"); if (!q.mv) zoom(e.clientX, e.clientY); else if (!big && q.touch && Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); }); st.addEventListener("pointercancel", () => { dn = null; });
  st.addEventListener("wheel", e => { if (!big) { if (Math.abs(e.deltaY) > 10) { e.preventDefault(); wheel(e.deltaY); } return; } e.preventDefault(); big.x -= e.deltaX; big.y -= e.deltaY; draw(); }, { passive: false }); let wt = 0; const wheel = d => { const n = Date.now(); if (n - wt < 140) return; wt = n; go(d > 0 ? 1 : -1); };
  $("#film").addEventListener("click", e => { const c = e.target.closest(".ph"); if (c) { S.photo = c.dataset.id; unzoom(); redraw(); $("#stage").focus({ preventScroll: true }); } });
  $("#film").addEventListener("wheel", e => { if (!e.deltaX) { e.preventDefault(); $("#film").scrollLeft += e.deltaY; } }, { passive: false });
  $("#cgrid").addEventListener("click", e => {
    const c = e.target.closest(".ph"); if (!c) return; const id = c.dataset.id, L = list().map(p => p.id);
    if (e.shiftKey && anchor) { const [a, b] = [L.indexOf(anchor), L.indexOf(id)].sort((x, y) => x - y); if (!(e.ctrlKey || e.metaKey)) pick.clear(); for (const x of L.slice(Math.max(0, a), b + 1)) pick.add(x); } else { if (e.ctrlKey || e.metaKey) { if (pick.has(id)) pick.delete(id); else pick.add(id); } else { pick.clear(); pick.add(id); } anchor = id; } S.photo = id; redraw();
  }); $("#cgrid").addEventListener("dblclick", e => { if (e.target.closest(".ph")) setGrid(false); });
  const R = $("#rates"); for (const [r, l] of [[3, "不採用"], [2, "保留"], [1, "採用"]]) R.append(h("button", { class: "btn", type: "button", "data-r": r, onclick: () => rate(r) }, h("span", { html: icon(RICON[r]) }), l));
  addCb = addPhotos; new ResizeObserver(() => { if (S.view === "cull" && S.book) draw(); }).observe(st);
}
let addCb = () => { };

/** 帯：絞り込み・並び・一覧 */
export function bar() {
  const n = f => S.book.photos.filter(p => ok(p, f)).length, c = chips({ opts: FILT, get: () => filter, set: v => { filter = v; pick.clear(); unzoom(); redraw(); } }), so = select({ label: "", opts: [["at", "撮影日時の順"], ["at-", "撮影日時の逆"], ["name", "名前の順"], ["name-", "名前の逆"], ["in", "読み込んだ順"], ["in-", "読み込んだ逆"]], get: () => S.book.sort.by + (S.book.sort.desc ? "-" : ""), set: v => change({ ...S.book, sort: { by: v.replace("-", ""), desc: v.endsWith("-") } }, "写真の並び") });
  so.el.firstChild.remove(); so.el.setAttribute("aria-label", "並び"); const tg = h("div", { class: "chips" }, h("button", { class: "chip", type: "button", onclick: () => setGrid(!grid) }, "一覧"), h("button", { class: "chip", type: "button", title: "分けると、次の写真へ進む", onclick: () => { auto = !auto; ls.set("next", auto); refresh(); } }, "自動で次へ"));
  const refresh = () => { c.refresh(); so.refresh(); [...c.el.children].forEach((b, i) => { const s = b.querySelector("span") || b.appendChild(h("span")); s.textContent = n(FILT[i][0]); }); tg.children[0].setAttribute("aria-pressed", String(grid)); tg.children[1].setAttribute("aria-pressed", String(auto)); }; refresh(); return { els: [c.el, so.el, tg], refresh };
}
export function render() {
  const L = settle(), none = !S.book.photos.length; $("#cull").classList.toggle("grid", grid);
  const say = () => none ? [h("p", {}, "まだ写真がありません。", h("br"), "ここに写真かフォルダを落とすか、", h("br"), "「読み込む」から選んでください。"), h("button", { class: "btn", type: "button", style: "margin-top:14px", onclick: () => addCb() }, "読み込む")] : [h("p", {}, "この絞り込みに当てはまる写真はありません。")];
  if (grid) { for (const id of [...pick]) if (!photoOf(id)) pick.delete(id); syncCells($("#cgrid"), L, (c, p) => { c.setAttribute("aria-selected", String(pick.has(p.id))); c.removeAttribute("aria-current"); }); $("#cgrid>.empty")?.remove(); if (!L.length) empty($("#cgrid"), ...say()); return; }
  syncCells($("#film"), L, (c, p) => { const on = p.id === S.photo; if (on && c.getAttribute("aria-current") !== "true") requestAnimationFrame(() => c.scrollIntoView({ block: "nearest", inline: "center" })); c.setAttribute("aria-current", String(on)); });
  $("#stage>.empty")?.remove(); draw(); if (!L.length) { $("#stage").replaceChildren(); $("#stage").append(h("div", { class: "empty", style: "position:absolute;inset:0;display:grid;place-content:center;cursor:default" }, say())); } const p = current(); for (const b of $("#rates").children) { b.setAttribute("aria-pressed", String(p?.rate === +b.dataset.r)); b.disabled = !p; }
}
