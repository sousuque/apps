// 作品の状態・履歴・自動保存
import { uid, h, normalizeImage } from "./util.js";
import { idb, ls } from "./store.js";
import { openPdf, readOutline, drawPage } from "./pdf.js";

export const D = {
  id: null, state: null, hist: [], hi: -1, created: 0,
  srcs: new Map(),   // id → { bytes, name, enc, pw, pdf, pages: Map }
  assets: new Map(), // id → { bytes, type, w, h, url }
  hold: false,       // ドラッグ中は保存を待つ
  link: null,        // PrintFit PDF から直しを頼まれた作品だけ { key: 合言葉, was: 受け取ったときのページの id }
};
const subs = {};
export const on = (ev, f) => { (subs[ev] ||= []).push(f); };
export const emit = (ev, a) => (subs[ev] || []).forEach(f => f(a));

export const defaultDeco = () => ({
  num: { on: false, pos: "bc", fmt: "n", start: 1, from: 1, size: 10, color: "#16181d", margin: 28 },
  hf: { on: false, hl: "", hc: "", hr: "", fl: "", fc: "", fr: "", size: 9, color: "#666c75", margin: 28, skipFirst: false },
  wm: { on: false, text: "社外秘", size: 72, angle: 45, color: "#a3312a", op: .15, tile: false, back: false },
});

/* ---------- 状態を変える ---------- */
/** 履歴に残さずに変える（動かしている間） */
export function live(st) { D.state = st; emit("change"); schedule(); }
/** 今の状態を履歴に 1 つ残す */
export function commit(label, st) {
  if (st) D.state = st;
  if (D.hist[D.hi]?.state !== D.state) {
    D.hist.length = D.hi + 1; D.hist.push({ label, state: D.state });
    if (D.hist.length > 101) D.hist.shift(); D.hi = D.hist.length - 1;
  }
  emit("change"); emit("commit"); schedule();
}
/** 動かす前に戻す */
export function revert() { D.state = D.hist[D.hi].state; emit("change"); }
export const canUndo = () => D.hi > 0, canRedo = () => D.hi < D.hist.length - 1;
export function travel(n) {
  const i = D.hi + n; if (i < 0 || i >= D.hist.length) return;
  D.hi = i; D.state = D.hist[i].state; emit("change"); emit("commit"); emit("travel"); schedule();
}
export const pageIdx = id => D.state.pages.findIndex(p => p.id === id);
export const mapPage = (st, id, f) => ({ ...st, pages: st.pages.map(p => p.id === id ? f(p) : p) });
export const patchObjs = (st, pid, ids, f) => mapPage(st, pid, p => ({ ...p, objs: p.objs.map(o => ids.has(o.id) ? f(o) : o) }));
export const addObj = (st, pid, ...os) => mapPage(st, pid, p => ({ ...p, objs: [...p.objs, ...os] }));
export const dropObjs = (st, pid, ids) => mapPage(st, pid, p => ({ ...p, objs: p.objs.filter(o => !ids.has(o.id)) }));

/* ---------- 画像 ---------- */
export function assetUrl(id) { const a = D.assets.get(id); return a ? a.url ||= URL.createObjectURL(new Blob([a.bytes], { type: a.type })) : ""; }
export async function addAsset(file) { const id = "a" + uid(); D.assets.set(id, await normalizeImage(file)); return id; }

/* ---------- 元の PDF ---------- */
/** pdf.js のページ。1 度開いたら覚えておく */
export function srcPage(p) {
  const s = D.srcs.get(p.src); if (!s) return Promise.reject(new Error("元の PDF がありません"));
  let q = s.pages.get(p.index); if (!q) s.pages.set(p.index, q = s.pdf.getPage(p.index + 1)); return q;
}
/** バイト列を元の PDF として足し、ページとしおりを返す */
export async function addSource(bytes, name, pw, pdf) {
  pdf ||= await openPdf(bytes, pw); const id = "s" + uid(), src = { bytes, name, enc: pw != null, pw, pdf, pages: new Map() }; D.srcs.set(id, src);
  const pages = [];
  for (let i = 0; i < pdf.numPages; i++) {
    const g = await pdf.getPage(i + 1), [x0, y0, x1, y1] = g.view; src.pages.set(i, Promise.resolve(g));
    pages.push({ id: uid(), src: id, index: i, w: x1 - x0, h: y1 - y0, box: [x0, y0, x1, y1], rot: ((g.rotate % 360) + 360) % 360, objs: [] });
  }
  const conv = L => L.map(n => ({ id: uid(), title: n.title, page: pages[n.page]?.id ?? null, children: conv(n.children) }));
  let meta = {}; try { const { info } = await pdf.getMetadata(); meta = { title: info.Title || "", author: info.Author || "", subject: info.Subject || "", keywords: info.Keywords || "" }; } catch { /* 情報のない PDF */ }
  return { id, pages, outline: conv(await readOutline(pdf)), meta };
}
export const blankPage = (w = 595.28, hh = 841.89) => ({ id: uid(), src: null, index: 0, w, h: hh, box: [0, 0, w, hh], rot: 0, objs: [] });

/* ---------- 作品 ---------- */
export function closeDoc() {
  clearTimeout(timer);
  for (const s of D.srcs.values()) s.pdf?.loadingTask?.destroy?.().catch(() => {});
  for (const a of D.assets.values()) if (a.url) URL.revokeObjectURL(a.url);
  D.srcs.clear(); D.assets.clear(); D.id = D.state = D.link = null; D.hist = []; D.hi = -1; saved = new Set(); ls.del("open");
}
/** 使っていない部品は集めたまま。parts は addSource の結果の並び */
export function newDoc(name, parts, link) {
  const many = parts.length > 1;
  const outline = parts.flatMap(p => many && p.title ? [{ id: uid(), title: p.title, page: p.pages[0]?.id ?? null, children: p.outline || [] }] : p.outline || []);
  D.id = uid(); D.created = Date.now(); D.link = link || null;
  D.state = { name, pages: parts.flatMap(p => p.pages), outline, deco: defaultDeco(), meta: { title: "", author: "", subject: "", keywords: "", ...(parts[0]?.meta || {}) } };
  D.hist = [{ label: "読み込み", state: D.state }]; D.hi = 0; schedule();
}

/* ---------- 自動保存：最後の操作から 1.5 秒 ---------- */
let timer = 0, saved = new Set(), busy = null, dirty = false;
function schedule() { dirty = true; emit("save", "busy"); clearTimeout(timer); timer = setTimeout(flush, 1500); }
export async function flush() {
  clearTimeout(timer); if (!D.state || !dirty) return true;
  if (D.hold) { timer = setTimeout(flush, 500); return true; }
  if (busy) { await busy; return flush(); }
  busy = save(); try { return await busy; } finally { busy = null; }
}
async function save() {
  dirty = false; const id = D.id, st = D.state;
  try {
    // 取り消しで戻れるものも含めて残す。次に開いたとき、使っていないものは読まれず、保存のときに消える
    const ids = [...D.srcs.keys(), ...D.assets.keys()], put = [];
    for (const k of ids) if (!saved.has(k)) { const s = D.srcs.get(k), a = D.assets.get(k); put.push([k, s ? { bytes: s.bytes, name: s.name, enc: s.enc } : { bytes: a.bytes, type: a.type, w: a.w, h: a.h }]); }
    const old = await idb.get("docs", id); let drop = (old?.blobs || []).filter(k => !ids.includes(k));
    if (drop.length) { const others = new Set((await idb.all("docs")).filter(d => d.id !== id).flatMap(d => d.blobs)); drop = drop.filter(k => !others.has(k)); }
    let size = 0; for (const s of D.srcs.values()) size += s.bytes.length; for (const a of D.assets.values()) size += a.bytes.length;
    const rec = { id, name: st.name, at: Date.now(), created: D.created, state: st, n: st.pages.length, size, blobs: ids, thumb: await makeThumb(st), ...(D.link ? { link: D.link } : {}) };
    if (D.id !== id) return true;
    await idb.saveDoc(rec, put, drop); put.forEach(([k]) => saved.add(k)); ls.set("open", id); emit("save", dirty ? "busy" : "ok"); return true;
  } catch (e) { console.warn("保存できませんでした", e); dirty = true; emit("save", "err"); return false; }
}
/** 見本。パスワード付きの PDF は、中身が見えてしまうので作らない */
async function makeThumb(st) {
  const p = st.pages[0]; if (!p?.src || D.srcs.get(p.src)?.enc) return null;
  try { const c = await drawPage(await srcPage(p), p.rot, 240 / Math.max(p.w, p.h)).promise; return c.toDataURL("image/jpeg", .7); } catch { return null; }
}
document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
addEventListener("pagehide", flush);

/** 保存した作品を開く。askPw(name, wrong) はパスワードを聞き、やめたら null */
export async function loadDoc(id, askPw) {
  const rec = await idb.get("docs", id); if (!rec) throw new Error("作品が見つかりません");
  const st = rec.state, need = new Set(); st.pages.forEach(p => { if (p.src) need.add(p.src); if (p.scan) need.add(p.scan.asset); p.objs.forEach(o => o.asset && need.add(o.asset)); });
  const srcs = new Map(), assets = new Map();
  for (const k of need) {
    const b = await idb.get("blobs", k); if (!b) throw new Error("作品の中身が見つかりません");
    if (k[0] === "a") { assets.set(k, b); continue; }
    let pw, wrong = false, pdf;
    for (;;) { if (b.enc) { pw = await askPw(b.name, wrong); if (pw == null) return false; } try { pdf = await openPdf(b.bytes, pw); break; } catch (e) { if (!b.enc || e.wrong == null) throw e; wrong = true; } }
    srcs.set(k, { ...b, pw, pdf, pages: new Map() });
  }
  closeDoc(); D.id = id; D.created = rec.created; D.link = rec.link || null; D.srcs = srcs; D.assets = assets; saved = new Set(need);
  const def = defaultDeco(); D.state = { ...st, deco: { num: { ...def.num, ...st.deco.num }, hf: { ...def.hf, ...st.deco.hf }, wm: { ...def.wm, ...st.deco.wm } } };
  D.hist = [{ label: "読み込み", state: D.state }]; D.hi = 0; dirty = false; ls.set("open", id); emit("save", "ok"); return true;
}
