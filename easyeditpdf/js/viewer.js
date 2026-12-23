// ページの表示、サムネイル、ページ一覧
import { $, $$, h, s, clamp } from "./util.js";
import { D, on, emit, srcPage, commit, assetUrl, pageIdx } from "./doc.js";
import { drawPage, isCancel, TextLayer } from "./pdf.js";
import { viewSize } from "./geom.js";
import { overlay } from "./prims.js";
import { ls } from "./store.js";

export const V = { zoom: 1, fit: "width", single: ls.get("single", false), cur: 0, sel: new Set(), anchor: null, editing: null };
const PT = 96 / 72; // 100% で 1pt = 1/72 インチ
export const scale = () => V.zoom * PT;
let box, wrap, io; const views = new Map(); // ページの id → 表示

export function initViewer() {
  box = $("#scroll"); wrap = $("#pages");
  io = new IntersectionObserver(es => { for (const e of es) { const v = e.target.pv; v.near = e.isIntersecting; if (v.near) queue(v); else drop(v); } }, { root: box, rootMargin: "700px 0px" });
  box.addEventListener("scroll", () => { if (!V.single) track(); }, { passive: true });
  box.addEventListener("wheel", e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom(V.zoom * Math.exp(-clamp(e.deltaY, -60, 60) * .008), e.clientX, e.clientY); }, { passive: false });
  new ResizeObserver(() => { if (D.state && V.fit && box.clientWidth) applyFit(); }).observe(box);
  on("change", sync); pinch();
}

/* ---------- ページの骨組み ---------- */
function makeView(p) {
  const el = h("div", { class: "page" }), hl = s("svg", { class: "hl" }), ov = s("svg", { class: "ov" }), sel = s("svg", { class: "selv" }), text = h("div", { class: "textLayer" });
  el.append(hl, text, ov, sel); const v = { id: p.id, el, hl, ov, sel, text, near: false, key: "", tkey: "", st: null }; el.pv = v; io.observe(el); return v;
}
const decoKey = i => D.state.deco.num.on || D.state.deco.hf.on ? i + "/" + D.state.pages.length + "/" + D.state.name : "";
/** 状態と画面を合わせる。変わったページだけ描き直す */
export function sync() {
  const st = D.state; if (!st) return;
  const ids = new Set(st.pages.map(p => p.id));
  for (const [id, v] of views) if (!ids.has(id)) { io.unobserve(v.el); v.task?.cancel(); v.el.remove(); views.delete(id); }
  st.pages.forEach((p, i) => {
    let v = views.get(p.id); if (!v) views.set(p.id, v = makeView(p));
    if (wrap.children[i] !== v.el) wrap.insertBefore(v.el, wrap.children[i] || null);
    const z = viewSize(p); if (v.w !== z.w || v.h !== z.h) { v.w = z.w; v.h = z.h; v.el.style.setProperty("--w", z.w); v.el.style.setProperty("--h", z.h); }
    v.el.setAttribute("aria-label", `${i + 1} ページ`); const dk = decoKey(i);
    if (v.p !== p || v.deco !== st.deco || v.dk !== dk) { v.p = p; v.deco = st.deco; v.dk = dk; v.stale = true; if (v.near) { paint(v); queue(v); } }
  });
  for (const id of V.sel) if (!ids.has(id)) V.sel.delete(id);
  V.cur = clamp(V.cur, 0, st.pages.length - 1); showSingle(); emit("cur");
}
export function resetViewer() { for (const v of views.values()) { io.unobserve(v.el); v.task?.cancel(); } views.clear(); wrap.replaceChildren(); V.sel.clear(); V.cur = 0; V.anchor = null; V.editing = null; box.scrollTop = 0; }
export const viewOf = id => views.get(id);
export const repaint = id => { const v = views.get(id); if (v) { v.stale = true; if (v.near) paint(v); } };
export function repaintAll() { for (const v of views.values()) { v.stale = true; if (v.near) paint(v); } }
function paint(v) { const i = pageIdx(v.id); if (i < 0) return; v.stale = false; overlay(D.state, i, v.hl, v.ov, assetUrl, V.editing); emit("painted", v); }

/* ---------- 描く：近いページから 1 枚ずつ ---------- */
let running = false;
const wantKey = v => { const p = v.p; return `${p.src}|${p.index}|${p.rot}|${Math.round(scale() * Math.min(devicePixelRatio || 1, 2.5) * 1000)}`; };
function queue(v) { if (v.stale) paint(v); if (!running) pump(); }
function drop(v) { v.task?.cancel(); if (v.canvas) { v.canvas.width = 0; v.canvas.remove(); v.canvas = null; v.key = ""; } v.tl?.cancel(); v.tl = null; v.text.replaceChildren(); v.tkey = ""; v.hl.replaceChildren(); v.ov.replaceChildren(); v.stale = true; }
async function pump() {
  running = true;
  try {
    for (;;) {
      const L = [...views.values()].filter(v => v.near && v.p.src && v.key !== wantKey(v) && v.fail !== wantKey(v)); if (!L.length) break;
      L.sort((a, b) => Math.abs(pageIdx(a.id) - V.cur) - Math.abs(pageIdx(b.id) - V.cur)); await render(L[0]);
    }
  } finally { running = false; }
}
async function render(v) {
  const key = wantKey(v), p = v.p;
  try {
    const pg = await srcPage(p); if (!v.near) return;
    v.task = drawPage(pg, p.rot, scale() * Math.min(devicePixelRatio || 1, 2.5)); const c = await v.task.promise; v.task = null;
    if (!v.near || !D.state) return; if (v.canvas) { v.canvas.width = 0; v.canvas.remove(); } v.canvas = c; v.key = key; v.el.prepend(c);
    const tk = `${p.src}|${p.index}|${p.rot}`;
    if (v.tkey !== tk) { v.tkey = tk; v.tl?.cancel(); v.text.replaceChildren(); const tc = await pg.getTextContent(); v.text.lang = tc.lang || ""; /* pdf.js が幅を測るときと同じ言語・書体にする */ v.tl = new TextLayer({ textContentSource: tc, container: v.text, viewport: pg.getViewport({ scale: 1, rotation: p.rot }) }); await v.tl.render(); }
  } catch (e) { v.task = null; if (!isCancel(e) && e?.name !== "AbortException") { console.warn(e); v.fail = key; } }
}

/* ---------- 倍率 ---------- */
let zt = 0;
export function setZoom(z, cx, cy, fit = null) {
  z = clamp(z, .1, 8); V.fit = fit; const r = box.getBoundingClientRect(); cx ??= r.left + r.width / 2; cy ??= r.top + r.height / 2;
  // カーソルの下にあるページの位置を覚えておき、倍率を変えたあとに同じ所へ戻す
  const el = document.elementsFromPoint(cx, cy).find(e => e.classList?.contains("page")) || views.get(D.state?.pages[V.cur]?.id)?.el, a = el?.getBoundingClientRect(), fx = a && (cx - a.left) / a.width, fy = a && (cy - a.top) / a.height;
  V.zoom = z; wrap.style.setProperty("--z", scale()); emit("zoom");
  if (el) { const b = el.getBoundingClientRect(); box.scrollLeft += b.left + fx * b.width - cx; box.scrollTop += b.top + fy * b.height - cy; }
  clearTimeout(zt); zt = setTimeout(() => { for (const v of views.values()) if (v.near) { v.task?.cancel(); queue(v); } }, 150);
}
export function applyFit(f = V.fit) {
  const p = D.state?.pages[V.cur]; if (!p) return; const z = viewSize(p), pad = innerWidth <= 720 ? 20 : 48, w = (box.clientWidth - pad) / (z.w * PT), hh = (box.clientHeight - pad) / (z.h * PT);
  setZoom(f === "page" ? Math.min(w, hh) : Math.min(w, f === "width" && V.fit === "width" ? 1.6 : 8), undefined, undefined, f); centerX();
}
/** 今のページを左右の中央に置く。大きいページが混ざると、全体の幅が広がってずれるため */
function centerX() { const v = views.get(D.state.pages[V.cur]?.id); if (!v) return; const a = v.el.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.width <= box.clientWidth) box.scrollLeft += a.left + a.width / 2 - b.left - box.clientWidth / 2; }
function pinch() {
  const pts = new Map(); let d0 = 0, z0 = 1, mid;
  const m = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  box.addEventListener("pointerdown", e => { if (e.pointerType !== "touch") return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { const q = m(); d0 = q.d; z0 = V.zoom; mid = q; V.pinch = true; emit("pinch"); } }, true);
  addEventListener("pointermove", e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { const q = m(); box.scrollLeft -= q.x - mid.x; box.scrollTop -= q.y - mid.y; mid = q; if (Math.abs(q.d / d0 - 1) > .02) setZoom(z0 * q.d / d0, q.x, q.y); } }, true);
  const up = e => { pts.delete(e.pointerId); if (!pts.size) V.pinch = false; }; addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
}

/* ---------- 今のページ ---------- */
function track() {
  if (!D.state) return; const y = box.getBoundingClientRect().top + box.clientHeight * .4; let lo = 0, hi = D.state.pages.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (views.get(D.state.pages[m].id).el.getBoundingClientRect().bottom < y) lo = m + 1; else hi = m; }
  if (lo !== V.cur) { V.cur = lo; emit("cur"); }
}
function showSingle() { wrap.classList.toggle("single", V.single); if (V.single) D.state.pages.forEach((p, i) => views.get(p.id).el.classList.toggle("on", i === V.cur)); }
export function goPage(i, y) {
  if (!D.state) return; i = clamp(i, 0, D.state.pages.length - 1); V.cur = i; showSingle(); const v = views.get(D.state.pages[i].id); if (!v) return;
  const a = v.el.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollTop += a.top - b.top - 16 + (y != null ? Math.max(0, y * scale() - b.height / 3) : 0); centerX(); emit("cur");
}
export function setSingle(on) { V.single = on; ls.set("single", on); const i = V.cur; showSingle(); goPage(i); emit("cur"); }

/* ---------- ページの選択 ---------- */
export function pickPage(i, e = {}) {
  const P = D.state.pages, id = P[i].id;
  if (e.shiftKey && V.anchor != null && pageIdx(V.anchor) >= 0) { const a = pageIdx(V.anchor); V.sel = new Set(P.slice(Math.min(a, i), Math.max(a, i) + 1).map(p => p.id)); }
  else if (e.ctrlKey || e.metaKey) { V.sel.has(id) ? V.sel.delete(id) : V.sel.add(id); V.anchor = id; } else { V.sel = new Set([id]); V.anchor = id; }
  emit("pagesel");
}
/** 操作の相手になるページ。選んでいなければ今のページ */
export const targetPages = () => { const L = D.state.pages.filter(p => V.sel.has(p.id)); return L.length ? L : [D.state.pages[V.cur]]; };

/* ---------- サムネイル（左の列と、ページモードの一覧） ---------- */
const cache = new Map(); // 描いた見本の使い回し
async function thumbCanvas(p) {
  const k = `${p.src}|${p.index}|${p.rot}`; let c = cache.get(k);
  if (!c) { c = srcPage(p).then(pg => drawPage(pg, p.rot, 340 / Math.max(p.w, p.h)).promise); cache.set(k, c); c.catch(() => cache.delete(k)); if (cache.size > 300) cache.delete(cache.keys().next().value); }
  return c;
}
export const clearThumbs = () => cache.clear();
export class Thumbs {
  constructor(el, { grid, onOpen, menu }) {
    this.el = el; this.grid = grid; this.onOpen = onOpen; this.menu = menu; this.items = new Map();
    this.io = new IntersectionObserver(es => es.forEach(e => { const t = e.target.t; t.near = e.isIntersecting; if (t.near) this.draw(t); }), { root: el, rootMargin: "300px" });
    on("change", () => this.sync()); on("cur", () => this.marks()); on("pagesel", () => this.marks());
    el.addEventListener("pointerdown", e => this.down(e)); el.addEventListener("contextmenu", e => { const t = e.target.closest(".thumb")?.t; if (!t) return; e.preventDefault(); if (!V.sel.has(t.id)) pickPage(pageIdx(t.id)); this.menu(e.clientX, e.clientY); });
    el.addEventListener("dblclick", e => { const t = e.target.closest(".thumb")?.t; if (t && this.grid) this.onOpen(pageIdx(t.id), true); });
    el.addEventListener("touchmove", e => { if (this.dragging) e.preventDefault(); }, { passive: false });
    el.addEventListener("keydown", e => { const t = e.target.closest(".thumb")?.t; if (t && e.key === "Enter") { e.preventDefault(); this.onOpen(pageIdx(t.id), true); } });
  }
  shown() { return this.el.offsetParent !== null; }
  sync() {
    if (!D.state || !this.shown()) return; const P = D.state.pages, ids = new Set(P.map(p => p.id));
    for (const [id, t] of this.items) if (!ids.has(id)) { this.io.unobserve(t.el); t.el.remove(); this.items.delete(id); }
    P.forEach((p, i) => {
      let t = this.items.get(p.id);
      if (!t) { const hl = s("svg", { class: "hl" }), ov = s("svg", { class: "ov" }), pic = h("span", { class: "pic" }, hl, ov), n = h("span", { class: "n" }); t = { id: p.id, hl, ov, pic, n }; t.el = h("button", { class: "thumb", type: "button" }, h("span", { class: "th" }, pic), n); t.el.t = t; this.items.set(p.id, t); this.io.observe(t.el); }
      if (this.el.children[i] !== t.el) this.el.insertBefore(t.el, this.el.children[i] || null);
      const dk = decoKey(i); if (t.i !== i) { t.i = i; t.n.textContent = i + 1; t.el.setAttribute("aria-label", `${i + 1} ページ`); }
      if (t.p !== p || t.deco !== D.state.deco || t.dk !== dk) { t.p = p; t.deco = D.state.deco; t.dk = dk; const z = viewSize(p); t.pic.style.aspectRatio = z.w + "/" + z.h; t.pic.classList.toggle("wide", z.w >= z.h); t.dirty = true; if (t.near) this.draw(t); }
    });
    this.marks();
  }
  async draw(t) {
    if (!t.dirty || !D.state) return; t.dirty = false; const p = t.p, i = pageIdx(p.id); if (i < 0) return; overlay(D.state, i, t.hl, t.ov, assetUrl);
    const k = `${p.src}|${p.index}|${p.rot}`; if (t.k === k) return; t.k = k; $("canvas", t.pic)?.remove(); if (!p.src) return;
    try { const c = await thumbCanvas(p); if (t.k !== k) return; const d = h("canvas"); d.width = c.width; d.height = c.height; d.getContext("2d").drawImage(c, 0, 0); t.pic.prepend(d); } catch { t.k = ""; }
  }
  marks() { if (!D.state || !this.shown()) return; D.state.pages.forEach((p, i) => { const t = this.items.get(p.id); if (!t) return; const c = i === V.cur; t.el.setAttribute("aria-pressed", String(V.sel.has(p.id))); if (c && !t.cur && !this.grid) t.el.scrollIntoView({ block: "nearest" }); t.cur = c; t.el.toggleAttribute("data-cur", c); }); }
  reset() { for (const t of this.items.values()) this.io.unobserve(t.el); this.items.clear(); this.el.replaceChildren(); }
  /** 押したら選び、引いたら並べ替える。指では長押ししてから引く */
  down(e) {
    const t = e.target.closest(".thumb")?.t; if (!t || e.button) return; const i = pageIdx(t.id), x0 = e.clientX, y0 = e.clientY, touch = e.pointerType === "touch"; let on_ = false, at = null, mode = !touch, raf = 0, ly = y0;
    const lp = touch && setTimeout(() => { mode = true; if (!V.sel.has(t.id)) pickPage(i); this.dragging = on_ = true; this.el.classList.add("dragging"); }, 380);
    const clearMk = () => $$(".before,.after", this.el).forEach(x => x.classList.remove("before", "after"));
    const mv = ev => {
      ly = ev.clientY; if (!on_) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return; if (!mode) { clearTimeout(lp); return; } if (!V.sel.has(t.id)) pickPage(i); this.dragging = on_ = true; this.el.classList.add("dragging"); }
      clearMk(); let best = null, bd = 1e9; for (const q of this.items.values()) { const r = q.el.getBoundingClientRect(), dx = Math.max(r.left - ev.clientX, 0, ev.clientX - r.right), dy = Math.max(r.top - ev.clientY, 0, ev.clientY - r.bottom), d = dx + dy * 3; if (d < bd) { bd = d; best = [q, this.grid ? ev.clientX > r.left + r.width / 2 : ev.clientY > r.top + r.height / 2]; } }
      if (best) { best[0].el.classList.add(best[1] ? "after" : "before"); at = pageIdx(best[0].id) + (best[1] ? 1 : 0); }
      if (!raf) { const step = () => { const r = this.el.getBoundingClientRect(), d = ly < r.top + 40 ? -8 : ly > r.bottom - 40 ? 8 : 0; if (d) this.el.scrollTop += d; raf = on_ ? requestAnimationFrame(step) : 0; }; raf = requestAnimationFrame(step); }
    };
    const end = ok => { clearTimeout(lp); cancelAnimationFrame(raf); clearMk(); this.el.classList.remove("dragging"); removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", cn); removeEventListener("keydown", esc, true); this.dragging = false; if (ok && on_ && at != null) movePages(at); on_ = false; };
    const up = ev => { const d = on_; end(true); if (!d) { pickPage(i, ev); if (!ev.shiftKey && !ev.ctrlKey && !ev.metaKey) this.onOpen(i, false); } }, cn = () => end(false), esc = ev => { if (ev.key === "Escape" && on_) { ev.stopPropagation(); ev.preventDefault(); end(false); } };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", cn); addEventListener("keydown", esc, true);
  }
}
/** 選んだページを at の前へ動かす */
export function movePages(at) {
  const P = D.state.pages, ids = new Set(targetPages().map(p => p.id)), rest = P.filter(p => !ids.has(p.id)), n = P.slice(0, at).filter(p => !ids.has(p.id)).length, next = [...rest.slice(0, n), ...P.filter(p => ids.has(p.id)), ...rest.slice(n)];
  if (next.every((p, i) => p === P[i])) return; const c = P[V.cur].id; V.cur = next.findIndex(p => p.id === c); commit("ページの並べ替え", { ...D.state, pages: next });
}
