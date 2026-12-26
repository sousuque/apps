// 写真の読み込み（Worker とのやりとりと、進み具合の画面）と、一覧の 1 枚ぶんの部品
import { h, icon, pickFiles, fmtBytes } from "./util.js";
import { dialog, toast } from "./ui.js";
import { S, change, photoMap, used } from "./state.js";
import { uid, MAXN, RATE } from "./model.js";
import { hashOf, dimsOf } from "./geom.js";
import { lazy } from "./thumbs.js";

let W, seq = 0; const wait = new Map();
const worker = () => { if (!W) { W = new Worker(new URL("./photo.worker.js", import.meta.url), { type: "module" }); W.onmessage = ({ data: m }) => { const q = wait.get(m.id); if (!q) return; if (m.tick) { q.tick?.(...m.tick); return; } wait.delete(m.id); m.err ? q.rej(Object.assign(new Error(m.err), { why: m.why })) : q.res(m.ok); }; W.onerror = e => { for (const q of wait.values()) q.rej(new Error("読み込みの処理が止まりました")); wait.clear(); W = null; console.error(e.message); }; } return W; };
const call = (msg, tick) => new Promise((res, rej) => { const id = ++seq; wait.set(id, { res, rej, tick }); worker().postMessage({ ...msg, id }); });
export const takePhoto = (file, have = []) => call({ t: "take", file, have });
export const unpack = (file, tick) => call({ t: "unpack", file }, tick);

/** 進み具合のダイアログ。{ tick(割合, 文), done(), stopped } */
export function progress(title, stop) {
  const bar = h("i"), note = h("p", { class: "hint", role: "status" }), st = { stopped: false }, b = h("button", { class: "btn", type: "button" }, "止める");
  const d = h("dialog", { class: "prog confirm", "aria-label": title }, h("h2", {}, title), h("div", { class: "exbar" }, bar), note, h("div", { class: "acts" }, stop && b));
  b.addEventListener("click", () => { st.stopped = true; b.disabled = true; b.textContent = "止めています…"; stop?.(); });
  d.addEventListener("cancel", e => e.preventDefault()); document.body.append(d); d.showModal();
  st.tick = (p, t) => { bar.style.width = p * 100 + "%"; note.textContent = t; }; st.done = () => { d.close(); d.remove(); }; return st;
}
export const pickPhotos = () => pickFiles("image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp");
export function pickFolder() { return new Promise(res => { const i = h("input", { type: "file", webkitdirectory: true, multiple: true, style: "display:none" }); i.addEventListener("change", () => { res([...i.files].filter(isPic)); i.remove(); }); i.addEventListener("cancel", () => { res([]); i.remove(); }); document.body.append(i); i.click(); }); }
const isPic = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|hei[cf]|pef|dng|cr[23]|nef|arw|raf|rw2|orf)$/i.test(f.name);
/** 落とされたもの（フォルダの中も）からファイルを集める */
export async function dropped(dt) {
  const out = [], ents = [...dt.items || []].map(i => i.webkitGetAsEntry?.()).filter(Boolean); if (!ents.length) return [...dt.files];
  const walk = async e => { if (e.isFile) { out.push(await new Promise((r, j) => e.file(r, j))); return; } const rd = e.createReader(); for (;;) { const L = await new Promise((r, j) => rd.readEntries(r, j)); if (!L.length) break; for (const x of L) await walk(x); } };
  for (const e of ents) await walk(e); return out;
}

/** 写真を本に入れる。1 枚ずつ進め、止めてもそこまでの分は残す */
export async function importPhotos(files) {
  const room = MAXN - S.book.photos.length; let L = files.filter(f => isPic(f) || files.length === 1); if (!L.length) { if (files.length) toast("読み込める写真がありませんでした", true); return 0; }
  if (L.length > room) { toast(`1 冊に入れられる写真は ${MAXN} 枚までです。はじめの ${Math.max(0, room)} 枚だけを読み込みます`); L = L.slice(0, Math.max(0, room)); if (!L.length) return 0; }
  try { await navigator.storage?.persist?.(); const e = await navigator.storage.estimate(), need = L.reduce((s, f) => s + f.size, 0) * 1.2, free = e.quota - e.usage; if (free < need && !await dialog({ title: "空きが足りない可能性があります", cls: "confirm", body: h("p", {}, `写真の合計は約 ${fmtBytes(need / 1.2)}、ブラウザの保存領域の空きは ${fmtBytes(free)} です。入るところまで読み込みますか。`), acts: [{ label: "キャンセル", value: null }, { label: "読み込む", cls: "pri", value: true }] })) return 0; } catch { /* 調べられない環境では、そのまま始める */ }
  const id = S.book.id, have = new Set(S.book.photos.map(p => p.hash)), got = [], bad = [], pr = progress("写真を読み込んでいます", () => { }); let dup = 0, full = false;
  for (const [i, f] of L.entries()) {
    if (pr.stopped) break; pr.tick(i / L.length, `${i + 1} / ${L.length} 枚 · ${f.name}`);
    try { const r = await takePhoto(f, [...have]); if (r.dup) dup++; else { have.add(r.photo.hash); S.have?.add(r.photo.hash); got.push({ id: uid(), ...r.photo }); } } catch (e) { bad.push([f.name, e.message]); if (e.why === "quota") { full = true; break; } }
  }
  pr.done(); if (S.book?.id !== id) return 0;
  if (got.length) change({ ...S.book, photos: [...S.book.photos, ...got] }, `写真を ${got.length} 枚読み込み`);
  const more = [dup && `${dup} 枚は、もう入っているため飛ばしました`, pr.stopped && "途中で止めました"].filter(Boolean).join("。");
  if (bad.length) await dialog({ title: full ? "保存領域が足りなくなりました" : "読み込めなかった写真があります", small: `${bad.length} 枚`, body: [h("p", {}, `${got.length} 枚を読み込みました。${more}${full ? "「ファイル > 不採用の写真を本から外す」で空きを作れます。" : ""}`), h("ul", { class: "names" }, bad.map(([n, m]) => h("li", {}, n, h("small", {}, m))))], acts: [{ label: "閉じる", cls: "pri" }] });
  else toast(`写真を ${got.length} 枚読み込みました${more ? "。" + more : ""}`);
  return got.length;
}

/* ---------- 一覧の 1 枚 ---------- */
export const RICON = ["none", "yes", "hold", "no"];
export function cell(p, tag = "button") {
  const img = h("img", { alt: p.name, draggable: "false" }), rt = h("span", { class: "rt" }), us = h("span", { class: "us", title: "使用回数" });
  const e = h(tag, { class: "ph", type: tag === "button" ? "button" : null, "data-id": p.id }, img, rt, us); e.upd = q => {
    const d = dimsOf(q), n = used().get(q.id) || 0; lazy(img, hashOf(q)); img.style.transform = q.turn ? `rotate(${q.turn}deg)${q.turn % 180 ? ` scale(${Math.min(d.w / d.h, d.h / d.w).toFixed(3)})` : ""}` : "";
    e.className = "ph r" + q.rate; e.style.setProperty("--a", (d.w / d.h).toFixed(3)); if (rt.dataset.r !== String(q.rate)) { rt.dataset.r = q.rate; rt.innerHTML = q.rate ? icon(RICON[q.rate]) : ""; rt.hidden = !q.rate; } us.hidden = !n; us.textContent = n; e.title = `${q.name}（${RATE[q.rate]}${n ? `・${n} 回使用` : ""}）`;
  }; e.upd(p); return e;
}
/** 一覧を、今の並びに合わせる。変わっていない要素は使い回す */
export function syncCells(box, list, mark) {
  const old = new Map([...box.children].filter(c => c.dataset.id).map(c => [c.dataset.id, c])), m = photoMap(); let at = null; box.querySelector(":scope>.empty")?.remove();
  for (const p of list) { let c = old.get(p.id); if (c) { old.delete(p.id); c.upd(m.get(p.id)); } else c = cell(p); const next = at ? at.nextSibling : box.firstChild; if (next !== c) box.insertBefore(c, next); at = c; mark?.(c, p); }
  for (const c of old.values()) c.remove();
}
export const empty = (box, ...kids) => { if (!box.querySelector(":scope>.empty")) box.append(h("div", { class: "empty" }, kids)); };
