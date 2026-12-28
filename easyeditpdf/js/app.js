// 起動・命令・キー・起動画面
import { $, $$, h, icon, uid, clamp, pickFiles, fmtBytes, fmtDate, normalizeImage, keyLabel, DATE_FORMATS } from "./util.js";
import { ls, idb, deleteDoc } from "./store.js";
import { D, on, emit, commit, newDoc, loadDoc, closeDoc, addSource, addAsset, blankPage, flush, travel, canUndo, canRedo, pageIdx } from "./doc.js";
import { V, initViewer, resetViewer, clearThumbs, sync, setZoom, applyFit, goPage, setSingle, Thumbs, targetPages, movePages, repaintAll } from "./viewer.js";
import { T, TOOLS, MODES, initTools, setMode, setTool, selObjs, clearSel, deleteSel, selectAll, copySel, pasteObjs, hasClip, nudge, cancelAct, endText, editText, editingObj, placeImage, pointOf, toolMode } from "./tools.js";
import { initPanels, refresh, resetPanels, leftTab } from "./panels.js";
import { exportDialog, printDialog, signDialog, infoDialog, keysDialog, askPassword, askRight, askPaper, loadSigns, signs, useSign, tour } from "./dialogs.js";
import { toast, initTheme, menuBar, openMenu, menuOpen, popOpen, confirmDel, ask, initSplit, setUsedColors } from "./ui.js";
import { openPdf } from "./pdf.js";
import { loadFonts, fontsOf, decoFonts } from "./prims.js";
import { viewSize } from "./geom.js";
import { Link, initLink } from "./link.js";
import { PDFDocument } from "../vendor/pdf-lib/pdf-lib.esm.min.js";

const ACCEPT = "application/pdf,.pdf,image/png,image/jpeg,image/webp", isPdf = f => f.type === "application/pdf" || /\.pdf$/i.test(f.name), isImg = f => /^image\/(png|jpeg|webp)$/.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name);
const stem = n => n.replace(/\.[^.]+$/, ""), inEditor = () => document.body.classList.contains("editing");
let thumbs, grid, got;

/* ---------- 読み込み ---------- */
async function readPdf(file) {
  const bytes = new Uint8Array(await file.arrayBuffer()); let pdf, pw, wrong;
  for (;;) { try { pdf = await openPdf(bytes, pw); break; } catch (e) { if (e.wrong == null) throw e; wrong = pw != null; pw = await askPassword(file.name, wrong); if (pw == null) return null; } }
  // 許可の一覧（Set）があり、内容の変更（8）が入っていないとき、権利を確かめる
  const perm = await pdf.getPermissions().catch(() => null); if (perm && !perm.has(8) && !await askRight(file.name)) { pdf.loadingTask.destroy(); return null; }
  return { ...await addSource(bytes, file.name, pw ?? (perm ? "" : undefined), pdf), title: stem(file.name) };
}
/** Scandia（写真の傾きと影を直す）。使うときだけ読み込む */
async function openScandia(opt) { try { return await (await import("./scandia/ui.js")).scan(opt); } catch (e) { console.error(e); toast("Scandia を開けませんでした。通信を確かめて、もう一度試してください", true); return null; } }
/** Scandia で作ったページを読み込む。あとから直せるように、元の写真と四隅をページに持たせる */
async function scanPart(r) {
  const n = r.pages.length, p = await addSource(r.bytes, n > 1 ? `スキャン ${n} 枚` : "スキャン"), assets = [];
  for (const [i, g] of p.pages.entries()) { const { blob, w, h: hh, quad, mode, rot, paper } = r.pages[i], id = "a" + uid(), a = { bytes: new Uint8Array(await blob.arrayBuffer()), type: "image/jpeg", w, h: hh }; D.assets.set(id, a); assets.push([id, a]); p.pages[i] = { ...g, scan: { asset: id, quad, mode, rot, paper } }; }
  await r.done?.(); return { ...p, title: "", assets };
}
/** 画像を 1 枚 1 ページの PDF にする */
async function readImages(files, bad) {
  const o = await askPaper(files.length); if (!o) return null; if (o === "scan") { const r = await openScandia({ files, embed: true }); return r && scanPart(r); } const doc = await PDFDocument.create({ updateMetadata: false }); let n = 0;
  for (const f of files) try {
    const a = await normalizeImage(f), im = a.type === "image/png" ? await doc.embedPng(a.bytes) : await doc.embedJpg(a.bytes), m = o.margin, land = a.w > a.h, iw = a.w * .75, ih = a.h * .75; let W, H; if (o.size === "fit") { const k = Math.min(1, 1190 / Math.max(iw, ih)); W = iw * k + m * 2; H = ih * k + m * 2; } else { [W, H] = o.size === "a4" ? [595.28, 841.89] : [612, 792]; if (land) [W, H] = [H, W]; }
    const k = Math.min((W - m * 2) / iw, (H - m * 2) / ih), w = iw * k, hh = ih * k; doc.addPage([W, H]).drawImage(im, { x: (W - w) / 2, y: (H - hh) / 2, width: w, height: hh }); n++;
  } catch (e) { console.warn(e); bad.push(f.name); }
  if (!n) return null; return { ...await addSource(await doc.save({ addDefaultPage: false }), files.length > 1 ? `画像 ${n} 枚` : files[0].name), title: "" };
}
async function readFiles(files) {
  const bad = [], parts = []; let imgs = []; const flushImgs = async () => { if (imgs.length) { const L = imgs; imgs = []; const r = await readImages(L, bad); if (r) parts.push(r); } };
  for (const f of files) { if (isPdf(f)) { await flushImgs(); try { const r = await readPdf(f); if (r) parts.push(r); } catch (e) { console.warn(e); bad.push(f.name); } } else if (isImg(f)) imgs.push(f); else bad.push(f.name); } await flushImgs();
  if (bad.length) toast(`開けませんでした：${bad.slice(0, 3).join("、")}${bad.length > 3 ? ` ほか ${bad.length - 3} 件` : ""}`, true); return parts;
}
const wait = on_ => { $("#busy").hidden = !on_; };
/** 新しい作品として開く。今の作品は保存してから閉じる */
async function openFiles(files) {
  if (!files.length) return; if (inEditor()) { endText(); await flush(); } wait(true);
  try { const parts = await readFiles(files); if (parts.length) openParts(stem(files.find(f => isPdf(f) || isImg(f)).name) || "無題", parts); } finally { wait(false); }
}
/** 読み込んだものを新しい作品にする。前の作品を閉じると部品も消えるので、先に取り出しておく */
function openParts(name, parts, link) { const mine = parts.map(p => [p.id, D.srcs.get(p.id)]), pics = parts.flatMap(p => p.assets || []); for (const [k] of mine) D.srcs.delete(k); if (D.id) closeDoc(); mine.forEach(([k, v]) => D.srcs.set(k, v)); pics.forEach(([k, v]) => D.assets.set(k, v)); newDoc(name, parts, link); enter(); }
async function importFiles(files) {
  if (!files.length) return; wait(true); const id = D.id;
  try { const parts = await readFiles(files); if (parts.length && D.id === id) insertParts(parts, V.cur + 1, "ページの読み込み"); } finally { wait(false); }
}
function insertParts(parts, at, label) {
  const add = parts.flatMap(p => p.pages), st = D.state, pages = [...st.pages.slice(0, at), ...add, ...st.pages.slice(at)], ol = parts.flatMap(p => p.title ? [{ id: uid(), title: p.title, page: p.pages[0].id, children: p.outline }] : []), i = st.outline.findIndex(n => pageIdx(n.page) >= at), outline = [...st.outline]; outline.splice(i < 0 ? outline.length : i, 0, ...ol); V.sel = new Set(add.map(p => p.id)); commit(label, { ...st, pages, outline }); goPage(at); emit("pagesel"); toast(`${add.length} ページを読み込みました`);
}
/** 書類を撮る。起動画面からは新しい作品に、編集中は開いている PDF にも足せる */
async function scanDocs() {
  const id = D.id, r = await openScandia({ doc: inEditor() ? { n: D.state.pages.length, cur: V.cur } : null }); if (!r) return; wait(true);
  try { const p = await scanPart(r); if (r.to === "add" && D.id === id) return insertParts([p], r.at, "スキャンを追加"); if (inEditor()) { endText(); await flush(); } openParts(`スキャン ${DATE_FORMATS.dot(new Date())}`, [p]); } catch (e) { console.error(e); toast("スキャンを読み込めませんでした", true); } finally { wait(false); }
}
/** スキャンしたページの四隅や見やすさを直す。置いた注釈と、ページの回転は残す */
async function rescan() {
  const L = targetPages().filter(p => p.scan && D.assets.has(p.scan.asset)); if (!L.length) return; const id = D.id, r = await openScandia({ edit: L.map(({ scan: { asset, ...s } }) => { const a = D.assets.get(asset); return { ...s, w: a.w, h: a.h, blob: new Blob([a.bytes], { type: a.type }) }; }) }); if (!r?.bytes || D.id !== id) return; wait(true);
  try {
    const ch = r.pages.map((p, i) => [p, L[i]]).filter(a => a[0]), p = await scanPart({ bytes: r.bytes, pages: ch.map(a => a[0]) }), to = new Map(ch.map(([q, old], i) => { const g = p.pages[i], scan = q.same ? { ...g.scan, asset: old.scan.asset } : g.scan; if (q.same) D.assets.delete(g.scan.asset); return [old.id, { src: g.src, index: g.index, w: g.w, h: g.h, box: g.box, scan }]; }));
    commit("スキャンの直し", { ...D.state, pages: D.state.pages.map(q => to.has(q.id) ? { ...q, ...to.get(q.id) } : q) }); if (V.fit) applyFit(); emit("pagesel"); toast(`${to.size} ページを直しました`);
  } catch (e) { console.error(e); toast("スキャンを直せませんでした", true); } finally { wait(false); }
}
async function putImages(files, at) { const bad = []; for (const f of files) try { placeImage(await addAsset(f), at); } catch (e) { console.warn(e); bad.push(f.name); } if (bad.length) toast(`画像を開けませんでした：${bad.join("、")}`, true); }
async function openSaved(id) { wait(true); try { if (await loadDoc(id, askPassword)) enter(); } catch (e) { console.error(e); toast("作品を開けませんでした（保存した中身が見つかりません）", true); } finally { wait(false); } }

/* ---------- 画面の行き来 ---------- */
async function enter() {
  resetViewer(); resetPanels(); thumbs.reset(); grid.reset(); document.body.classList.add("editing"); $("#dname").value = D.state.name; title(); setMode(T.mode === "page" ? "page" : T.mode); leftTab("thumbs");
  await loadFonts([...D.state.pages.flatMap(p => fontsOf(p.objs)), ...decoFonts(D.state)]).catch(() => {}); if (!D.state) return; V.fit = "width"; sync(); applyFit("width"); thumbs.sync(); grid.sync(); refresh(); status(); setTimeout(() => tour(), 400);
}
async function leave() { endText(); cancelAct(); await flush(); closeDoc(); resetViewer(); clearThumbs(); document.body.classList.remove("editing"); drawers(); document.title = "EasyEdit PDF"; scrollTo(0, 0); recents(); }
const title = () => { document.title = `${D.state.name} — EasyEdit PDF`; };
const saveState = s => { const e = $("#sstate"); e.textContent = { busy: "保存中…", ok: "保存済み", err: "保存されません" }[s]; e.classList.toggle("err", s === "err"); e.title = s === "err" ? "この端末に保存できません。終わったら書き出してください" : ""; };
function status() {
  if (!D.state) return; const n = D.state.pages.length, O = selObjs(), p = D.state.pages[V.cur], z = viewSize(p); $("#zoom").textContent = Math.round(V.zoom * 100) + "%"; if (document.activeElement !== $("#pno")) $("#pno").value = V.cur + 1; $("#ptot").textContent = `/ ${n} ページ`; $("#layout").textContent = V.single ? "単ページ" : "連続";
  $("#sinfo").textContent = T.mode === "page" ? (V.sel.size ? `${V.sel.size} ページを選択` : "") : O.length > 1 ? `${O.length} 個を選択` : O[0]?.w ? `${Math.round(O[0].w)} × ${Math.round(O[0].h)} pt` : `${Math.round(z.w * 25.4 / 72)} × ${Math.round(z.h * 25.4 / 72)} mm`;
}

/* ---------- 命令 ---------- */
const rotPages = d => { const ids = new Set(targetPages().map(p => p.id)); commit("ページの回転", { ...D.state, pages: D.state.pages.map(p => ids.has(p.id) ? { ...p, rot: (p.rot + d + 360) % 360 } : p) }); if (V.fit) applyFit(); };
const pick = async () => openFiles(await pickFiles(ACCEPT));
const C = {
  open: ["開く…", "Ctrl+O", pick], import: ["ページを読み込む…", "", async () => importFiles(await pickFiles(ACCEPT))], scan: ["書類を撮る…（Scandia）", "", scanDocs], rescan: ["スキャンを直す…", "", rescan, () => targetPages().some(p => p.scan)], save: ["保存", "Ctrl+S", async () => { endText(); if (await flush()) toast("この端末に保存しました"); else toast("保存できませんでした（保存領域を確認してください）", true); }],
  export: ["書き出し…", "Ctrl+E", () => exportDialog()], split: ["分割して書き出し…", "", () => exportDialog({ range: "all", split: "every" })], extract: ["選んだページを書き出し…", "", () => { if (!V.sel.size) V.sel = new Set([D.state.pages[V.cur].id]); emit("pagesel"); exportDialog({ range: "sel", split: "none" }); }], print: ["印刷…", "Ctrl+P", printDialog], link: ["PrintFit PDF に送る…", "", () => Link.send("printfitpdf")], info: ["文書の情報…", "", infoDialog], close: ["閉じる", "", leave],
  undo: ["取り消し", "Ctrl+Z", () => { if (canUndo()) travel(-1); }, () => canUndo()], redo: ["やり直し", "Ctrl+Shift+Z", () => { if (canRedo()) travel(1); }, () => canRedo()], cut: ["切り取り", "Ctrl+X", () => { if (copySel()) deleteSel(); }, () => T.sel.ids.size], copy: ["コピー", "Ctrl+C", copySel, () => T.sel.ids.size], paste: ["貼り付け", "Ctrl+V", () => pasteObjs(), hasClip], dup: ["複製", "Ctrl+D", () => T.mode === "page" ? C.dupPage.run() : pasteObjs(true), () => T.mode === "page" || T.sel.ids.size], all: ["すべてを選択", "Ctrl+A", () => { if (T.mode === "page") { V.sel = new Set(D.state.pages.map(p => p.id)); emit("pagesel"); } else selectAll(); }], del: ["削除", "Delete", () => T.mode === "page" ? C.delPage.run() : deleteSel(), () => T.mode === "page" || T.sel.ids.size],
  rotR: ["右に回転", "Ctrl+]", () => rotPages(90)], rotL: ["左に回転", "Ctrl+[", () => rotPages(-90)],
  dupPage: ["ページを複製", "", () => { const ids = new Set(targetPages().map(p => p.id)), add = []; const pages = D.state.pages.flatMap(p => { if (!ids.has(p.id)) return [p]; const q = { ...p, id: uid(), objs: p.objs.map(o => ({ ...o, id: uid() })) }; add.push(q.id); return [p, q]; }); V.sel = new Set(add); commit("ページの複製", { ...D.state, pages }); emit("pagesel"); }],
  blank: ["白紙を追加", "", () => { const c = D.state.pages[V.cur], z = viewSize(c), b = blankPage(z.w, z.h), pages = [...D.state.pages]; pages.splice(V.cur + 1, 0, b); V.sel = new Set([b.id]); commit("白紙を追加", { ...D.state, pages }); goPage(pageIdx(b.id)); emit("pagesel"); }],
  delPage: ["ページを削除", "", () => { const ids = new Set(targetPages().map(p => p.id)), pages = D.state.pages.filter(p => !ids.has(p.id)); if (!pages.length) return toast("最後の 1 ページは削除できません"); clearSel(); V.sel.clear(); commit(ids.size > 1 ? `${ids.size} ページを削除` : "ページを削除", { ...D.state, pages }); emit("pagesel"); }],
  allPage: ["すべてのページを選択", "", () => { V.sel = new Set(D.state.pages.map(p => p.id)); emit("pagesel"); }],
  zoomIn: ["拡大", "Ctrl++", () => setZoom(V.zoom * 1.2)], zoomOut: ["縮小", "Ctrl+-", () => setZoom(V.zoom / 1.2)], zoom1: ["100%", "Ctrl+1", () => setZoom(1)], fitW: ["幅に合わせる", "Ctrl+2", () => { V.fit = null; applyFit("width"); }], fitP: ["ページ全体", "Ctrl+0", () => { applyFit("page"); goPage(V.cur); }], cont: ["連続表示", "", () => setSingle(false), null, () => !V.single], single: ["単ページ表示", "", () => setSingle(true), null, () => V.single],
  left: ["左のパネル", "", () => panel("l"), null, () => panelOn("l")], right: ["右のパネル", "", () => panel("r"), null, () => panelOn("r")], snap: ["スナップ", "", () => { T.snap = !T.snap; ls.set("snap", T.snap); toast(`スナップ：${T.snap ? "オン" : "オフ"}`); }, null, () => T.snap],
  tour: ["使い方の案内", "", () => tour(true)], keys: ["ショートカット一覧", "?", () => keysDialog(KEYS())], newSign: ["署名を作る…", "", signDialog], pickImage: ["画像を選ぶ", "", async () => { const f = await pickFiles("image/png,image/jpeg,image/webp"); if (f.length) putImages(f); }],
};
for (const k in C) { const [label, key, run, able, on_] = C[k]; C[k] = { label, key, run, able, on: on_ }; }
const item = k => { if (k === "-") return k; const c = C[k], o = { label: c.label, key: c.key, run: () => { endText(); c.run(); }, off: c.able && !c.able() }; if (c.on) o.on = c.on(); return o; }, items = L => () => L.map(item);
const PAGEMENU = ["rotR", "rotL", "dupPage", "blank", "-", "rescan", "extract", "-", "delPage"];

/* ---------- パネルの開閉。狭い画面では引き出しにする ---------- */
const narrow = matchMedia("(max-width:1023px)"), panelOn = s => narrow.matches ? $("#editor").classList.contains("open-" + s) : !$("#editor").classList.contains("no-" + s);
function panel(s) { const e = $("#editor"); if (narrow.matches) { const o = !e.classList.contains("open-" + s); e.classList.remove("open-l", "open-r"); e.classList.toggle("open-" + s, o); } else { e.classList.toggle("no-" + s); ls.set("panel-" + s, !e.classList.contains("no-" + s)); } thumbs.sync(); }
const drawers = () => $("#editor").classList.remove("open-l", "open-r");

/* ---------- キー ---------- */
const TK = Object.fromEntries(Object.entries(TOOLS).map(([k, v]) => [v[1].toLowerCase(), k]));
function useTool(t) { const m = toolMode(t); if (m !== T.mode) setMode(m); setTool(t); if (t === "image") C.pickImage.run(); if (t === "sign" && !T.sign) { if (signs().length) useSign(signs()[0]); else signDialog(); } }
const KEYS = () => { const k = keyLabel, c = (...L) => L.map(x => [C[x].label.replace("…", ""), k(C[x].key)]); return [["ファイルと編集"], ...c("open", "save", "export", "print", "undo", "redo", "cut", "copy", "paste", "dup", "all", "del"), ["道具"], ...Object.values(TOOLS).map(t => [t[0], t[1]]), ["モード（ページ・注釈・編集・署名）", "1 ／ 2 ／ 3 ／ 4"], ["表示とページ"], ...c("zoomIn", "zoomOut", "zoom1", "fitW", "fitP", "rotR", "rotL"), ["前／次のページ", "PageUp ／ PageDown"], ["最初／最後のページ", "Home ／ End"], ["選んだページを動かす", k("Alt+↑") + " ／ " + k("Alt+↓")], ["表示を動かす", "Space+ドラッグ"], ["動かす（少し／大きく）", "↑↓←→ ／ Shift+↑↓←→"], ["やめる・閉じる", "Esc"]]; };
function keydown(e) {
  if (e.isComposing || $("dialog[open]")) return; const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), typing = e.target.matches?.("input:not([type=checkbox]):not([type=range]),textarea,select"), eat = f => { e.preventDefault(); f(); };
  if (mod && k === "o") return eat(C.open.run); if (!inEditor()) return;
  if (mod && !e.altKey) { const f = { s: "save", e: "export", p: "print" }[k]; if (f) return eat(() => { document.activeElement?.blur?.(); C[f].run(); }); const z = { "+": "zoomIn", ";": "zoomIn", "=": "zoomIn", "-": "zoomOut", 0: "fitP", 1: "zoom1", 2: "fitW" }[k]; if (z) return eat(C[z].run); }
  if (typing) { if (e.key === "Escape") e.target.blur(); return; } if (menuOpen()) return;
  if (mod) {
    if (k === "z") return eat(e.shiftKey ? C.redo.run : C.undo.run); if (k === "y") return eat(C.redo.run); if (k === "a") return eat(C.all.run); if (k === "d") return eat(() => { if (C.dup.able()) C.dup.run(); }); if (k === "]" || (k === "[" && 0)) return eat(C.rotR.run); if (k === "[") return eat(C.rotL.run);
    if (k === "x" && T.sel.ids.size) return eat(C.cut.run); if (k === "c" && T.sel.ids.size) return eat(C.copy.run); return; // 貼り付けは paste で受ける
  }
  if (e.key === "Escape") { if (popOpen()) return; if (cancelAct()) return; if ($("#editor").matches(".open-l,.open-r")) return drawers(); if (T.tool !== "select") return setTool("select"); getSelection().removeAllRanges(); if (T.sel.ids.size) return clearSel(); if (V.sel.size) { V.sel.clear(); emit("pagesel"); } return; }
  if (e.key === "Delete" || e.key === "Backspace") return eat(() => { if (T.sel.ids.size) deleteSel(); else if (T.mode === "page" || (e.target.closest?.("#thumbs") && V.sel.size)) C.delPage.run(); }); if (e.key === "PageDown") return eat(() => goPage(V.cur + 1)); if (e.key === "PageUp") return eat(() => goPage(V.cur - 1)); if (e.key === "Home") return eat(() => goPage(0)); if (e.key === "End") return eat(() => goPage(1e9));
  if (e.key.startsWith("Arrow")) { if (e.altKey && /Up|Down/.test(e.key)) return eat(() => { const L = targetPages().map(p => pageIdx(p.id)); movePages(e.key === "ArrowUp" ? Math.max(0, L[0] - 1) : Math.min(D.state.pages.length, L.at(-1) + 2)); }); if (T.sel.ids.size) return eat(() => { const s = e.shiftKey ? 10 : 1; nudge({ ArrowLeft: -s, ArrowRight: s }[e.key] || 0, { ArrowUp: -s, ArrowDown: s }[e.key] || 0); }); if (V.single && /Left|Right/.test(e.key)) return eat(() => goPage(V.cur + (e.key === "ArrowRight" ? 1 : -1))); return; }
  if (e.altKey) return; if (e.key === "Enter" && T.sel.ids.size === 1 && selObjs()[0].type === "text" && !e.target.closest?.("button")) return eat(() => editText(T.sel.pid, selObjs()[0])); if (e.key === "?") return eat(C.keys.run); if (/^[1-4]$/.test(k)) return eat(() => setMode(["page", "note", "edit", "sign"][k - 1])); if (TK[k] && !e.shiftKey) return eat(() => useTool(TK[k]));
}

/* ---------- 起動画面 ---------- */
async function recents() {
  got?.();
  const box = $("#recent"); let L = []; try { L = (await idb.all("docs")).sort((a, b) => b.at - a.at); } catch { box.replaceChildren(h("p", { class: "note" }, "このブラウザでは、作品を端末に残せません。終わったら書き出してください。")); return; }
  const was = ls.get("open"); if (!L.length) return box.replaceChildren(h("p", { class: "note" }, "開いた PDF は、この端末に自動で残ります。"));
  if (was) { const i = L.findIndex(d => d.id === was); if (i > 0) L.unshift(...L.splice(i, 1)); }
  const row = d => { const go = () => openSaved(d.id); return h("div", { class: "rc" }, h("button", { type: "button", class: "thb", "aria-label": `${d.name}を開く`, onclick: go }, d.thumb ? h("img", { class: "th", src: d.thumb, alt: "" }) : h("span", { class: "th" })), h("div", {}, h("button", { class: "nm", type: "button", onclick: go }, d.name), h("small", {}, `${d.n} ページ · ${fmtBytes(d.size)} · ${fmtDate(d.at)}`), d.id === was && h("span", { class: "badge" }, "編集の途中")), h("div", { class: "acts" },
    h("button", { class: "link", type: "button", onclick: async () => { await idb.put("docs", { ...d, id: uid(), link: undefined, name: d.name + " のコピー", state: { ...d.state, name: d.name + " のコピー" }, at: Date.now() }); recents(); } }, "複製"), h("button", { class: "link", type: "button", onclick: async () => { const n = await ask("名前を変更", "名前", d.name); if (n) { await idb.put("docs", { ...d, name: n, state: { ...d.state, name: n } }); recents(); } } }, "名前を変更"), h("button", { class: "link del", type: "button", onclick: async () => { if (await confirmDel("作品を削除", `「${d.name}」をこの端末から削除します。この操作は元に戻せません。元の PDF ファイルと、書き出したファイルは消えません。`)) { await deleteDoc(d.id); if (was === d.id) ls.del("open"); recents(); } } }, "削除"))); };
  const use = h("p", { class: "hint", style: "margin-top:16px" }); box.replaceChildren(h("div", { class: "rcs" }, L.map(row)), use); try { const { usage, quota } = await navigator.storage.estimate(); use.textContent = `この端末の使用量：${fmtBytes(usage)}（使える量の目安 ${fmtBytes(quota)}）`; } catch { /* 分からなければ出さない */ }
}

/* ---------- 落とす・貼り付ける ---------- */
function initDrop() {
  const ov = $("#dropov"); let n = 0; const has = e => e.dataTransfer?.types?.includes("Files");
  addEventListener("dragenter", e => { if (!has(e)) return; e.preventDefault(); n++; if ($("dialog[open]")) return; if (inEditor()) { ov.textContent = "ドロップして読み込む"; ov.hidden = false; } else $("#drop").classList.add("over"); });
  const off = () => { n = 0; ov.hidden = true; $("#drop").classList.remove("over"); }; addEventListener("dragleave", e => { if (has(e) && --n <= 0) off(); }); addEventListener("dragover", e => { if (has(e)) e.preventDefault(); });
  addEventListener("drop", e => { if (!has(e)) return; e.preventDefault(); off(); if ($("dialog[open]")) return; const L = [...e.dataTransfer.files].sort((a, b) => a.name.localeCompare(b.name, "ja", { numeric: true })); if (!inEditor()) return openFiles(L); if (T.mode !== "page" && L.every(isImg)) { const w = pointOf(e); return putImages(L, w && { p: w.p, vx: w.vx, vy: w.vy }); } importFiles(L); });
  addEventListener("paste", e => { if (!inEditor() || $("dialog[open]") || e.target.matches?.("input,textarea")) return; const f = [...(e.clipboardData?.files || [])].filter(isImg); if (f.length) { e.preventDefault(); if (T.mode === "page") setMode("edit"); putImages(f); } else if (hasClip() && T.mode !== "page") { e.preventDefault(); pasteObjs(); } });
}

/* ---------- 起動 ---------- */
function modes() { const m = T.mode; $$("#modes .tab").forEach(b => b.setAttribute("aria-selected", String(b.dataset.m === m))); $("#editor").dataset.mode = m; const L = MODES[m][1]; $("#tools").replaceChildren(...L.map(t => t === "-" ? h("div", { class: "tsep" }) : h("button", { class: "tool", type: "button", "data-t": t, "aria-label": TOOLS[t][0], title: `${TOOLS[t][0]}（${TOOLS[t][1]}）`, html: icon(TOOLS[t][2]), onclick: e => { useTool(t); e.currentTarget.blur(); } }))); if (D.state) { grid?.sync(); thumbs?.sync(); if (m !== "page") requestAnimationFrame(() => { sync(); if (V.fit) applyFit(); goPage(V.cur); }); } tool(); status(); }
function tool() { const t = T.tool; $$("#tools .tool").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.t === t))); $("#tname").textContent = T.mode === "page" ? "ページの整理" : TOOLS[t][0]; $("#tip").textContent = T.mode === "page" ? "ドラッグで並べ替え、ダブルクリックで開く" : TOOLS[t][3]; }
function main() {
  // 画面の書体は起動を待たせずに読む。つながらないときは端末の書体のまま使える
  document.head.append(h("link", { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@300;500&display=swap" }));
  initTheme(); initViewer(); const menu = (x, y) => openMenu(PAGEMENU.map(item), x, y);
  thumbs = new Thumbs($("#thumbs"), { onOpen: i => { goPage(i); }, menu }); grid = new Thumbs($("#grid"), { grid: true, onOpen: (i, dbl) => { V.cur = i; emit("cur"); if (dbl) setMode("note"); }, menu });
  menuBar($("#menus"), [["ファイル", items(["open", "import", "scan", "-", "save", "export", "split", "print", ...(Link ? ["link"] : []), "-", "info", "-", "close"])], ["編集", items(["undo", "redo", "-", "cut", "copy", "paste", "dup", "-", "all", "del"])], ["ページ", items(["rotR", "rotL", "dupPage", "blank", "-", "scan", "rescan", "-", "allPage", "extract", "-", "delPage"])], ["表示", items(["zoomIn", "zoomOut", "zoom1", "fitW", "fitP", "-", "cont", "single", "-", "left", "right", "-", "snap"])], ["ヘルプ", items(["tour", "keys"])]]);
  initTools({ onNote: () => { if (narrow.matches && !panelOn("r")) panel("r"); requestAnimationFrame(() => $("#noteIn")?.focus()); }, onSign: () => signDialog() }); initPanels(C);
  for (const [m, [t]] of Object.entries(MODES)) $("#modes").append(h("button", { class: "tab", role: "tab", type: "button", "data-m": m, onclick: e => { setMode(m); e.currentTarget.blur(); } }, t));
  on("mode", modes); on("tool", tool); for (const ev of ["cur", "zoom", "sel", "change", "pagesel"]) on(ev, status); on("save", saveState); on("travel", () => { $("#dname").value = D.state.name; title(); }); modes();
  setUsedColors(() => [...new Set(D.state ? D.state.pages.flatMap(p => p.objs.flatMap(o => [o.color, o.stroke, o.fill, o.bg])).filter(Boolean) : [])]);
  $("#scroll").addEventListener("contextmenu", e => { const id = e.target.closest?.("[data-id]")?.dataset.id; e.preventDefault(); if (id && T.sel.ids.has(id)) openMenu([...["cut", "copy", "dup"].map(item), "-", item("del")], e.clientX, e.clientY); else openMenu([...["paste", "all", "-", "rotR", "rotL", "-", "zoom1", "fitW", "fitP"].map(item)], e.clientX, e.clientY); });
  const dn = $("#dname"); dn.addEventListener("change", () => { const n = dn.value.trim() || "無題"; dn.value = n; commit("名前", { ...D.state, name: n }); title(); }); dn.addEventListener("keydown", e => { if ((e.key === "Enter" && !e.isComposing) || e.key === "Escape") dn.blur(); });
  const pn = $("#pno"); pn.addEventListener("focus", () => pn.select()); pn.addEventListener("change", () => { const n = parseInt(pn.value); if (n) goPage(n - 1); pn.blur(); status(); }); pn.addEventListener("keydown", e => { if (e.key === "Enter") pn.blur(); });
  const bind = { "#brand": leave, "#exp": C.export.run, "#zin": C.zoomIn.run, "#zout": C.zoomOut.run, "#zoom": C.fitW.run, "#layout": () => setSingle(!V.single), "#pl": () => panel("l"), "#pr": () => panel("r"), "#openBtn": pick, "#imgBtn": async () => openFiles(await pickFiles("image/png,image/jpeg,image/webp")), "#scanBtn": scanDocs, "#blankBtn": () => { newDoc("無題", [{ pages: [blankPage()] }]); enter(); }, "#shade": drawers }; for (const [q, f] of Object.entries(bind)) $(q).addEventListener("click", e => { if (e.detail) e.currentTarget.blur(); endText(); f(); });
  initSplit($("#spl"), "--lw", "lw", 1, 200, 420); initSplit($("#spr"), "--rw", "rw", -1, 240, 520); for (const s of ["l", "r"]) if (!ls.get("panel-" + s, true)) $("#editor").classList.add("no-" + s);
  addEventListener("keydown", keydown); initDrop(); loadSigns().then(() => emit("signs")); recents(); document.body.classList.add("ready");
  initLink({ busy: wait, home: f => { got = f; }, before: async () => { if (inEditor()) { endText(); await flush(); } }, enter, readPdf, openParts, openFiles, loadDoc: id => loadDoc(id, askPassword) });
}
main();
