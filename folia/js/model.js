// 本の形と、それを変える計算。どれも新しい値を返し、元の値は変えない。DOM に触れない
import { SIZES, TPL, sizeOf, defMargin, slotsOf, countPages, bodyOf, clamp, r2 } from "./geom.js";
import { FONTS, weightOf } from "./type.js";
import { planNear } from "./auto.js";

export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join("");
export const RATE = ["未選別", "採用", "保留", "不採用"];
export const ROLE = { title: "題名", chapter: "章の題", caption: "写真の説明", colophon: "奥付", free: "自由な文字" };
export const MAXP = 200, MAXN = 500;

export function newBook({ preset = "A4", dir = "port", bind = "left", stitch = "flat", name = "無題の本" } = {}) {
  const size = sizeOf(preset, dir);
  return { v: 1, id: uid(), name, author: "", size, bind, stitch, margin: defMargin(size, stitch), gap: 4, bg: "#ffffff", sort: { by: "at", desc: false }, photos: [], pages: [], fonts: {} };
}
const DEF = {
  title: { font: "zenmin", weight: 400, size: 28, lead: 160, align: "center" },
  chapter: { font: "zenmin", weight: 400, size: 18, lead: 170, align: "start" },
  caption: { font: "zengo", weight: 300, size: 8, lead: 170, align: "start" },
  colophon: { font: "zengo", weight: 300, size: 8, lead: 180, align: "start" },
  free: { font: "zengo", weight: 300, size: 10, lead: 180, align: "start" },
};
export const newText = (role, bind, more = {}) => ({ id: uid(), type: "text", role, for: null, x: 0, y: 0, w: 0, h: 0, moved: false, text: "", vert: bind === "right", track: 0, color: "#16181d", ...DEF[role], ...more });
/** 種類を変えたとき、書体と大きさも、その種類の初期値にする */
export const setRole = (t, role) => ({ ...t, role, for: role === "caption" ? t.for : null, moved: false, ...DEF[role] });
const newSlot = (tpl, slot, photo = null) => ({ id: uid(), type: "photo", slot, x: 0, y: 0, w: 0, h: 0, moved: false, photo, fit: TPL[tpl].fit, z: 1, cx: .5, cy: .5 });
export function newPage(tpl = 10, photos = [], texts = []) {
  const T = TPL[tpl]; return { id: uid(), span: T.span, tpl, bg: null, margin: null, items: [...Array.from({ length: T.n }, (_, i) => newSlot(tpl, i, photos[i] ?? null)), ...texts] };
}
export const colophonText = b => { const d = new Date(); return `${b.name}\n発行日　${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日\n著者　${b.author || ""}`; };

/* ---------- ページの集まり ---------- */
export const usageOf = book => { const m = new Map(); for (const p of book.pages) for (const i of p.items) if (i.photo) m.set(i.photo, (m.get(i.photo) || 0) + 1); return m; };
export const mapPage = (book, id, fn) => ({ ...book, pages: book.pages.map(p => p.id === id ? fn(p) : p) });
export const mapItem = (page, id, fn) => ({ ...page, items: page.items.map(i => i.id === id ? fn(i) : i) });

/** ひな形を変える。写真は順番どおりに新しい枠へ移す。戻り値 { page, out: 外した写真の数 } */
export function setTemplate(page, tpl, bind) {
  const T = TPL[tpl], ph = page.items.filter(i => i.type === "photo").sort((a, b) => a.slot - b.slot), full = ph.filter(i => i.photo), use = full.slice(0, T.n), out = full.length - use.length;
  const slots = Array.from({ length: T.n }, (_, i) => use[i] ? { ...use[i], slot: i, moved: false, fit: T.fit, z: 1, cx: .5, cy: .5 } : newSlot(tpl, i)), keep = new Set(slots.map(i => i.id));
  let texts = page.items.filter(i => i.type === "text" && (!i.for || keep.has(i.for)));
  if (tpl === 10 && !texts.length) texts = [newText("free", bind)]; else if (tpl !== 10) texts = texts.filter(t => t.text.trim());
  return { page: { ...page, tpl, span: T.span, items: [...slots, ...texts] }, out };
}
/** 手で動かした枠を、ひな形の位置に戻す */
export const unmove = i => i.moved ? { ...i, moved: false } : i;
export function putPhoto(page, itemId, photo) { return mapItem(page, itemId, i => ({ ...i, photo, z: 1, cx: .5, cy: .5 })); }
/** ものを消す。ひな形の枠は、写真だけを外して枠を残す。空の枠なら枠ごと消す */
export function dropItems(page, ids) {
  const gone = new Set(), items = [];
  for (const i of page.items) { if (!ids.includes(i.id)) items.push(i); else { gone.add(i.id); if (i.type === "photo" && i.photo) items.push({ ...i, photo: null, z: 1, cx: .5, cy: .5 }); } }
  return { ...page, items: items.filter(i => !(i.type === "text" && i.for && gone.has(i.for))) };
}
/** 本から写真を外す。置いてある枠は空にする */
export function dropPhotos(book, ids) {
  const s = new Set(ids); return { ...book, photos: book.photos.filter(p => !s.has(p.id)), pages: book.pages.map(p => p.items.some(i => s.has(i.photo)) ? dropItems(p, p.items.filter(i => s.has(i.photo)).map(i => i.id)) : p) };
}

/** 判型・余白・開きなどを変える。ひな形のままの枠は自動で合う。手で動かした枠は、版面に対する割合を保って移す */
export function reshape(book, patch) {
  const next = { ...book, ...patch };
  if (patch.size || patch.stitch) { // 余白が初期値のままなら、新しい初期値にそろえる
    const d0 = defMargin(book.size, book.stitch); if (!patch.margin && d0.out === book.margin.out && d0.in === book.margin.in) next.margin = defMargin(next.size, next.stitch);
  }
  const at = new Map(slotsOf(book.pages).map(s => [s.page.id, s.no]));
  next.pages = book.pages.map(p => {
    if (!p.items.some(i => i.moved)) return p; const no = at.get(p.id), A = bodyOf(book, p, no), B = bodyOf(next, p, no), fx = B.w / A.w, fy = B.h / A.h;
    return { ...p, items: p.items.map(i => i.moved ? { ...i, x: r2(B.x + (i.x - A.x) * fx), y: r2(B.y + (i.y - A.y) * fy), w: r2(i.w * fx), h: r2(i.h * fy) } : i) };
  });
  return next;
}

/* ---------- 写真の並び ---------- */
const nat = new Intl.Collator("ja", { numeric: true, sensitivity: "base" });
export function sorted(photos, { by, desc }) {
  const n = photos.map((p, i) => [p, i]), name = (a, b) => nat.compare(a[0].name, b[0].name);
  if (by === "at") n.sort((a, b) => (a[0].at < b[0].at ? -1 : a[0].at > b[0].at ? 1 : 0) || name(a, b) || a[1] - b[1]); else if (by === "name") n.sort((a, b) => name(a, b) || a[1] - b[1]);
  const r = n.map(q => q[0]); return desc ? r.reverse() : r;
}

/* ---------- 自動配置 ---------- */
/** o = { count, title, colophon, style, append }。戻り値 { pages: 新しいページ, total, want } か null */
export function autoPages(book, photos, o) {
  if (!photos.length) return null;
  const base = o.append ? countPages(slotsOf(book.pages)) : 0, head = o.title ? 1 : 0, tail = o.colophon ? 1 : 0, r = planNear(book, photos, base + head + 1, base + o.count - tail, o.style); if (!r) return null;
  const pages = []; let i = 0; if (o.title) pages.push(newPage(10, [], [newText("title", book.bind, { text: book.name })]));
  for (const t of r.units) { const n = TPL[t].n; pages.push(newPage(t, photos.slice(i, i + n).map(p => p.id))); i += n; }
  if (o.colophon) pages.push(newPage(10, [], [newText("colophon", book.bind, { text: colophonText(book) })]));
  return { pages, total: r.last + tail - base, want: o.count };
}

/* ---------- 読み込んだ本を確かめる ----------
   ファイルから来た値は信じない。形と範囲を直し、足りないものは初期値で埋める */
const num = (v, a, b, d) => Number.isFinite(v) ? clamp(v, a, b) : d, txt = (v, n, d = "") => typeof v === "string" ? v.slice(0, n) : d, hexc = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d, pick = (v, L, d) => L.includes(v) ? v : d, isId = v => typeof v === "string" && /^[\w-]{1,60}$/.test(v), isHash = v => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const MIME = ["image/jpeg", "image/png", "image/webp"], pix = q => ({ hash: q.hash, type: pick(q.type, MIME, MIME[0]), w: num(q.w, 1, 1e5, 1), h: num(q.h, 1, 1e5, 1), orient: pick(q.orient, [1, 2, 3, 4, 5, 6, 7, 8], 1), icc: pick(q.icc, ["srgb", "other"], null), comps: num(q.comps, 0, 4, 0), bits: num(q.bits, 0, 16, 8), bytes: num(q.bytes, 0, 1e12, 0) });
export function tidy(b) {
  if (!b || typeof b !== "object" || !Array.isArray(b.photos) || !Array.isArray(b.pages)) throw new Error("本の中身を読めませんでした");
  const size = sizeOf(pick(b.size?.preset, Object.keys(SIZES), "A4"), b.size?.dir), stitch = pick(b.stitch, ["flat", "saddle"], "flat"), bind = pick(b.bind, ["left", "right"], "left"), dm = defMargin(size, stitch), half = Math.min(size.w, size.h) * .4;
  const mg = m => m && typeof m === "object" ? { out: num(m.out, 0, half, dm.out), in: num(m.in, 0, half, dm.in) } : null, ids = new Set(), fresh = i => { const v = isId(i) && !ids.has(i) ? i : uid(); ids.add(v); return v; };
  const photos = b.photos.slice(0, MAXN * 2).filter(p => p && isId(p.id) && isHash(p.hash)).map(p => ({ id: fresh(p.id), ...pix(p), name: txt(p.name, 200, "写真"), turn: pick(p.turn, [0, 90, 180, 270], 0), at: txt(p.at, 40), atFrom: pick(p.atFrom, ["exif", "file"], "file"), cam: { ...(txt(p.cam?.model, 80) && { model: txt(p.cam.model, 80) }), ...(txt(p.cam?.lens, 120) && { lens: txt(p.cam.lens, 120) }), ...Object.fromEntries(["f", "t", "iso"].filter(k => p.cam?.[k] > 0 && Number.isFinite(p.cam[k])).map(k => [k, p.cam[k]])) }, ...(p.alpha ? { alpha: true } : {}), rate: pick(p.rate, [0, 1, 2, 3], 0), edit: p.edit && isHash(p.edit.hash) ? { ...pix(p.edit), at: num(p.edit.at, 0, 1e15, 0) } : null }));
  const has = new Set(photos.map(p => p.id)), fonts = {}; for (const [k, v] of Object.entries(b.fonts || {}).slice(0, 50)) if (/^u:[0-9a-f]{64}$/.test(k)) fonts[k] = txt(v, 100);
  const pages = b.pages.slice(0, MAXP * 2).filter(p => p && Array.isArray(p.items)).map(p => {
    const tpl = TPL[p.tpl] ? p.tpl : 10, own = new Set(p.items.map(i => i?.id)), at = i => ({ x: num(i.x, -2000, 2000, 0), y: num(i.y, -2000, 2000, 0), w: num(i.w, 0, 2000, 40), h: num(i.h, 0, 2000, 20), moved: !!i.moved });
    return { id: fresh(p.id), span: TPL[tpl].span, tpl, bg: hexc(p.bg, null), margin: mg(p.margin), items: p.items.slice(0, 60).filter(i => i && isId(i.id)).map(i => i.type === "text"
      ? { id: i.id, type: "text", role: pick(i.role, Object.keys(ROLE), "free"), for: own.has(i.for) ? i.for : null, ...at(i), text: txt(i.text, 20000), vert: !!i.vert, font: FONTS[i.font] || /^u:[0-9a-f]{64}$/.test(i.font) ? i.font : "zengo", weight: weightOf(i.font, i.weight), size: num(i.size, 4, 200, 10), lead: num(i.lead, 100, 400, 180), track: num(i.track, -100, 500, 0), align: pick(i.align, ["start", "center", "end", "justify"], "start"), color: hexc(i.color, "#16181d") }
      : { id: i.id, type: "photo", slot: num(i.slot, 0, 9, 0) | 0, ...at(i), photo: has.has(i.photo) ? i.photo : null, fit: pick(i.fit, ["auto", "cover", "contain"], "auto"), z: num(i.z, 1, 4, 1), cx: num(i.cx, 0, 1, .5), cy: num(i.cy, 0, 1, .5) }) };
  });
  return { v: 1, id: isId(b.id) ? b.id : uid(), name: txt(b.name, 120, "無題の本") || "無題の本", author: txt(b.author, 120), size, bind, stitch, margin: mg(b.margin) || dm, gap: num(b.gap, 0, 20, 4), bg: hexc(b.bg, "#ffffff"), sort: { by: pick(b.sort?.by, ["at", "name", "in"], "at"), desc: !!b.sort?.desc }, photos, pages, fonts };
}
