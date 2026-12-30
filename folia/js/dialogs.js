// ダイアログ：書き出し・自動配置・検査・使用量・書体・配色・キーの一覧
import { h, fmtBytes, safeName, download, pickFiles, keyLabel } from "./util.js";
import { dialog, chips, toast } from "./ui.js";
import { S, change, slots, total, layout, photosInOrder, used, photoOf } from "./state.js";
import { autoPages, dropPhotos, MAXP } from "./model.js";
import { STYLES, suggestPages } from "./auto.js";
import { countPages, slotsOf, parseRange, r2, sizeLabel } from "./geom.js";
import { checkBook, KINDS } from "./check.js";
import { embedReason, Face, faceKey } from "./type.js";
import { ls, idb, tx, usage, hashesOf } from "./store.js";
import { isLost, forget } from "./faces.js";
import { progress } from "./photos.js";
import { tplSvg } from "./panels.js";

const field = (label, ...kids) => h("div", { class: "field" }, h("span", {}, label), h("div", { class: "fbody" }, kids));
const pickOne = (o, k, opts, on) => chips({ opts, get: () => o[k], set: v => { o[k] = v; on?.(); } });

/* ---------- 検査 ---------- */
/** 元の写真が端末にあるもの（S.have）を調べ直す */
export const refreshHave = async () => { try { S.have = new Set(await idb.keys("blobs")); } catch { S.have = null; } };
export const lostFont = t => isLost(faceKey(t.font, t.weight));
export const inspect = (o = {}) => checkBook(S.book, slots(), layout, { lost: p => !!S.have && !S.have.has(p.edit ? p.edit.hash : p.hash), lostFont, ...o });
function issueList(L, go) {
  if (!L.length) return h("p", { class: "hint", role: "status" }, "気になる所はありません。"); const box = h("div", { class: "issues", role: "list" });
  for (const i of L) { const b = h("button", { class: "iss", type: "button", role: "listitem" }, h("b", {}, i.label ? i.label + " ページ" : "本全体"), h("span", {}, KINDS[i.k]), h("small", {}, i.text)); b.addEventListener("click", () => go(i)); box.append(b); if (i.fix) box.append(h("div", { style: "padding:6px 0 10px" }, h("button", { class: "link", type: "button", onclick: () => go(i, true) }, `末尾に白ページを ${i.fix} 枚足す`))); }
  return box;
}
let jump = () => { }, blanks = () => { }; export const init = o => { jump = o.jump; blanks = o.blanks; };
export async function showIssues() { const L = inspect(); let to = null, ctl; await dialog({ title: "検査", small: L.length ? `${L.length} 件` : "", body: [h("p", { class: "hint" }, "印刷用 PDF を書き出すときに気を付ける所です。押すと、その場所へ移ります。"), issueList(L, (i, fix) => { to = [i, fix]; ctl.close(null); })], acts: [{ label: "閉じる", cls: "pri" }], ready: c => { ctl = c; } }); if (to) to[1] ? blanks(to[0].fix) : jump(to[0]); }

/* ---------- 書き出し ---------- */
const DEF = { kind: "print", unit: "single", bleed: 3, marks: false, dpi: 350, vunit: "spread", iunit: "single", itype: "image/jpeg", idpi: 300 };
let busy = false; export const exporting = () => busy;
const range = o => { const t = total(), r = parseRange(o.pages || "", t); return r === undefined ? undefined : r && [...r]; };
/** 設定から、Worker に渡す仕事を作る */
function jobOf(o) {
  const n = safeName(S.book.name), pages = range(o);
  if (o.kind === "print") return { job: "pdf", name: n + ".pdf", type: ["PDF", "application/pdf", ".pdf"], opts: { unit: o.unit, bleed: o.bleed, marks: o.marks, dpi: o.dpi, quality: .95, pages, view: null } };
  if (o.kind === "screen") return { job: "pdf", name: n + "_画面用.pdf", type: ["PDF", "application/pdf", ".pdf"], opts: { unit: o.vunit, bleed: 0, marks: false, dpi: 150, quality: .8, pages, view: o.vunit } };
  const many = (pages ? pages.length : total()) > 1, ext = o.itype === "image/png" ? ".png" : ".jpg"; return { job: "images", name: many ? n + "_ページ画像.zip" : n + ext, type: many ? ["ZIP", "application/zip", ".zip"] : ["画像", o.itype, ext], opts: { unit: o.iunit, pages, dpi: o.idpi, type: o.itype, quality: .92, base: n } };
}
/** Worker で書き出す。戻り値は done の知らせ。止めたら null */
export function runJob(j, { handle = null, tick, signal } = {}) {
  return new Promise((res, rej) => {
    busy = true; const w = new Worker(new URL("./export.worker.js", import.meta.url), { type: "module" }), end = f => { busy = false; w.terminate(); f(); };
    signal?.addEventListener("abort", () => { w.postMessage({ t: "stop" }); }); w.onerror = e => end(() => rej(new Error(e.message || "書き出しの処理が止まりました")));
    w.onmessage = ({ data: m }) => { if (m.t === "tick") tick?.(m); else if (m.t === "done") end(() => res(m)); else if (m.t === "stopped") end(() => res(null)); else end(() => { console.error(m.stack || m.msg); rej(new Error(m.msg)); }); };
    w.postMessage({ job: j.job, book: S.book, opts: j.opts, handle });
  });
}
/** 保存先を選ぶ（Chrome・Edge）。やめたら undefined、選べないブラウザでは null */
async function pickSave(name, [desc, mime, ext]) { if (!window.showSaveFilePicker) return null; try { return await showSaveFilePicker({ suggestedName: name, types: [{ description: desc, accept: { [mime]: [ext] } }] }); } catch (e) { if (e.name === "AbortError") return undefined; console.warn(e); return null; } }
export async function doExport(j, title = "書き出しています") {
  const handle = await pickSave(j.name, j.type); if (handle === undefined) return false; const ac = new AbortController(), pr = progress(title, () => ac.abort()), t0 = Date.now();
  try {
    const r = await runJob(j, { handle, signal: ac.signal, tick: m => { const p = m.i / m.n, left = m.i > 1 ? Math.round((Date.now() - t0) / m.i * (m.n - m.i) / 1000) : 0; pr.tick(p, j.job === "folia" ? `写真 ${m.i + 1} / ${m.n}` : `${m.nos.join("–")} ページ（${m.i + 1} / ${m.n}）${left > 2 ? `　残り およそ ${left > 90 ? Math.ceil(left / 60) + " 分" : left + " 秒"}` : ""}`); } });
    pr.done(); if (!r) { toast("書き出しを止めました"); return null; } if (r.blob) download(r.blob, j.name);
    if (r.lost.length) await dialog({ title: "書き出しました", small: fmtBytes(r.size || 0), body: [h("p", {}, j.job === "folia" ? "次の写真は、元のファイルが端末に見つからなかったため、入っていません。" : "次の写真は、元のファイルが端末に見つからなかったため、縮小した画像で書き出しました。"), h("ul", { class: "names" }, r.lost.map(n => h("li", {}, n)))], acts: [{ label: "閉じる", cls: "pri" }] }); else toast(`「${handle?.name || j.name}」を書き出しました（${fmtBytes(r.size || (await handle?.getFile())?.size || 0)}）`);
    return r;
  } catch (e) { pr.done(); await dialog({ title: "書き出せませんでした", cls: "confirm", body: h("p", {}, e.message), acts: [{ label: "閉じる", cls: "pri" }] }); return null; }
}
export async function exportDlg(link) {
  if (!S.book.pages.length) { toast("先にページを作ってください（全体 > 自動で並べる）"); return; } await refreshHave();
  const o = { ...DEF, ...ls.get("export", {}), pages: "" }, rows = {}, list = h("div"), sum = h("p", { class: "hint" }), rg = h("input", { class: "in", placeholder: `すべて（例: 1-8, 12）`, "aria-label": "ページの範囲", spellcheck: "false" }), bad = h("p", { class: "hint bad", hidden: true }, "ページの範囲を読めません。「1-8, 12」のように書いてください"); let to = null, ctl = null;
  const upd = () => {
    ls.set("export", { ...o, pages: undefined }); const k = o.kind; for (const [n, e] of Object.entries(rows)) e.hidden = !n.startsWith(k); const r = range(o); bad.hidden = r !== undefined; const L = inspect({ mode: k === "print" ? "print" : "screen", minDpi: k === "print" ? 200 : k === "screen" ? 150 : o.idpi * .67 }).filter(i => !r || !i.no || r.includes(i.no));
    const { w, h: H } = S.book.size, u = k === "print" ? o.unit : k === "screen" ? o.vunit : o.iunit, m = k !== "print" ? 0 : o.marks ? 15 : o.bleed, one = `${r2(w + m * 2)} × ${r2(H + m * 2)} mm`; sum.textContent = `仕上がり ${sizeLabel(S.book.size)}（${w} × ${H} mm）・${total()} ページ。` + (k === "image" ? `1 枚 ${Math.round(w * (u === "spread" ? 2 : 1) * o.idpi / 25.4)} × ${Math.round(H * o.idpi / 25.4)} 画素` : `紙の大きさ ${u === "spread" ? `${r2(w * 2 + m * 2)} × ${r2(H + m * 2)} mm（見開き）` : one}`); if (ctl) ctl.small(L.length ? `注意 ${L.length} 件` : "");
    list.replaceChildren(h("span", { style: "font-size:13px;color:var(--mute);letter-spacing:.1em" }, "検査"), issueList(L, (i, fix) => { to = [i, fix]; ctl.close("jump"); })); const go = document.querySelector("dialog[open] .acts .pri"); if (go) go.disabled = r === undefined; for (const c of cs) c.refresh();
  }, cs = [], ch = (k, opts) => { const c = pickOne(o, k, opts, () => upd()); cs.push(c); return c.el; }; rg.addEventListener("input", () => { o.pages = rg.value; upd(); });
  rows.print1 = field("単位", ch("unit", [["single", "1 ページずつ"], ["spread", "見開き"]]), h("p", { class: "hint" }, "見開きは読む順の並びです。中とじの面付けは、PrintFit PDF の「冊子にする」で行えます。")); rows.print2 = field("塗り足しとトンボ", ch("bleed", [[3, "塗り足し 3 mm"], [0, "塗り足しなし"]]), ch("marks", [[true, "トンボあり"], [false, "トンボなし"]])); rows.print3 = field("写真の解像度", ch("dpi", [[350, "350 dpi まで"], [0, "元の画素のまま"]]), h("p", { class: "hint" }, "色は RGB（sRGB）です。CMYK だけを受け付ける印刷所では、変換が必要です。"));
  rows.screen1 = field("単位", ch("vunit", [["spread", "見開き"], ["single", "1 ページずつ"]]), h("p", { class: "hint" }, "塗り足しとトンボは付きません。写真は 150 dpi までに縮めます。")); rows.image1 = field("単位", ch("iunit", [["single", "1 ページずつ"], ["spread", "見開き"]])); rows.image2 = field("形式", ch("itype", [["image/jpeg", "JPEG"], ["image/png", "PNG"]])); rows.image3 = field("解像度", ch("idpi", [[72, "72"], [150, "150"], [300, "300"], [350, "350 dpi"]]));
  const kind = field("書き出すもの", ch("kind", [["print", "印刷用 PDF"], ["screen", "画面で見る PDF"], ["image", "ページごとの画像"]])), pf = link && h("button", { class: "link", type: "button", onclick: () => { ctl.close("link"); } }, "PrintFit PDF に送る…");
  const res = await dialog({ title: "書き出し", cls: "wide", small: " ", body: [kind, h("div", { class: "two" }, h("div", {}, ...Object.values(rows), field("ページ", rg, bad)), h("div", {}, sum, h("div", { style: "margin-top:16px" }, list)))], acts: [{ label: "キャンセル", value: null }, { label: "書き出す", cls: "pri", run: () => { return range(o) === undefined ? false : "go"; } }], ready: c => { ctl = c; if (pf) c.acts.prepend(pf, h("span", { style: "flex:1" })); upd(); } });
  if (res === "jump") to[1] ? blanks(to[0].fix) : jump(to[0]); else if (res === "link") link(); else if (res === "go") { if (await doExport(jobOf(o)) === false) exportDlg(link); }
}
export const saveFolia = () => doExport({ job: "folia", name: safeName(S.book.name) + ".foli", type: ["Folia の本", "application/octet-stream", ".foli"], opts: {} }, "本のファイルを作っています");
/** PrintFit PDF に渡す PDF を作る */
export async function linkPdf(o, { signal, tick }) { const r = await runJob({ job: "pdf", opts: { unit: o.unit === "spread" ? "spread" : "single", bleed: o.bleed === 3 ? 3 : 0, marks: false, dpi: 350, quality: .95, pages: null, view: null } }, { signal, tick: m => tick(m.i / m.n) }); if (!r) throw new Error("stop"); return { blob: r.blob, name: safeName(S.book.name) + ".pdf" }; }

/* ---------- 自動配置 ---------- */
export async function autoDlg() {
  if (!S.book.photos.length) { toast("先に写真を読み込んでください"); return; }
  const yes = S.book.photos.some(p => p.rate === 1), base = countPages(slotsOf(S.book.pages)), o = { from: yes ? "yes" : "all", unused: false, rate: .4, count: 0, append: base > 0, title: true, colophon: true, style: "std" }, cs = [], ch = (k, opts, on) => { const c = pickOne(o, k, opts, () => { on?.(); upd(); }); cs.push(c); return c.el; };
  const src = () => photosInOrder().filter(p => (o.from === "yes" ? p.rate === 1 : o.from === "hold" ? p.rate === 1 || p.rate === 2 : p.rate !== 3) && (!o.unused || !used().get(p.id))), num = h("input", { class: "in n", inputmode: "numeric", "aria-label": "ページ数" }), info = h("p", { class: "hint", role: "status" }), prev = h("div", { class: "prev", "aria-hidden": "true" }); let made = null, ctl;
  const upd = () => {
    for (const c of cs) c.refresh(); const L = src(), n = o.count || Math.min(MAXP, suggestPages(L.length, o.rate)); if (document.activeElement !== num) num.value = n; made = L.length ? autoPages(S.book, L, { ...o, count: Math.min(n, MAXP - (o.append ? base : 0)) }) : null; const b = document.querySelector("dialog[open] .acts .pri"); if (b) b.disabled = !made;
    if (!made) { info.textContent = L.length ? "この設定では並べられません。ページ数を変えてください。" : "当てはまる写真がありません。"; prev.replaceChildren(); return; }
    info.textContent = `写真 ${L.length} 枚を ${made.total} ページに並べます。` + (made.total !== n ? `（${n} ページには収まらないため、いちばん近い数にしました）` : "") + (made.total + (o.append ? base : 0) > MAXP ? `1 冊は ${MAXP} ページまでです。` : ""); ctl?.small(`${made.total} ページ`);
    const book = { ...S.book, pages: made.pages }; prev.innerHTML = made.pages.map(p => tplSvg(p.tpl, book)).join("");
  };
  num.addEventListener("input", () => { const v = parseInt(num.value.normalize("NFKC"), 10); if (v > 0) { o.count = v; o.rate = 0; upd(); } }); num.addEventListener("blur", upd);
  const ok = await dialog({ title: "自動で並べる", cls: "wide", small: " ", body: [h("div", { class: "two" }, h("div", {}, field("使う写真", ch("from", [["yes", "採用"], ["hold", "採用と保留"], ["all", "不採用以外"]]), ch("unused", [[false, "使用済みも"], [true, "未使用だけ"]])), field("ページ数", ch("rate", [[.7, "ゆったり"], [.4, "ふつう"], [.3, "ぎっしり"]], () => { o.count = 0; }), h("label", { class: "inl" }, num, "ページ")), field("置き方", ch("append", base ? [[true, "今のページの後ろに足す"], [false, "全部を作り直す"]] : [[false, "新しく作る"]]))), h("div", {}, field("案", ch("style", Object.entries(STYLES).map(([k, s]) => [k, s.name]))), field("足すページ", ch("title", [[true, "題名を付ける"], [false, "付けない"]]), ch("colophon", [[true, "奥付を付ける"], [false, "付けない"]])), info)), prev], acts: [{ label: "キャンセル", value: null }, { label: "この並びにする", cls: "pri", run: () => made ? undefined : false, value: true }], ready: c => { ctl = c; upd(); } });
  if (!ok || !made) return; change({ ...S.book, pages: o.append ? [...S.book.pages, ...made.pages] : made.pages }, "自動で並べる"); toast(`${made.pages.reduce((s, p) => s + p.items.filter(i => i.photo).length, 0)} 枚の写真を ${made.total} ページに並べました`); return true;
}

/* ---------- 写真を外す ---------- */
export async function dropDlg(ids, only) {
  const u = used(), L = ids.map(photoOf).filter(p => p && !(only && u.get(p.id))), on = L.filter(p => u.get(p.id)).length; if (!L.length) { toast(only ? "外せる不採用の写真はありません" : "写真を選んでください"); return; }
  const size = L.reduce((s, p) => s + p.bytes + (p.edit?.bytes || 0), 0); if (!await dialog({ title: "写真を本から外す", cls: "confirm", body: [h("p", {}, `${L.length} 枚（${fmtBytes(size)}）を本から外します。`, on ? `うち ${on} 枚はページで使っているため、その枠は空になります。` : ""), h("p", { class: "hint" }, "この本を閉じるまでは、取り消し（Ctrl+Z）で戻せます。閉じると端末の中の写しを消すため、版の履歴に戻しても写真は出ません。パソコンにある元の写真ファイルは消えません。")], acts: [{ label: "キャンセル", value: null, focus: true }, { label: "外す", cls: "warn", value: true }] })) return;
  const hs = L.flatMap(p => p.edit ? [p.hash, p.edit.hash] : [p.hash]); change(dropPhotos(S.book, L.map(p => p.id)), `${L.length} 枚を本から外す`); try { await tx("gone", "readwrite", t => { for (const x of hs) t.objectStore("gone").put(1, x); }); } catch (e) { console.warn(e); } toast(`${L.length} 枚を本から外しました`);
}

/* ---------- 使用量 ---------- */
export async function useOf(book) { const u = await usage(), H = hashesOf(book); let n = 0; for (const x of H) n += u.blobs.get(x) || 0; return { ...u, mine: n, free: Math.max(0, u.quota - u.usage), all: u.orig + u.thumbs + u.fonts }; }
export async function useDlg() { const u = await useOf(S.book), kv = L => h("dl", { class: "kv", style: "grid-template-columns:12em 1fr" }, L.flatMap(([a, b]) => [h("dt", {}, a), h("dd", {}, b)])); await dialog({ title: "使用量", small: fmtBytes(u.mine), body: [kv([["この本", `${fmtBytes(u.mine)}（写真 ${S.book.photos.length} 枚）`], ["元の写真（すべての本）", fmtBytes(u.orig)], ["縮小画像（すべての本）", fmtBytes(u.thumbs)], ["足した書体", fmtBytes(u.fonts)], ["ブラウザで使っている量", fmtBytes(u.usage)], ["空き", fmtBytes(u.free)]]), h("p", { class: "hint", style: "margin-top:16px" }, "「ブラウザで使っている量」と「空き」は、apps.sousuque.com のほかのアプリの分も含みます。写真はこの端末のブラウザの中だけにあります。大切な本は、「ファイル > 本のファイルに書き出す」で残してください。")], acts: [{ label: "閉じる", cls: "pri" }] }); }

/* ---------- 書体を足す ---------- */
/* 端末に足した書体 [{ id, name, next }]。next は、同じ作品から送り直された新しい書体の id（ほかのアプリから届いたものだけ） */
let fonts = []; export const fontList = () => fonts; export const loadFonts = async () => { try { fonts = (await idb.all("fonts")).map(({ id, name, next }) => ({ id, name, ...(next ? { next } : {}) })).sort((a, b) => a.name.localeCompare(b.name, "ja")); } catch { fonts = []; } };
/**
 * 書体を端末に入れる → { id, name } か { why: 使えないわけ } か null（保存できない）。name を渡さなければ、書体の中の名前を使う。
 * link（送ってきたアプリと作品）が同じ前の書体には、新しい書体の id を付ける。ほかの本が使っていることがあるので、消さない
 */
export async function keepFont(b, file, { name, link } = {}) {
  let why; try { why = embedReason(b); } catch { why = "書体のファイルを読めませんでした"; } const base = file.replace(/\.\w+$/, "");
  if (!why) try { const x = new Face(b, "t").f; name ||= [x.familyName, x.subfamilyName].filter(q => typeof q === "string" && q && q !== "Regular").join(" ") || base; } catch (e) { console.warn(e); why = "書体のファイルを読めませんでした"; }
  if (why) return { why };
  const id = "u:" + [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map(v => v.toString(16).padStart(2, "0")).join("");
  try {
    await idb.put("fonts", { id, name, at: Date.now(), b: new Blob([b], { type: "font/otf" }), ...(link ? { link } : {}) });
    if (link) for (const f of await idb.all("fonts")) if (f.id !== id && f.link?.app === link.app && f.link.doc === link.doc && (f.link.sub || null) === (link.sub || null) && f.next !== id) await idb.put("fonts", { ...f, next: id });
  } catch (e) { console.warn(e); return null; }
  forget(id); await loadFonts(); return { id, name };
}
const noRoom = () => toast("書体を保存できませんでした（保存領域が足りない可能性があります）", true);
export async function addFont() {
  const [f] = await pickFiles(".ttf,.otf,font/ttf,font/otf", false); if (!f) return null; const r = await keepFont(new Uint8Array(await f.arrayBuffer()), f.name); if (!r) { noRoom(); return null; }
  if (r.why) { await dialog({ title: "この書体は使えません", cls: "confirm", body: [h("p", {}, `${f.name}：${r.why}。`), h("p", { class: "hint" }, "印刷用の PDF に入れるため、埋め込みが許された書体だけを使えます。")], acts: [{ label: "閉じる", cls: "pri" }] }); return null; }
  toast(`書体「${r.name}」を足しました`); return r;
}
/** 送り直された書体の、一番新しいもの。なければ null */
export function newestOf(id) { let f = fonts.find(x => x.id === id); if (!f?.next) return null; const seen = new Set(); while (f?.next && !seen.has(f.id)) { seen.add(f.id); const n = fonts.find(x => x.id === f.next); if (!n) break; f = n; } return f.id === id ? null : f; }
/** 本の中の前の書体を、新しいものに替える。only を渡せば、その書体になるものだけ。替えた文字の数を返す */
export function swapFonts(only) {
  const to = new Map(); for (const p of S.book.pages) for (const i of p.items) if (i.type === "text" && !to.has(i.font)) { const n = newestOf(i.font); if (n && (!only || n.id === only)) to.set(i.font, n); }
  if (!to.size) return 0; let n = 0; const pages = S.book.pages.map(p => p.items.some(i => to.has(i.font)) ? { ...p, items: p.items.map(i => { const f = i.type === "text" && to.get(i.font); if (!f) return i; n++; return { ...i, font: f.id }; }) } : p);
  change({ ...S.book, pages, fonts: { ...S.book.fonts, ...Object.fromEntries([...to.values()].map(f => [f.id, f.name])) } }, "書体の更新"); return n;
}
/** 開いた本が、送り直される前の書体を使っていたら、入れ替えるかを尋ねる。「そのまま」にした書体は、次から尋ねない */
export async function offerFonts() {
  const id = S.book?.id, N = new Map(); if (!id || document.querySelector("dialog[open]")) return; for (const p of S.book.pages) for (const i of p.items) if (i.type === "text") { const n = newestOf(i.font); if (n) N.set(n.id, n); }
  const no = ls.get("oldfont", {}), key = [...N.keys()].sort().join(); if (!N.size || no[id] === key) return;
  const v = await dialog({ title: "新しい書体が届いています", cls: "confirm", body: [h("p", {}, `この本で使っている${[...N.values()].map(f => `「${f.name}」`).join("")}は、あとから新しいものが届いています。この本の文字も入れ替えますか？`), h("p", { class: "hint" }, "字の幅が変わると、行の折り返しが変わることがあります。入れ替えたあとも、取り消し（Ctrl+Z）で戻せます。")], acts: [{ label: "そのまま", value: false }, { label: "入れ替える", cls: "pri", value: true }] });
  if (S.book?.id !== id) return; if (v) { const n = swapFonts(); if (n) toast(`${n} か所の書体を入れ替えました`); } else if (v === false) ls.set("oldfont", { ...Object.fromEntries(Object.entries(no).slice(-50)), [id]: key });
}

/* ---------- 配色 ---------- */
let pals = []; export const palettes = () => pals.slice(0, 6); export const loadPals = async () => { try { pals = (await idb.all("palettes")).sort((a, b) => b.at - a.at); } catch { pals = []; } };
/** JSON の中の #RRGGBB を、出てくる順に 24 色まで拾う（書いたアプリの形に縛られないようにするため） */
export function colorsIn(json) { const out = [], walk = v => { if (out.length >= 24) return; if (typeof v === "string") { const m = /^#?([0-9a-f]{6})$/i.exec(v.trim()); if (m && (v.includes("#"))) { const c = "#" + m[1].toLowerCase(); if (!out.includes(c)) out.push(c); } } else if (v && typeof v === "object") for (const x of Object.values(v)) walk(x); }; walk(json); return out; }
/** Palettia のファイルは、配色ごとに名前と色（palettes[].colors[].hex）を読む。ほかの JSON は、全体から色を拾って 1 つにする */
export function palettesIn(j, file) {
  const nm = v => String(v || file).slice(0, 40), L = j?.app === "palettia" && Array.isArray(j.palettes) ? j.palettes.slice(0, 50).map(p => ({ name: nm(p?.name), colors: colorsIn((Array.isArray(p?.colors) ? p.colors : []).map(c => c?.hex)) })) : [{ name: nm(j?.name), colors: colorsIn(j) }]; return L.filter(p => p.colors.length);
}
export async function addPalette() { const [f] = await pickFiles(".json,application/json", false); if (!f) return false; try { const L = palettesIn(JSON.parse(await f.text()), f.name.replace(/\.json$/i, "")); if (!L.length) throw 0; for (const [i, p] of L.entries()) await idb.put("palettes", { id: crypto.randomUUID(), ...p, at: Date.now() - i }); await loadPals(); toast(L.length > 1 ? `${L.length} 件の配色を読み込みました` : `配色「${L[0].name}」（${L[0].colors.length} 色）を読み込みました`); return true; } catch { toast("色を読み取れませんでした（#RRGGBB の色が入った JSON を選んでください）", true); return false; } }

/* ---------- キー ---------- */
export const KEYS = [["画面", [["選別・編集・全体", "1・2・3"], ["見る", "F"], ["ショートカット一覧", "?"]]], ["選別", [["採用・保留・不採用", "P・U・X"], ["前・次の写真", "← →"], ["100% 表示", "Z"]]], ["編集", [["前・次の見開き", "PageUp・PageDown"], ["最初・最後", "Home・End"], ["枠を動かす", "矢印（Shift で大きく）"], ["次・前のものを選ぶ", "Tab・Shift+Tab"], ["切り抜く・文字を書く", "Enter"], ["自由な文字を足す", "T"], ["写真を入れ替える", "Alt+ドラッグ"], ["吸い付きを切る", "Ctrl+ドラッグ"]]], ["全体", [["ページを前・後ろへ", "Alt+↑・Alt+↓"], ["白ページを足す", "Shift+N"], ["ページを選ぶ", "矢印（Shift で追加）"]]], ["共通", [["取り消し・やり直し", "Ctrl+Z・Ctrl+Shift+Z"], ["切り取り・コピー・貼り付け・複製", "Ctrl+X・C・V・D"], ["削除", "Delete"], ["開く・保存・書き出す", "Ctrl+O・S・E"], ["拡大・縮小・全体", "Ctrl++・Ctrl+-・Ctrl+0"], ["表示を動かす", "Space+ドラッグ"], ["やめる・閉じる", "Esc"]]]];
export const keyRows = groups => groups.flatMap(([t, L]) => [h("tr", {}, h("th", { colspan: 2 }, t)), ...L.map(([a, b]) => h("tr", {}, h("td", {}, a), h("td", {}, keyLabel(b))))]);
export const keysDlg = () => dialog({ title: "ショートカット", cls: "wide", body: h("div", { class: "two" }, h("table", { class: "kt" }, h("tbody", {}, keyRows(KEYS.slice(0, 3)))), h("table", { class: "kt" }, h("tbody", {}, keyRows(KEYS.slice(3))))), acts: [{ label: "閉じる", cls: "pri" }] });
