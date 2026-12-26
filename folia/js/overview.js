// 全体：全ページを見開きの形で並べ、順番を入れ替える
import { $, $$, h, clamp } from "./util.js";
import { S, change, spreads, slots, layout, redraw } from "./state.js";
import { newPage, uid } from "./model.js";
import { nosLabel, hashOf } from "./geom.js";
import { paint } from "./draw.js";
import { face } from "./faces.js";
import { bmOf, bestOf } from "./thumbs.js";
import { ls } from "./store.js";

let pw = ls.get("pw", 150), anchor = null, warn = new Map(), open = () => { }, edit = () => true, acts = {}; const seen = new Set();
export const size = () => pw; export const setSize = v => { pw = clamp(v, 90, 360); ls.set("pw", pw); redraw(); };
export const setWarn = m => { warn = m; if (S.view === "over" && S.book) redraw("view"); };
export const pickedPages = () => S.book.pages.filter(p => S.pages.has(p.id));
const io = new IntersectionObserver(L => { for (const e of L) { if (e.isIntersecting) { seen.add(e.target); draw(e.target); } else seen.delete(e.target); } }, { root: null, rootMargin: "200px" });

function draw(c) {
  const s = c._slot; if (!s || !c.isConnected) return; const L = layout(s), dpr = devicePixelRatio || 1, w = Math.round(pw * s.page.span * dpr), H = Math.round(w / L.W * L.H), big = pw * dpr > 330; if (c._l === L && c.width === w && !c._wait) return; c._l = L; c.width = w; c.height = H; c._wait = false;
  const x = c.getContext("2d"), k = w / L.W; x.setTransform(k, 0, 0, k, 0, 0); x.imageSmoothingQuality = "high"; const again = () => { c._wait = true; if (seen.has(c)) requestAnimationFrame(() => draw(c)); };
  paint(x, L.ops, face, p => { const b = big ? bestOf(hashOf(p), "m", again) : bmOf(hashOf(p), "s", again); return b && { src: b }; }); if (L.wait.length) c._wait = true;
  for (const q of L.items) if (q.it.type === "photo" && !q.view) { x.fillStyle = "#d8dbe0"; x.fillRect(q.rect.x, q.rect.y, q.rect.w, q.rect.h); }
}
export function render() {
  const box = $("#over"); box.style.setProperty("--pw", pw + "px"); box.style.setProperty("--pa", `${S.book.size.w}/${S.book.size.h}`); box.style.setProperty("--pan", S.book.size.w / S.book.size.h);
  if (!S.book.pages.length) { box.replaceChildren(h("div", { class: "empty" }, S.book.photos.length ? h("p", {}, "まだページがありません。写真の縦横と枚数から、最初の並びを作れます。") : h("p", {}, "まだページがありません。先に写真を読み込んでください。"), edit() && h("div", { class: "row" }, S.book.photos.length ? h("button", { class: "btn", type: "button", onclick: acts.auto }, "自動で並べる…") : h("button", { class: "btn", type: "button", onclick: acts.add }, "写真を読み込む"), h("button", { class: "btn", type: "button", onclick: acts.blank }, "白ページを足す")))); return; }
  let grid = box.querySelector(".osp"); if (!grid) box.replaceChildren(h("p", { class: "pconly" }, "ページの編集はパソコンで開いてください。押すと、大きく見られます。"), grid = h("div", { class: "osp", role: "listbox", "aria-label": "ページの一覧", "aria-multiselectable": "true" })); grid.classList.toggle("rtl", S.book.bind === "right"); const L = spreads();
  while (grid.children.length > L.length) grid.lastChild.remove(); while (grid.children.length < L.length) grid.append(h("div", { class: "sp2" }));
  L.forEach((sp, i) => {
    const row = grid.children[i], want = [sp.wide && ["wide", sp.wide], sp.L && ["L", sp.L], sp.R && ["R", sp.R]].filter(Boolean), old = new Map([...row.children].map(c => [c.dataset.page, c])); const els = want.map(([side, s]) => {
      let e = old.get(s.page.id); if (!e) { const c = h("canvas"); e = h("div", { class: "pg", role: "option", "data-page": s.page.id, tabindex: "-1" }, c, h("span", { class: "n" })); } const c = e.firstChild; c._slot = s; e.className = `pg ${side}${s.auto ? " auto" : ""}`;
      e.setAttribute("aria-selected", String(S.pages.has(s.page.id))); const n = warn.get(s.page.id) || 0, t = nosLabel(s.page.span === 2 ? [s.no, s.no + 1] : [s.no]), nm = e.lastChild, key = `${t}|${s.auto}|${n}`; if (nm.dataset.k !== key) { nm.dataset.k = key; nm.replaceChildren(t, ...(s.auto ? [h("small", {}, "調整の白ページ")] : []), ...(n && !s.auto ? [h("span", { class: "wn", title: `${n} 件の注意`, "aria-label": `${n} 件の注意` }, n)] : [])); } e.setAttribute("aria-label", `${t} ページ`); return e;
    }); if (els.length !== row.children.length || els.some((e, j) => row.children[j] !== e)) row.replaceChildren(...els); for (const e of els) { io.observe(e.firstChild); if (seen.has(e.firstChild)) draw(e.firstChild); }
  });
}
export function select(ids, a) { S.pages = new Set(ids); if (a) anchor = a; redraw("sel"); }
export const reveal = id => $(`#over [data-page="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" });

/* ---------- ページの操作 ---------- */
export function move(ids, before) { // before の前へ。null なら末尾
  const s = new Set(ids), L = S.book.pages, mv = L.filter(p => s.has(p.id)); let rest = L.filter(p => !s.has(p.id)), at; if (before == null) at = rest.length; else { let i = L.findIndex(p => p.id === before); while (i < L.length && s.has(L[i].id)) i++; at = i >= L.length ? rest.length : rest.indexOf(L[i]); }
  const pages = [...rest.slice(0, at), ...mv, ...rest.slice(at)]; if (pages.every((p, i) => p === L[i])) return; change({ ...S.book, pages }, mv.length > 1 ? `${mv.length} ページを移動` : "ページを移動");
}
export function shift(d) { const L = S.book.pages, I = L.map((p, i) => S.pages.has(p.id) ? i : -1).filter(i => i >= 0); if (!I.length) return; const to = d < 0 ? I[0] - 1 : I.at(-1) + 2; if (to < 0 || to > L.length) return; move([...S.pages], L[to]?.id ?? null); reveal([...S.pages][0]); }
export function addBlank(after) { const L = S.book.pages, p = newPage(10), i = after ? L.findIndex(q => q.id === after) + 1 : L.length; change({ ...S.book, pages: [...L.slice(0, i), p, ...L.slice(i)] }, "白ページを追加"); return p.id; }
export function copy(ids) { const s = new Set(ids), out = [], made = []; for (const p of S.book.pages) { out.push(p); if (s.has(p.id)) { const m = new Map(p.items.map(i => [i.id, uid()])), q = { ...p, id: uid(), items: p.items.map(i => ({ ...i, id: m.get(i.id), ...(i.for ? { for: m.get(i.for) || null } : {}) })) }; out.push(q); made.push(q.id); } } change({ ...S.book, pages: out }, "ページを複製"); return made; }
export function del(ids) { const s = new Set(ids), n = S.book.pages.filter(p => s.has(p.id)).length; if (!n) return; change({ ...S.book, pages: S.book.pages.filter(p => !s.has(p.id)) }, n > 1 ? `${n} ページを削除` : "ページを削除"); S.pages = new Set(); }
export function arrow(k, shift) { const L = S.book.pages.map(p => p.id); if (!L.length) return; const cur = L.indexOf([...S.pages].at(-1) ?? ""), r = S.book.bind === "right", per = Math.max(1, Math.floor(($("#over").clientWidth - 24) / (pw * 2 + 24))) * 2, d = { ArrowRight: r ? -1 : 1, ArrowLeft: r ? 1 : -1, ArrowDown: per, ArrowUp: -per }[k], to = L[cur < 0 ? 0 : clamp(cur + d, 0, L.length - 1)]; if (shift) S.pages.add(to); else { S.pages = new Set([to]); anchor = to; } redraw("sel"); reveal(to); }

export function init(o) {
  ({ open, edit, acts } = o); const box = $("#over"); let d = null;
  const at = (x, y) => { let best = null, bd = 1e9; for (const e of $$(".pg", box)) { const r = e.getBoundingClientRect(), dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom), q = dx + dy * 3; if (q < bd) { bd = q; best = [e, x > r.left + r.width / 2]; } } return best; }, clean = () => $$(".pg.before,.pg.after", box).forEach(e => e.classList.remove("before", "after"));
  box.addEventListener("pointerdown", e => {
    const p = e.target.closest(".pg"); if (e.button) return; if (!p) { if (e.target.closest("button")) return; if (S.pages.size) select([]); return; } const id = p.dataset.page, sl = slots().find(s => s.page.id === id); if (!sl || sl.auto) return; if (!edit()) { d = null; return; } const L = S.book.pages.map(q => q.id);
    if (e.shiftKey && anchor && L.includes(anchor)) { const [a, b] = [L.indexOf(anchor), L.indexOf(id)].sort((x, y) => x - y); select([...(e.ctrlKey ? S.pages : []), ...L.slice(a, b + 1)]); return; } if (e.ctrlKey || e.metaKey) { const s = new Set(S.pages); if (s.has(id)) s.delete(id); else s.add(id); select(s, id); return; }
    const was = S.pages.has(id); if (!was) select([id], id); d = { id, x: e.clientX, y: e.clientY, p: e.pointerId, was, touch: e.pointerType === "touch" };
  });
  addEventListener("pointermove", e => { if (!d || e.pointerId !== d.p || d.touch) return; if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return; d.on = true; box.classList.add("dragging"); box.setPointerCapture(e.pointerId); } const r = box.getBoundingClientRect(); if (e.clientY < r.top + 40) box.scrollTop -= 14; else if (e.clientY > r.bottom - 40) box.scrollTop += 14; clean(); const q = at(e.clientX, e.clientY); if (!q) return; const after = q[1] !== (S.book.bind === "right"); q[0].classList.add(after ? "after" : "before"); d.to = [q[0].dataset.page, after]; });
  const end = no => { if (!d) return; const q = d; d = null; clean(); box.classList.remove("dragging"); if (!q.on) { if (q.was && !no) select([q.id], q.id); return; } if (no || !q.to) return; const L = S.book.pages, real = q.to[0].replace(/^auto:/, ""), i = L.findIndex(p => p.id === real), auto = q.to[0] !== real; move([...S.pages], q.to[1] && !auto ? L[i + 1]?.id ?? null : real); };
  addEventListener("pointerup", () => end()); addEventListener("pointercancel", () => end(true)); addEventListener("keydown", e => { if (e.key === "Escape" && d?.on) { e.stopPropagation(); end(true); } }, true);
  box.addEventListener("dblclick", e => { const p = e.target.closest(".pg"); if (p && !p.dataset.page.startsWith("auto:")) open(p.dataset.page); }); box.addEventListener("click", e => { const p = e.target.closest(".pg"); if (p && !edit()) open(p.dataset.page); });
}
