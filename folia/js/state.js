// 今開いている本の状態：値・履歴・自動保存・組んだページの覚え書き
import { slotsOf, spreadsOf, countPages, hashOf } from "./geom.js";
import { layoutPage } from "./draw.js";
import { face, loadFace } from "./faces.js";
import { idb, ls } from "./store.js";
import { sorted } from "./model.js";

export const S = { book: null, view: "cull", spread: 0, sel: [], page: null, pages: new Set(), photo: null, crop: null, zoom: 0, dirty: false, have: null };
const subs = new Set(); let hist = [], pos = -1, base = null, timer = 0, saveCb = () => { }, queued = 0;
export const onChange = f => subs.add(f);
/** 画面を描き直す。まとめて 1 回にする */
export function redraw(what = "all") { if (what === "all") S.stale = true; if (!queued) queued = requestAnimationFrame(() => { queued = 0; const all = S.stale; S.stale = false; for (const f of subs) f(all); }); }

/* ---------- 並びから求めるもの ---------- */
let D = {};
const memo = (k, dep, f) => { const c = D[k]; if (c && c.dep.length === dep.length && c.dep.every((v, i) => v === dep[i])) return c.v; const v = f(); D[k] = { dep, v }; return v; };
export const slots = () => memo("slots", [S.book.pages], () => slotsOf(S.book.pages));
export const spreads = () => memo("spreads", [S.book.pages, S.book.bind], () => spreadsOf(slots(), S.book.bind));
export const total = () => countPages(slots());
export const photoMap = () => memo("photos", [S.book.photos], () => new Map(S.book.photos.map(p => [p.id, p])));
export const photoOf = id => photoMap().get(id);
export const photosInOrder = () => memo("order", [S.book.photos, S.book.sort], () => sorted(S.book.photos, S.book.sort));
export const used = () => memo("used", [S.book.pages], () => { const m = new Map(); for (const p of S.book.pages) for (const i of p.items) if (i.photo) m.set(i.photo, (m.get(i.photo) || 0) + 1); return m; });
export const slotOf = pageId => slots().find(s => s.page.id === pageId);
export const spreadOfPage = pageId => { const s = slotOf(pageId); return s ? s.no >> 1 : 0; };

/* ページを組む。中身と、組み方に関わる設定が同じなら、前の結果を使う */
let epoch = 0; const cache = new WeakMap();
export const env = { face(k) { const f = face(k); if (!f) loadFace(k).then(() => { epoch++; redraw(); }).catch(e => { console.error(e); }); return f; }, photo: id => photoOf(id) };
export const bumpFaces = () => { epoch++; redraw(); };
export function layout(slot, book = S.book) {
  const c = cache.get(slot.page), dep = [slot.no, book.size, book.margin, book.gap, book.bg, book.bind, book.photos, epoch]; if (c && c.dep.every((v, i) => v === dep[i])) return c.v;
  const e = book === S.book ? env : { face: env.face, photo: id => book.photos.find(p => p.id === id) }, v = layoutPage(book, slot, e); cache.set(slot.page, { dep, v }); return v;
}

/* ---------- 変える・取り消す ---------- */
const keep = () => ({ view: S.view, spread: S.spread, sel: S.sel });
export function openBook(book) { S.book = book; hist = [{ book, label: "開く", at: keep() }]; pos = 0; base = null; D = {}; S.sel = []; S.pages = new Set(); S.crop = null; S.spread = 0; S.photo = null; S.zoom = 0; S.dirty = false; }
/**
 * 本を変える。live は、ドラッグやスライダーの途中（履歴に入れない）。
 * tag が同じ変更が続く間（文字の入力など）は、1 段にまとめる
 */
export function change(book, label, { live = false, tag = null } = {}) {
  if (window.AppKeep?.away) return;
  if (book === S.book && !base) return;
  if (live) { base ||= S.book; S.book = book; redraw(); return; }
  base = null; S.book = book; const h = hist[pos], now = Date.now();
  if (tag && h.tag === tag && now - h.time < 1500 && pos === hist.length - 1 && pos > 0) { h.book = book; h.time = now; }
  else { hist = hist.slice(0, pos + 1); hist.push({ book, label, tag, time: now, at: keep() }); if (hist.length > 101) hist.shift(); pos = hist.length - 1; }
  touch(); redraw();
}
export const cancelLive = () => { if (base) { S.book = base; base = null; redraw(); } };
export const isLive = () => !!base;
export const canUndo = () => pos > 0, canRedo = () => pos < hist.length - 1;
export const undoLabel = () => canUndo() ? hist[pos].label : "", redoLabel = () => canRedo() ? hist[pos + 1].label : "";
export function step(d) {
  if (base) cancelLive(); const to = pos + d; if (to < 0 || to >= hist.length || window.AppKeep?.away) return null;
  const label = d < 0 ? hist[pos].label : hist[to].label, where = d < 0 ? hist[pos].at : hist[to].at; pos = to; S.book = hist[pos].book; S.crop = null;
  const ids = new Set(S.book.pages.flatMap(p => p.items.map(i => i.id))); S.sel = where.sel.filter(i => ids.has(i)); if (S.view === where.view) S.spread = where.spread;
  S.pages = new Set([...S.pages].filter(id => S.book.pages.some(p => p.id === id))); touch(); redraw(); return label;
}

/* ---------- 自動保存：最後の操作から 1.5 秒後。ドラッグ中は待つ ---------- */
export const onSave = f => { saveCb = f; };
function touch() { S.dirty = true; saveCb("busy"); clearTimeout(timer); timer = setTimeout(save, 1500); }
export const setThumb = f => { thumbOf = f; }; let thumbOf = async () => null, saving = Promise.resolve();
export function save() {
  clearTimeout(timer); if (!S.book || !S.dirty || window.AppKeep?.away) return saving;
  if (base) { timer = setTimeout(save, 600); return saving; }
  const book = S.book;
  return saving = saving.then(async () => {
    try {
      const thumb = await thumbOf(book).catch(() => null); await idb.put("books", { id: book.id, name: book.name, at: Date.now(), book, thumb: thumb || (await idb.get("books", book.id))?.thumb || null });
      if (S.book === book) S.dirty = false; ls.set("last", { id: book.id, view: S.view, spread: S.spread }); saveCb(S.dirty ? "busy" : "ok"); window.AppKeep?.ok && window.AppKeep.saved(); return true;
    } catch (e) { console.error(e); saveCb("err", e); return false; }
  });
}
export { hashOf };
