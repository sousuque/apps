// ほかのアプリとのつなぎ：Imagedit で写真を直す、PrintFit PDF に送る、Glyphia の書体を受け取る（../applink.js）、作品の保護（../keep.js）
import { S, change, openBook, save, redraw, photoOf, bumpFaces } from "./state.js";
import { idb, hashesOf, getBlob } from "./store.js";
import { toast } from "./ui.js";
import { takePhoto } from "./photos.js";
import { tidy, uid } from "./model.js";
import { hashOf } from "./geom.js";
import { linkPdf, keepFont, swapFonts } from "./dialogs.js";

export const Link = window.AppLink?.ok ? window.AppLink : null, Keep = window.AppKeep?.ok ? window.AppKeep : null;
const has = a => !!Link?.NAMES[a];
export const imagedit = () => has("imagedit") && has("folia");
export const printfit = () => has("printfitpdf") && has("folia");
export const sendPdf = () => Link.send("printfitpdf");

/** Imagedit に写真を渡す。何度直しても同じ写真だと分かるように、合言葉は変えない */
export async function toImagedit(p) {
  if (!p || !Link) return; const b = await getBlob(hashOf(p)); if (!b) { toast("元の写真が端末に見つからないため、直せません", true); return; } if (!await save()) { toast("本を保存できなかったため、送れませんでした", true); return; }
  const ext = { "image/png": ".png", "image/webp": ".webp" }[b.type] || ".jpg", r = await Link.edit({ app: "imagedit", doc: "", sub: null, opts: { size: 0 }, key: `folia:${S.book.id}:${p.id}`, back: { app: "folia", project: S.book.id, name: S.book.name, media: p.id }, extra: { file: new File([b], p.name.replace(/\.[^.]+$/, "") + ext, { type: b.type }), photo: { orig: !p.edit } } });
  if (r === "tab") toast("開いている Imagedit のタブで直せます"); else if (r === "blocked") toast("新しいタブを開けませんでした。ポップアップを許してください", true);
}
/** 直した写真が届いた。元の写真は残し、使っている枠の位置と大きさはそのままにする */
async function receive(it) {
  const p = photoOf(it.media); if (!p || !it.file) { toast("直した写真の戻り先が見つかりませんでした", true); return; } const r = await takePhoto(it.file), q = r.photo; if (S.book?.id !== it.project) return false;
  S.have?.add(q.hash); const edit = q.hash === p.hash ? null : { hash: q.hash, type: q.type, w: q.w, h: q.h, orient: q.orient, icc: q.icc, comps: q.comps, bits: q.bits, bytes: q.bytes, at: Date.now() }; if ((p.edit?.hash || null) !== (edit?.hash || null)) change({ ...S.book, photos: S.book.photos.map(x => x.id === p.id ? { ...x, edit, ...(q.alpha ? { alpha: true } : {}) } : x) }, "Imagedit で直す");
  toast(`「${p.name}」を差し替えました`); return await save() !== false;
}
/** 書体が届いた。端末に入れ、どの本でも使えるようにする。同じ作品から前に届いた書体を今の本で使っていれば、入れ替える */
async function receiveFont(it) {
  const app = Link.NAMES[it.from?.app] || "", f = Link.font(it.font); if (!f) { toast(`${app} の書体を読み込めませんでした`, true); return true; }
  const r = await keepFont(new Uint8Array(await f.file.arrayBuffer()), f.file.name || "font.otf", { name: f.name, link: { app: String(it.from.app), doc: String(it.from.doc), ...(it.from.sub ? { sub: String(it.from.sub) } : {}) } });
  if (!r) { toast("書体を保存できませんでした（保存領域が足りない可能性があります）", true); return false; } if (r.why) { toast(`${app}「${f.name}」は使えません：${r.why}`, true); return true; }
  if (!S.book) { toast(`${app} の書体「${r.name}」を足しました。どの本でも使えます`); return true; }
  const n = swapFonts(r.id); fontsChanged(); bumpFaces(); toast(n ? `「${r.name}」を新しいものに入れ替えました（${n} か所）` : `${app} の書体「${r.name}」を足しました。文字を選ぶと、書体の一覧から使えます`); return !n || await save() !== false;
}
/* 裏のタブは返事が遅れて、送った側が待たずに置いていくことがある。知らせが来たとき・タブに戻ったときに、届いているものを受け取る。
   受け取れなかったものを何度も試さないように、1 つにつき 1 度だけにする（タブに戻ったときは、もう一度試す） */
const tried = new Set(); let canTake = () => false, fontsChanged = () => { };
async function pickUp() { const L = (await Link.inbox().catch(() => [])).filter(it => !tried.has(it.id) && canTake(it)); if (!L.length) return; for (const it of L) tried.add(it.id); Link.drain(); }
export function init({ home, reopen, afterRestore, busy, fonts }) {
  fontsChanged = fonts; canTake = it => it.kind === "font" ? !busy() : !!S.book && !busy() && it.kind === "update" && it.project === S.book.id;
  if (Link) document.addEventListener("visibilitychange", () => { if (!document.hidden) { tried.clear(); pickUp(); } });
  Link?.init({
    app: "folia", slot: "#exp", toast, current: () => S.book ? { doc: S.book.id, name: S.book.name } : null, check: () => S.book?.pages.length ? "" : "先にページを作ってください", save, open: () => false,
    options: last => [{ k: "unit", label: "単位", v: last.unit || "single", list: [["single", "1 ページずつ"], ["spread", "見開き"]] }, { k: "bleed", label: "塗り足し", v: last.bleed ?? 0, list: [[0, "なし"], [3, "3 mm"]] }],
    render: async (q, job) => { const r = await linkPdf(q.opts, job); if (r.blob.size > 300e6) toast("300 MB を超えています。PrintFit PDF で開けないことがあります"); return r; },
    canTake, receive: it => it.kind === "font" ? receiveFont(it) : receive(it), changed: pickUp, free: ["font"],
  });
  Link?.drain(); // 書体は、本を開いていなくても受け取る
  Keep?.init({
    app: "folia", toast, words: [["別の作品", "別の本"], ["作品", "本"]], current: () => S.book ? { doc: S.book.id, name: S.book.name } : null, save: async () => { const r = await save(); return r !== false; },
    async snap(doc, live) { const rec = live && S.book?.id === doc ? { book: S.book, at: Date.now() } : await idb.get("books", doc); if (!rec) return null; const n = rec.book.pages.reduce((s, p) => s + p.span, 0); return { at: rec.at, title: rec.book.name, info: `${n} ページ・写真 ${rec.book.photos.length} 枚`, thumb: rec.thumb || null, data: JSON.stringify(rec.book), refs: [...hashesOf(rec.book)] }; },
    reload: async doc => { const rec = await idb.get("books", doc); if (!rec) return false; openBook(rec.book); await reopen(); redraw(); return true; },
    async restore({ doc, title, data }, copy) { const b = tidy(JSON.parse(data)); if (copy) { const c = { ...b, id: uid(), name: (title || b.name) + " のコピー" }; await idb.put("books", { id: c.id, name: c.name, at: Date.now(), book: c, thumb: null }); await afterRestore(c.id); return true; } if (S.book?.id === doc) { change({ ...b, id: doc }, "版に戻す"); return await save() !== false; } await idb.put("books", { ...(await idb.get("books", doc)), at: Date.now(), book: { ...b, id: doc } }); return true; },
    home,
  });
}
export const drain = () => Link?.drain();
export const refs = async () => { try { return Keep ? await Keep.refs() : new Set(); } catch { return new Set(); } };
