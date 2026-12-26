// 編集：見開きの紙面。枠を動かす・切り抜く・写真を入れる
import { $, $$, h, clamp } from "./util.js";
import { chips, toast } from "./ui.js";
import { S, change, cancelLive, isLive, layout, spreads, slotOf, photoOf, photosInOrder, used, redraw } from "./state.js";
import { mapPage, setTemplate, putPhoto, dropItems, newText, newPage } from "./model.js";
import { BLEED, r2, hashOf, nosLabel } from "./geom.js";
import { paint } from "./draw.js";
import { face } from "./faces.js";
import { ls } from "./store.js";
import { bestOf, urlOf } from "./thumbs.js";
import { syncCells, empty } from "./photos.js";

const V = { z: 1, x: 0, y: 0, w: 0, h: 0, fit: 1 }; // z は 1 mm の画素数。x・y は見開きの左上
let snaps = [], drop = null, focusText = () => { }, space = false;
export const opt = { bleed: ls.get("bleed", true) };
export const setFocusText = f => { focusText = f; };

/* ---------- 今の見開き ---------- */
export const spread = () => { const L = spreads(); S.spread = clamp(S.spread, 0, Math.max(0, L.length - 1)); return L[S.spread]; };
/** 見開きの中のページ。[{ slot, dx, w }] */
export function facesOf(sp = spread()) { const W = S.book.size.w; return !sp ? [] : sp.wide ? [{ slot: sp.wide, dx: 0, w: W * 2 }] : [sp.L && { slot: sp.L, dx: 0, w: W }, sp.R && { slot: sp.R, dx: W, w: W }].filter(Boolean); }
/** ものを探す。{ f: ページ, it, q: 組んだ結果, page } */
export function find(id) { for (const f of facesOf()) { const q = layout(f.slot).items.find(q => q.it.id === id); if (q) return { f, q, it: q.it, page: f.slot.page }; } return null; }
export const selected = () => S.sel.map(find).filter(Boolean);
export const curPage = () => { const F = facesOf(), f = F.find(f => f.slot.page.id === S.page && !f.slot.auto) || F.find(f => !f.slot.auto); S.page = f?.slot.page.id || null; return f?.slot.page || null; };
export function select(ids, page) { S.sel = ids; if (page) S.page = page; if (S.crop && !ids.includes(S.crop)) S.crop = null; redraw("sel"); }
export function goSpread(i) { const n = spreads().length; i = clamp(i, 0, n - 1); if (i === S.spread) return; S.spread = i; S.sel = []; S.crop = null; S.page = null; redraw(); }
export function goPage(pageId, item) { const s = slotOf(pageId); if (!s) return; S.spread = s.no >> 1; S.page = s.auto ? null : pageId; S.crop = null; S.sel = item ? [item] : []; }

/* ---------- 表示 ---------- */
function fitView() { const W = S.book.size.w * 2, H = S.book.size.h, p = V.w > 700 ? 34 : 14; V.fit = Math.max(.05, Math.min((V.w - p * 2) / (W + BLEED * 2), (V.h - p * 2 - 16) / (H + BLEED * 2))); if (!S.zoom) { V.z = V.fit; V.x = (V.w - W * V.z) / 2; V.y = (V.h - 16 - H * V.z) / 2; } }
export function zoomTo(k, cx = V.w / 2, cy = V.h / 2) { // k は、紙の実寸を 1（96 dpi）とした倍率
  const z = clamp(k * 96 / 25.4, V.fit * .5, 40), mx = (cx - V.x) / V.z, my = (cy - V.y) / V.z; V.z = z; V.x = cx - mx * z; V.y = cy - my * z; S.zoom = 1; redraw("view");
}
export const zoomBy = (f, x, y) => zoomTo(V.z * 25.4 / 96 * f, x, y);
export const zoomFit = () => { S.zoom = 0; redraw("view"); };
export const zoomNow = () => Math.round(V.z * 25.4 / 96 * 100);
const bitmap = p => { const b = bestOf(hashOf(p), "m", () => redraw("view")); return b && { src: b }; };

export function render() {
  const c = $("#sheet"), box = $("#edit").getBoundingClientRect(), dpr = devicePixelRatio || 1; if (!box.width) return; V.w = box.width; V.h = box.height; fitView();
  if (c.width !== Math.round(V.w * dpr) || c.height !== Math.round(V.h * dpr)) { c.width = Math.round(V.w * dpr); c.height = Math.round(V.h * dpr); }
  const x = c.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; const F = facesOf(), H = S.book.size.h, k = V.z * dpr;
  for (const f of F) {
    const L = layout(f.slot), one = f.w === S.book.size.w, lone = F.length === 1 && one; // 隣のページがある側には、塗り足しを見せない
    const a = f.dx === 0 || lone ? -BLEED : 0, b = f.dx + f.w === S.book.size.w * 2 || lone ? BLEED : 0; x.setTransform(k, 0, 0, k, (V.x + f.dx * V.z) * dpr, V.y * dpr);
    const clip = (x0, y0, w, hh) => { x.save(); x.beginPath(); x.rect(x0, y0, w, hh); x.clip(); };
    if (opt.bleed) { clip(a, -BLEED, f.w - a + b, H + BLEED * 2); x.globalAlpha = .3; paint(x, L.ops, face, bitmap); x.restore(); }
    clip(0, 0, f.w, H); paint(x, L.ops, face, bitmap); x.restore();
  }
  const g = S.crop && find(S.crop), q = g?.q; // 切り抜き中は、ほかを薄くして、枠の外の写真も見せる
  if (q?.view) {
    x.setTransform(k, 0, 0, k, (V.x + g.f.dx * V.z) * dpr, V.y * dpr); { x.save(); x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--bg"); x.globalAlpha = .72; x.fillRect(-1e3, -1e3, 3e3, 3e3); x.globalAlpha = .4; paint(x, [{ t: "photo", photo: q.photo, clip: q.view.draw, draw: q.view.draw }], face, bitmap); x.globalAlpha = 1; paint(x, [{ t: "photo", photo: q.photo, clip: q.view.clip, draw: q.view.draw }], face, bitmap); x.restore(); }
  }
  overlay(F);
}
const P = (f, r) => ({ x: V.x + (f.dx + r.x) * V.z, y: V.y + r.y * V.z, w: r.w * V.z, h: r.h * V.z }), rc = (r, cls, more = "") => `<rect class="${cls}" x="${r.x.toFixed(1)}" y="${r.y.toFixed(1)}" width="${Math.max(0, r.w).toFixed(1)}" height="${Math.max(0, r.h).toFixed(1)}" ${more}/>`;
const HS = { nw: [0, 0], n: [.5, 0], ne: [1, 0], e: [1, .5], se: [1, 1], s: [.5, 1], sw: [0, 1], w: [0, .5] };
function overlay(F) {
  let s = ""; const W = S.book.size.w, H = S.book.size.h, sp = spread(), coarse = matchMedia("(pointer:coarse)").matches ? 6 : 4;
  for (const f of F) {
    s += rc(P(f, { x: 0, y: 0, w: f.w, h: H }), "edge"); const L = layout(f.slot);
    for (const q of L.items) {
      const r = P(f, q.rect);
      if (q.it.type === "photo" && !q.view) s += rc(r, "slot") + (r.w > 70 && r.h > 24 ? `<text class="slott" x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 4}">ここに写真</text>` : "");
      if (q.it.type === "text" && !q.it.text.trim()) s += rc(r, "slot") + (r.w > 60 && r.h > 12 || !q.it.vert ? `<text class="slott" x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 4}">文字</text>` : "");
      if (q.lay?.over) s += `<path class="over" d="M${r.x + r.w} ${r.y + r.h}h-12l12 -12z"/>`;
    }
    if (isLive() && !S.crop) s += rc(P(f, L.body), "guide");
    s += `<text class="no" x="${V.x + (f.dx + f.w / 2) * V.z}" y="${V.y + H * V.z + (opt.bleed ? BLEED * V.z : 0) + 16}">${f.slot.auto ? "調整の白ページ " : ""}${nosLabel(f.slot.page.span === 2 ? [f.slot.no, f.slot.no + 1] : [f.slot.no])}</text>`;
  }
  if (sp?.wide || F.length === 2) s += `<path class="fold" d="M${V.x + W * V.z} ${V.y}v${H * V.z}"/>`;
  for (const [ax, v] of snaps) s += ax === "x" ? `<path class="snap" d="M${V.x + v * V.z} ${V.y - 8}v${H * V.z + 16}"/>` : `<path class="snap" d="M${V.x - 8} ${V.y + v * V.z}h${W * 2 * V.z + 16}"/>`;
  for (const { f, q } of selected()) {
    const r = P(f, q.rect); if (S.crop === q.it.id && q.view) { const c = P(f, q.view.clip); s += rc(c, "crop0") + rc(c, "crop"); continue; }
    s += rc(r, "halo") + rc(r, "ln"); if (S.sel.length === 1 && !isLive()) for (const [u, v] of Object.values(HS)) s += rc({ x: r.x + r.w * u - coarse, y: r.y + r.h * v - coarse, w: coarse * 2, h: coarse * 2 }, "h");
    if (isLive()) { const t = `${r2(q.rect.w)} × ${r2(q.rect.h)} mm`, w = t.length * 6.4 + 16, y = Math.min(V.h - 26, r.y + r.h + 8); s += `<rect class="tag" x="${r.x + r.w / 2 - w / 2}" y="${y}" width="${w}" height="20" rx="10"/><text class="tagt" x="${r.x + r.w / 2}" y="${y + 14}">${t}</text>`; }
  }
  if (drop) { const g = find(drop); if (g) s += rc(P(g.f, g.q.rect), "drop"); } $("#ov").innerHTML = s;
}

/* ---------- 当たり ---------- */
const mm = e => { const b = $("#pad").getBoundingClientRect(); return { x: (e.clientX - b.left - V.x) / V.z, y: (e.clientY - b.top - V.y) / V.z, px: e.clientX - b.left, py: e.clientY - b.top }; };
const faceAt = m => { const F = facesOf(); return F.find(f => m.x >= f.dx - BLEED && m.x <= f.dx + f.w + BLEED && (F.length < 2 || (m.x < S.book.size.w) === (f.dx === 0)) && m.y > -BLEED && m.y < S.book.size.h + BLEED); };
function hit(m, want) { const f = faceAt(m); if (!f) return null; const x = m.x - f.dx, pad = 3 / V.z; for (const q of [...layout(f.slot).items].reverse()) if ((!want || q.it.type === want) && x >= q.rect.x - pad && x <= q.rect.x + q.rect.w + pad && m.y >= q.rect.y - pad && m.y <= q.rect.y + q.rect.h + pad) return { f, q, it: q.it, page: f.slot.page }; return null; }
function handleAt(m, touch) { if (S.sel.length !== 1 || S.crop) return null; const g = find(S.sel[0]); if (!g) return null; const r = P(g.f, g.q.rect), d = touch ? 18 : 8; for (const [k, [u, v]] of Object.entries(HS)) if (Math.abs(m.px - r.x - r.w * u) <= d && Math.abs(m.py - r.y - r.h * v) <= d) return k; return null; }

/* 吸い付く先。候補は、紙の端・版面・中央・ほかの枠の端と中央・枠から間隔だけ離れた所 */
function lines(g, skip) {
  const L = layout(g.f.slot), B = L.body, gap = S.book.gap, X = [0, L.W, L.W / 2, B.x, B.x + B.w, B.x + B.w / 2], Y = [0, L.H, L.H / 2, B.y, B.y + B.h, B.y + B.h / 2];
  for (const q of L.items) if (!skip.includes(q.it.id) && !(q.it.type === "text" && skip.includes(q.it.for))) { const r = q.rect; X.push(r.x, r.x + r.w, r.x + r.w / 2, r.x - gap, r.x + r.w + gap); Y.push(r.y, r.y + r.h, r.y + r.h / 2, r.y - gap, r.y + r.h + gap); } return [X, Y];
}
function snapTo(vals, cand) { let best = 6 / V.z, d = 0, at = null; for (const v of vals) for (const c of cand) if (Math.abs(c - v) < best) { best = Math.abs(c - v); d = c - v; at = c; } return [d, at]; }

const setItems = (moves, label, live) => { const by = new Map(moves.map(m => [m.id, m])); change({ ...S.book, pages: S.book.pages.map(p => p.items.some(i => by.has(i.id)) ? { ...p, items: p.items.map(i => by.has(i.id) ? { ...i, ...by.get(i.id).v } : i) } : p) }, label, { live }); };
const boxv = r => ({ x: r2(r.x), y: r2(r.y), w: r2(r.w), h: r2(r.h), moved: true });
/** 選んだものを少し動かす（矢印キー） */
export function nudge(dx, dy) {
  if (S.crop) { const g = find(S.crop); if (g?.q.view) { const v = g.q.view; setItems([{ id: S.crop, v: { cx: clamp(v.cx - dx / v.draw.w, 0, 1), cy: clamp(v.cy - dy / v.draw.h, 0, 1) } }], "写真の位置"); } return; }
  const G = selected(); if (G.length) change({ ...S.book, pages: S.book.pages.map(p => { const mine = G.filter(g => g.page.id === p.id); return mine.length ? { ...p, items: p.items.map(i => { const g = mine.find(g => g.it.id === i.id); return g ? { ...i, ...boxv({ ...g.q.rect, x: g.q.rect.x + dx, y: g.q.rect.y + dy }) } : i; }) } : p; }) }, "枠を移動", { tag: "nudge" });
}
export function setCropZoom(z, live) { const id = S.crop || S.sel[0]; setItems([{ id, v: { z: clamp(r2(z), 1, 4), fit: "cover" } }], "写真の拡大", live); }

/* ---------- 写真を入れる ---------- */
export function placeAt(photoId, itemId) { const g = find(itemId); if (!g) return; change(mapPage(S.book, g.page.id, p => putPhoto(p, itemId, photoId)), g.it.photo ? "写真を差し替え" : "写真を配置"); select([itemId], g.page.id); }
/** 一覧でダブルクリックしたとき：選んだ枠、なければ空いている枠。枠がないページには、枠を作る */
export function placeAuto(photoId) {
  const g = selected().find(g => g.it.type === "photo"); if (g) { placeAt(photoId, g.it.id); return; } const F = facesOf().filter(f => !f.slot.auto).sort((a, b) => a.slot.no - b.slot.no);
  for (const f of F) { const i = f.slot.page.items.find(i => i.type === "photo" && !i.photo); if (i) { placeAt(photoId, i.id); return; } }
  const f = F.find(f => f.slot.page.id === S.page && !f.slot.page.items.length) || F.find(f => !f.slot.page.items.length); if (f) { framed(f.slot.page.id, photoId); return; }
  if (!S.book.pages.length) { const p = newPage(2, [photoId]); change({ ...S.book, pages: [p] }, "写真を配置"); select([p.items[0].id], p.id); return; } toast("空いている枠がありません。替えたい写真の枠を選んでから、もう一度入れてください");
}
function framed(pageId, photoId) { const old = S.book.pages.find(p => p.id === pageId), { page } = setTemplate(old, 2, S.book.bind), p = putPhoto(page, page.items[0].id, photoId); change(mapPage(S.book, pageId, () => p), "写真を配置"); select([p.items[0].id], pageId); }
/** 2 つの枠の写真を入れ替える。説明は写真に付いていく（ページをまたいでも） */
export function swap(a, b) {
  const A = find(a), B = find(b); if (!A || !B || a === b) return; const put = photo => ({ photo, z: 1, cx: .5, cy: .5 }), other = { [a]: b, [b]: a }, mine = [A.page.id, B.page.id];
  const caps = S.book.pages.flatMap(p => mine.includes(p.id) ? p.items.filter(i => other[i.for]).map(i => ({ ...i, for: other[i.for] })) : []);
  change({ ...S.book, pages: S.book.pages.map(p => {
    if (!mine.includes(p.id)) return p; const items = p.items.filter(i => !other[i.for]).map(i => i.id === a ? { ...i, ...put(B.it.photo) } : i.id === b ? { ...i, ...put(A.it.photo) } : i); return { ...p, items: [...items, ...caps.filter(c => items.some(i => i.id === c.for))] };
  }) }, "写真を入れ替え"); select([b], B.page.id);
}
export function addText(role) { const p = curPage(); if (!p) { toast("先にページを足してください"); return; } const t = newText(role, S.book.bind); change(mapPage(S.book, p.id, q => ({ ...q, items: [...q.items, t] })), "文字を追加"); select([t.id], p.id); focusText(); }
export function remove() { const G = selected(); if (!G.length) return; const ids = G.map(g => g.it.id); change({ ...S.book, pages: S.book.pages.map(p => p.items.some(i => ids.includes(i.id)) ? dropItems(p, ids) : p) }, G.length === 1 && G[0].it.photo ? "写真を外す" : "削除"); S.crop = null; const live = new Set(S.book.pages.flatMap(p => p.items.map(i => i.id))); select(S.sel.filter(i => live.has(i))); }
export function cycle(d) { const L = facesOf().filter(f => !f.slot.auto).sort((a, b) => a.slot.no - b.slot.no).flatMap(f => layout(f.slot).items.map(q => [q.it.id, f.slot.page.id])); if (!L.length) return false; const i = L.findIndex(q => q[0] === S.sel[0]), q = L[(i < 0 ? d > 0 ? 0 : L.length - 1 : i + d + L.length) % L.length]; select([q[0]], q[1]); return true; }
export function enter() { const g = selected()[0]; if (!g) return; if (g.it.type === "text") focusText(); else if (g.it.photo) { S.crop = S.crop ? null : g.it.id; if (S.crop && g.q.view.fit !== "cover") setItems([{ id: g.it.id, v: { fit: "cover" } }], "いっぱいに入れる"); redraw("sel"); } }

/* ---------- 指とマウス ---------- */
const fingers = new Map(); let act = null;
function begin(e) {
  const pad = $("#pad"); pad.focus({ preventScroll: true }); fingers.set(e.pointerId, e); if (fingers.size === 2) { if (isLive()) cancelLive(); const [a, b] = [...fingers.values()]; act = { k: "pinch", d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; return; } if (fingers.size > 2) return;
  const m = mm(e), touch = e.pointerType === "touch"; pad.setPointerCapture(e.pointerId); if (e.button === 1 || space) { e.preventDefault(); act = { k: "pan", x: e.clientX, y: e.clientY, vx: V.x, vy: V.y }; return; } if (e.button) return;
  if (S.crop) { const g = find(S.crop), c = g?.q.view && P(g.f, g.q.view.clip); if (c && m.px >= c.x && m.px <= c.x + c.w && m.py >= c.y && m.py <= c.y + c.h) { act = { k: "crop", m, g, v: g.q.view }; return; } S.crop = null; redraw("sel"); return; }
  const hd = handleAt(m, touch); if (hd) { const g = find(S.sel[0]); act = { k: "size", hd, m, g, r: g.q.rect, c: lines(g, [g.it.id]) }; return; }
  const g = hit(m); if (!g) { const f = faceAt(m); select([], f && !f.slot.auto ? f.slot.page.id : null); return; }
  if (e.shiftKey) { select(S.sel.includes(g.it.id) ? S.sel.filter(i => i !== g.it.id) : [...S.sel, g.it.id], g.page.id); return; } if (!S.sel.includes(g.it.id)) select([g.it.id], g.page.id); else S.page = g.page.id;
  if (e.altKey && g.it.photo) act = { k: "swap", g, m }; else act = { k: "move", m, g, L: selected().map(q => ({ id: q.it.id, r: q.q.rect, f: q.f })), c: lines(g, S.sel) };
}
function moveTo(e) {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e); if (!act) { hover(e); return; }
  if (act.k === "pinch") { const [a, b] = [...fingers.values()]; if (!b) return; const r = $("#pad").getBoundingClientRect(), d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x = (a.clientX + b.clientX) / 2, y = (a.clientY + b.clientY) / 2; S.zoom = 1; V.x += x - act.x; V.y += y - act.y; zoomBy(d / act.d, x - r.left, y - r.top); Object.assign(act, { d, x, y }); return; }
  if (act.k === "pan") { S.zoom = 1; V.x = act.vx + e.clientX - act.x; V.y = act.vy + e.clientY - act.y; redraw("view"); return; }
  const m = mm(e), dx = m.x - act.m.x, dy = m.y - act.m.y; if (!act.on && Math.hypot(m.px - act.m.px, m.py - act.m.py) < 4) return; act.on = true; snaps = [];
  if (act.k === "crop") { const v = act.v; setItems([{ id: S.crop, v: { cx: clamp(v.cx - dx / v.draw.w, 0, 1), cy: clamp(v.cy - dy / v.draw.h, 0, 1) } }], "写真の位置", true); return; }
  if (act.k === "swap") { const g = hit(m, "photo"); drop = g && g.it.id !== act.g.it.id ? g.it.id : null; redraw("view"); return; }
  const free = e.ctrlKey || e.metaKey, R = act.k === "move" ? act.g.q.rect : act.r;
  if (act.k === "move") {
    let mx = dx, my = dy; if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) my = 0; else mx = 0; }
    if (!free) { const [a, xa] = snapTo([R.x + mx, R.x + mx + R.w, R.x + mx + R.w / 2], act.c[0]), [b, yb] = snapTo([R.y + my, R.y + my + R.h, R.y + my + R.h / 2], act.c[1]); if (xa != null && !(e.shiftKey && !mx)) { mx += a; snaps.push(["x", xa + act.g.f.dx]); } if (yb != null && !(e.shiftKey && !my)) { my += b; snaps.push(["y", yb]); } }
    setItems(act.L.map(q => ({ id: q.id, v: boxv({ ...q.r, x: clamp(q.r.x + mx, 5 - q.r.w, q.f.w - 5), y: clamp(q.r.y + my, 5 - q.r.h, S.book.size.h - 5) }) })), "枠を移動", true); return;
  }
  const w = act.hd.includes("w"), ea = act.hd.includes("e"), n = act.hd.includes("n"), so = act.hd.includes("s"), mid = e.altKey; let ax = dx, ay = dy;
  if (!free && !e.shiftKey) { if (w || ea) { const [a, at] = snapTo([(w ? R.x : R.x + R.w) + dx], act.c[0]); if (at != null) { ax += a; snaps.push(["x", at + act.g.f.dx]); } } if (n || so) { const [a, at] = snapTo([(n ? R.y : R.y + R.h) + dy], act.c[1]); if (at != null) { ay += a; snaps.push(["y", at]); } } }
  let nw = Math.max(5, R.w + (w ? -ax : ea ? ax : 0) * (mid ? 2 : 1)), nh = Math.max(3, R.h + (n ? -ay : so ? ay : 0) * (mid ? 2 : 1)); if (e.shiftKey) { const s = (w || ea) && (n || so) ? Math.max(nw / R.w, nh / R.h) : w || ea ? nw / R.w : nh / R.h; nw = R.w * s; nh = R.h * s; }
  const x = mid ? R.x + (R.w - nw) / 2 : w ? R.x + R.w - nw : ea || !e.shiftKey ? R.x : R.x + (R.w - nw) / 2, y = mid ? R.y + (R.h - nh) / 2 : n ? R.y + R.h - nh : so || !e.shiftKey ? R.y : R.y + (R.h - nh) / 2; setItems([{ id: act.g.it.id, v: boxv({ x, y, w: nw, h: nh }) }], "枠の大きさ", true);
}
function finish(e, cancel) {
  fingers.delete(e.pointerId); const a = act; if (a?.k === "pinch") { if (!fingers.size) act = null; return; } act = null; const s = snaps.length; snaps = [];
  if (a?.k === "swap" && drop) { const to = drop; drop = null; if (!cancel) swap(a.g.it.id, to); return; } if (isLive()) { if (cancel) cancelLive(); else change(S.book, { crop: "写真の位置", move: "枠を移動", size: "枠の大きさ" }[a?.k] || "変更"); } else if (s || drop) { drop = null; redraw("view"); }
}
export const abort = () => { if (!act) return false; act = null; snaps = []; drop = null; cancelLive(); redraw("view"); return true; };
const CUR = { nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize" };
function hover(e) { const m = mm(e), hd = handleAt(m); $("#pad").style.cursor = space ? "grab" : S.crop ? "move" : hd ? CUR[hd] : hit(m) ? "move" : ""; }
export const setSpace = v => { space = v; $("#pad").style.cursor = v ? "grab" : ""; };

export function init() {
  const pad = $("#pad"); pad.addEventListener("pointerdown", begin); pad.addEventListener("pointermove", moveTo); pad.addEventListener("pointerup", e => finish(e)); pad.addEventListener("pointercancel", e => finish(e, true));
  pad.addEventListener("dblclick", e => { if (S.crop) return; const g = hit(mm(e)); if (g) { select([g.it.id], g.page.id); enter(); } });
  pad.addEventListener("wheel", e => { e.preventDefault(); const m = mm(e), f = Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)); if (S.crop && !(e.ctrlKey || e.metaKey)) { const g = find(S.crop); if (g?.q.view) { setCropZoom(g.it.z * f, true); clearTimeout(wt); wt = setTimeout(() => { if (isLive() && !act) change(S.book, "写真の拡大"); }, 300); } return; } if (e.ctrlKey || e.metaKey) { zoomBy(f, m.px, m.py); return; } if (S.zoom) { V.x -= e.shiftKey ? e.deltaY : e.deltaX; V.y -= e.shiftKey ? 0 : e.deltaY; redraw("view"); return; } const n = Date.now(); if (Math.abs(e.deltaY) > 10 && n - lt > 220) { lt = n; goSpread(S.spread + (e.deltaY > 0 ? 1 : -1)); } }, { passive: false }); let wt = 0, lt = 0;
  new ResizeObserver(() => { if (S.view === "edit" && S.book) render(); }).observe($("#edit"));
  const pg = $("#pgr"); for (const [d, t] of [[-1, "prev"], [1, "next"]]) pg.append(h("button", { class: "ib", type: "button", "data-d": d, html: `<svg class="i" aria-hidden="true"><use href="#i-${t}"/></svg>`, onclick: () => goSpread(S.spread + d * (S.book.bind === "right" ? -1 : 1)) }));
  initTray();
}
export function syncPager() { const n = spreads().length, r = S.book.bind === "right"; $$("#pgr .ib").forEach(b => { const to = S.spread + b.dataset.d * (r ? -1 : 1), nx = to > S.spread; b.disabled = to < 0 || to >= n; b.title = nx ? "次の見開き（PageDown）" : "前の見開き（PageUp）"; b.setAttribute("aria-label", nx ? "次の見開き" : "前の見開き"); }); }

/* ---------- 左の写真の一覧 ---------- */
let tf = ls.get("tray", "yes"), only = ls.get("unused", false), cur = null;
export const trayList = () => photosInOrder().filter(p => (tf === "all" ? true : tf === "hold" ? p.rate === 1 || p.rate === 2 : p.rate === 1) && (!only || !used().get(p.id)));
function initTray() {
  const c = chips({ opts: [["yes", "採用"], ["hold", "採用と保留"], ["all", "すべて"]], get: () => tf, set: v => { tf = v; ls.set("tray", v); tray(); } }), u = h("button", { class: "chip", type: "button", onclick: () => { only = !only; ls.set("unused", only); u.setAttribute("aria-pressed", String(only)); tray(); } }, "未使用だけ"); u.setAttribute("aria-pressed", String(only)); $("#trayf").append(c.el, h("div", { class: "chips" }, u));
  const T = $("#tray"); let d = null;
  T.addEventListener("pointerdown", e => { const c = e.target.closest(".ph"); if (!c || e.button) return; cur = c.dataset.id; mark(); d = { id: cur, x: e.clientX, y: e.clientY, p: e.pointerId, touch: e.pointerType === "touch" }; });
  T.addEventListener("dragstart", e => e.preventDefault());
  addEventListener("pointermove", async e => { if (!d || e.pointerId !== d.p) return; if (!d.g) { const mx = Math.abs(e.clientX - d.x), my = Math.abs(e.clientY - d.y); if (Math.hypot(mx, my) < 6 || d.touch && my > mx) return; d.g = h("div", { class: "ghost" }, h("img", { alt: "", src: await urlOf(hashOf(photoOf(d.id))) })); if (!d) return; document.body.append(d.g); } d.g.style.left = e.clientX + "px"; d.g.style.top = e.clientY + "px"; const b = $("#pad").getBoundingClientRect(), inn = e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom, g = inn && hit(mm(e), "photo"), to = g ? g.it.id : null; if (to !== drop) { drop = to; redraw("view"); } });
  const end = (e, no) => { if (!d || e.pointerId !== d.p) return; const q = d; d = null; if (!q.g) return; q.g.remove(); const to = drop; drop = null; redraw("view"); if (no) return; if (to) { placeAt(q.id, to); return; } const b = $("#pad").getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) return; const f = faceAt(mm(e)); if (f && !f.slot.auto && !f.slot.page.items.length) framed(f.slot.page.id, q.id); else if (f) { const i = f.slot.page.items.find(i => i.type === "photo" && !i.photo); if (i) placeAt(q.id, i.id); else toast("写真を入れる枠の上に落としてください"); } };
  addEventListener("pointerup", e => end(e)); addEventListener("pointercancel", e => end(e, true)); addEventListener("keydown", e => { if (e.key === "Escape" && d?.g) { e.stopPropagation(); d.g.remove(); d = null; drop = null; redraw("view"); } }, true);
  T.addEventListener("dblclick", e => { const c = e.target.closest(".ph"); if (c) placeAuto(c.dataset.id); });
  T.addEventListener("keydown", e => { const L = trayList(), i = L.findIndex(p => p.id === cur), cols = Math.max(1, Math.round(T.clientWidth / 88)), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); cur = L[clamp(i + d, 0, L.length - 1)]?.id; mark(); T.querySelector(`[data-id="${cur}"]`)?.scrollIntoView({ block: "nearest" }); } else if (e.key === "Enter" && cur) { e.preventDefault(); e.stopPropagation(); placeAuto(cur); } });
}
const mark = () => { for (const c of $$("#tray .ph")) c.setAttribute("aria-current", String(c.dataset.id === cur)); };
export function tray() {
  const T = $("#tray"), L = trayList(); syncCells(T, L, c => c.setAttribute("tabindex", "-1")); $("#tray>.empty")?.remove(); mark();
  if (!L.length) empty(T, S.book.photos.length ? (only ? "未使用の写真はありません。" : tf === "yes" ? "採用にした写真がここに並びます。「選別」で分けるか、「すべて」に替えてください。" : "写真はありません。") : "「読み込む」から写真を選んでください。");
}
