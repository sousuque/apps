// 左右のパネル
import { $, $$, h, icon, uid, r2, DATE_FORMATS } from "./util.js";
import { D, on, commit, live, mapPage, patchObjs, pageIdx, srcPage } from "./doc.js";
import { V, targetPages, goPage } from "./viewer.js";
import { T, BASE, TOOLS, STAMPS, styKey, setSty, selObjs, selPage, patchSel, deleteSel, order, select, setTool, setMode, patchEd, editingObj, stampSize } from "./tools.js";
import { FONTS, loadFonts, fontKey, NUM_FMT, decoFonts, fitText } from "./prims.js";
import { viewMat, inv, ap, viewSize, norm360 } from "./geom.js";
import { slider, numField, chips, toggles, select as sel, textField, check, color, section, iconBtn, ask } from "./ui.js";
import { signs, removeSign, useSign } from "./dialogs.js";

let cmds; const run = id => () => cmds[id].run();
const COLORS = ["#16181d", "#d0392b", "#c26a12", "#ffd84d", "#2f7d4f", "#2b6cb0", "#7a4fa3"], HILITE = ["#ffd84d", "#a8e06c", "#8fd3f4", "#f7a8c4", "#ffb86b"];
const btn = (t, f, c = "") => h("button", { class: "btn sm " + c, type: "button", onclick: f }, t), hint = t => h("p", { class: "hint" }, t);
let ctl = [], key = "";
const put = c => { ctl.push(c); return c.el; };

export function initPanels(commands) {
  cmds = commands; on("change", refresh); on("sel", refresh); on("tool", refresh); on("mode", refresh); on("pagesel", refresh); on("signs", () => { key = ""; refresh(); });
  $$("#lp [role=tab]").forEach(b => b.addEventListener("click", () => leftTab(b.dataset.tab)));
  on("change", () => { if (tab !== "thumbs") left(); }); on("cur", () => { if (tab === "outline") left(); });
}
/** 選んでいるもの・道具が変わったら作り直し、同じなら値だけ合わせる */
export function refresh() {
  if (!D.state) return; const ed = editingObj(), O = ed ? [ed] : selObjs(), k = [T.mode, T.tool, O.map(o => o.id + styKey(o)).join(), !!ed, T.mode === "page" ? V.sel.size + "/" + targetPages().some(p => p.scan) : "", !O.length && T.tool === "sign" ? T.sign?.id : ""].join("|");
  if (k === key) { ctl.forEach(c => c.refresh()); marks(); return; } key = k; ctl = [];
  const b = $("#props"); b.replaceChildren(...(O.length ? forObjs(O, !!ed) : T.mode === "page" ? forPages() : T.tool !== "select" && T.tool !== "hand" && T.tool !== "eraser" ? forTool() : forDoc())); marks();
}
const marks = () => { for (const [id, f] of [["num", s => s.num.on], ["hf", s => s.hf.on], ["wm", s => s.wm.on]]) $(`#props [data-sec=${id}]`)?.classList.toggle("mod", f(D.state.deco)); };
const pane = (id, ...a) => { const e = section(...a); e.dataset.sec = id; return e; };

/* ---------- 見た目：選んだもの・道具のどちらにも使う ---------- */
function styleFields(k, get, set) {
  const G = p => () => get(p), S = p => (v, d) => set({ [p]: v }, d), out = [], base = BASE[k] || {};
  const op = () => out.push(put(slider({ label: "不透明度", min: 5, max: 100, def: Math.round((base.op ?? 1) * 100), get: () => { const v = get("op"); return v == null ? null : Math.round(v * 100); }, set: (v, d) => set({ op: v / 100 }, d) })));
  const wid = (min = .5) => out.push(put(slider({ label: "太さ", min, max: 20, step: .5, def: base.width, get: G("width"), set: S("width") })));
  if (["highlight", "underline", "strike", "note"].includes(k)) { out.push(put(color({ label: "色", get: G("color"), set: S("color"), presets: k === "highlight" || k === "note" ? HILITE : COLORS }))); if (k !== "note") op(); }
  if (k === "ink") { out.push(put(color({ label: "色", get: G("color"), set: S("color"), presets: COLORS }))); wid(); op(); }
  if (k === "shape" || k === "line") {
    out.push(put(color({ label: "線の色", get: G("stroke"), set: S("stroke"), presets: COLORS, none: k === "shape" }))); wid(); out.push(put(chips({ label: "線の種類", opts: [[false, "実線"], [true, "破線"]], get: () => !!get("dash"), set: S("dash") })));
    if (k === "shape") { out.push(put(color({ label: "塗り", get: G("fill"), set: S("fill"), presets: ["#ffffff", ...COLORS.slice(0, 5)], none: true }))); const n = hint("塗りつぶしても、下の文字は PDF に残ります。隠したい情報には使わないでください。"); out.push(put({ el: n, refresh: () => { n.hidden = !get("fill"); } })); n.hidden = !get("fill"); } op();
  }
  if (k === "text") {
    out.push(put(chips({ label: "書体", opts: Object.entries(FONTS).map(([a, f]) => [a, f.name]), get: G("font"), set: S("font") })), h("div", { class: "g2", style: "margin-top:12px" }, put(numField({ label: "大きさ", unit: "pt", min: 2, max: 400, get: G("size"), set: S("size") })), put(numField({ label: "行間", min: .8, max: 4, get: G("lh"), set: S("lh") }))),
      h("div", { style: "margin-top:12px" }, put(toggles([{ label: "太字", get: G("bold"), set: S("bold") }]))), put(chips({ label: "揃え", opts: [["left", "左"], ["center", "中央"], ["right", "右"]], get: G("align"), set: S("align") })),
      put(color({ label: "文字の色", get: G("color"), set: S("color"), presets: COLORS })), put(color({ label: "地の色", get: G("bg"), set: S("bg"), presets: ["#ffffff", "#ffd84d"], none: true }))); op();
  }
  if (k === "stamp") {
    out.push(put(chips({ label: "文字", opts: STAMPS.map(s => [s, s]), get: () => get("kind") === "rect" ? get("label") : null, set: v => set({ kind: "rect", label: v, sub: "", sub2: "" }, true) })),
      put(chips({ label: "形", opts: [["rect", "四角"], ["round", "日付印"]], get: G("kind"), set: v => set(v === "round" ? { kind: v, label: "確認", sub: DATE_FORMATS.dot(new Date()).slice(2), sub2: "氏名" } : { kind: v, label: "承認済", sub: "", sub2: "" }, true) })));
    const f = [["label", "上段・文字"], ["sub", "日付など"], ["sub2", "下段"]].map(([p, l]) => put(textField({ label: l, get: G(p), set: S(p) }))); const two = put({ el: f[2], refresh: () => { f[2].hidden = get("kind") !== "round"; } }); two.hidden = get("kind") !== "round"; out.push(h("div", { class: "stack" }, f), put(color({ label: "色", get: G("color"), set: S("color"), presets: ["#c8321f", "#2b6cb0", "#2f7d4f", "#16181d"] }))); op();
  }
  if (k === "check") { out.push(put(chips({ label: "記号", opts: [["check", "✓"], ["cross", "✕"], ["circle", "○"]], get: G("kind"), set: S("kind") })), put(color({ label: "色", get: G("color"), set: S("color"), presets: COLORS }))); op(); }
  if (k === "sign") { out.push(put(color({ label: "色", get: G("color"), set: S("color"), presets: ["#16181d", "#1f3a8a", "#d0392b"] }))); op(); }
  if (k === "image") op();
  return out;
}
const NAME = o => o.type === "mark" ? TOOLS[o.kind][0] : o.type === "ink" ? (o.sig ? "署名" : "ペン") : o.type === "image" ? (o.sig ? "署名" : "画像") : o.type === "shape" ? TOOLS[o.kind][0] : o.type === "line" ? (o.arrow ? "矢印" : "直線") : o.type === "stamp" ? (["rect", "round"].includes(o.kind) ? "スタンプ" : "チェック") : { text: "テキスト", note: "付箋" }[o.type];
/** スタンプは、文字が変わったら幅を合わせる */
function restamp(o, p) { const n = { ...o, ...p }; if (n.type !== "stamp" || !("label" in p || "sub" in p || "kind" in p)) return n; const a = stampSize(o), b = stampSize(n), k = o.kind === n.kind ? o.h / a[1] : 1, w = b[0] * k, hh = b[1] * k; return { ...n, x: o.x + (o.w - w) / 2, y: o.y + (o.h - hh) / 2, w, h: hh }; }

function forObjs(O, editing) {
  const one = O.length === 1 ? O[0] : null, ks = new Set(O.map(styKey)), k = ks.size === 1 ? [...ks][0] : null, cur = () => editing ? [editingObj()] : selObjs(), out = [];
  const get = p => { const L = cur(); if (!L[0]) return null; const v = L[0][p]; return L.every(o => o[p] === v) ? v : p === "op" || p === "width" || p === "size" || p === "lh" ? null : v; };
  const set = (p, done) => { if (k) setSty(k, p); if (editing) return patchEd(p); const go = () => patchSel(o => restamp(o, p), one ? NAME(one) + "の見た目" : "見た目", done); if (p.font || "bold" in p) loadFonts(cur().map(o => fontKey(p.font || o.font, p.bold ?? o.bold))).then(go); else go(); };
  if (k) out.push(section("style", one ? NAME(one) : `${O.length} 個のもの`, "Style", styleFields(k, get, set), true)); else out.push(h("p", { class: "empty" }, `${O.length} 個を選んでいます`));
  if (one && !editing && !["text", "image"].includes(one.type) && styKey(one) !== "sign" && styKey(one) !== "check") { const f = textField({ label: one.type === "note" ? "本文" : "この注釈へのコメント", area: true, rows: one.type === "note" ? 6 : 3, get: () => selObjs()[0]?.note || "", set: (v, d) => patchSel({ note: v }, "コメント", d) }); f.input.id = "noteIn"; out.push(section("comment", "コメント", "Comment", [put(f)], true)); }
  if (one && !editing && !["mark", "line"].includes(one.type)) out.push(section("place", "位置と大きさ", "Transform", [placeFields()], false));
  if (!editing) out.push(h("div", { class: "row pad" }, btn("前面へ", () => order(true)), btn("背面へ", () => order(false)), btn("複製", run("dup")), btn("削除", deleteSel, "del")));
  return out;
}
/** 位置は、見た目の左上を 0,0 として出す */
function placeFields() {
  const o = () => selObjs()[0], ctr = () => { const p = selPage(), q = o(); return ap(viewMat(p), q.x + q.w / 2, q.y + q.h / 2); };
  const pos = i => numField({ label: "XY"[i], unit: "pt", get: () => { const q = o(); return q ? ctr()[i] - (i ? q.h : q.w) / 2 : null; }, set: (v, d) => { const q = o(), c = ctr(); c[i] = v + (i ? q.h : q.w) / 2; const [x, y] = ap(inv(viewMat(selPage())), ...c); patchSel({ x: x - q.w / 2, y: y - q.h / 2 }, "位置", d); } });
  const siz = (k, l) => numField({ label: l, unit: "pt", min: 1, get: () => o()?.[k], set: (v, d) => patchSel(q => { const r = ["image", "stamp", "ink"].includes(q.type) ? v / q[k] : null, n = { ...q, [k]: v }; if (r) { n.w = q.w * r; n.h = q.h * r; } if (q.type === "text") n.auto = false; return n; }, "大きさ", d), off: () => o()?.type === "note" || (o()?.type === "text" && k === "h") });
  const rot = numField({ label: "回転", unit: "°", min: -360, max: 360, get: () => { const q = o(); if (!q) return null; const v = norm360((q.rot || 0) + selPage().rot); return v > 180 ? v - 360 : v; }, set: (v, d) => patchSel({ rot: norm360(v - selPage().rot) }, "回転", d), off: () => o()?.type === "note" });
  return h("div", { class: "g2" }, [pos(0), pos(1), siz("w", "W"), siz("h", "H"), rot].map(put));
}

function forTool() {
  const t = T.tool, k = styKey(t), get = p => T.sty[k]?.[p], set = p => { setSty(k, p); if (p.font || "bold" in p) loadFonts([fontKey(T.sty.text.font, T.sty.text.bold)]); ctl.forEach(c => c.refresh()); };
  if (t === "sign") return [section("signs", "署名", "Signature", [signList(), h("div", { class: "row", style: "margin-top:12px" }, btn("署名を作る…", run("newSign"), "pri")), hint("見た目の署名です。電子証明書による電子署名ではありません。"), ...styleFields("sign", get, set)], true)];
  if (t === "date") return [section("date", "日付", "Date", [put(chips({ label: "形", opts: Object.entries(DATE_FORMATS).map(([a, f]) => [a, f(new Date())]), get: () => T.sty.date.fmt, set: v => setSty("date", { fmt: v }) })), hint("書体・大きさ・色は、テキストの設定を使います。")], true)];
  if (t === "image") return [h("p", { class: "empty" }, "画像を選ぶと、ページの中央に置きます。", h("br"), "ページに落としても置けます。"), h("div", { class: "row", style: "justify-content:center" }, btn("画像を選ぶ", run("pickImage")))];
  return [section("style", TOOLS[t][0], "Style", styleFields(k, get, set), true)];
}
function signList() {
  const L = signs(); if (!L.length) return h("p", { class: "hint", style: "margin:0" }, "署名はまだありません。");
  return h("div", { class: "signs" }, L.map(s => h("div", { class: "sg", "aria-selected": String(T.sign?.id === s.id) }, h("button", { type: "button", class: "sgp", title: "この署名を使う", onclick: () => useSign(s) }, h("img", { src: s.pic, alt: "署名" })), h("small", {}, s.keep ? "この端末に保存" : "閉じるまで"), iconBtn("trash", "署名を削除", () => removeSign(s), "sm del"))));
}

function forPages() {
  const n = V.sel.size, s = n ? `${n} ページ` : `${V.cur + 1} ページ目`;
  return [section("pg", "選んだページ", s, [h("div", { class: "row" }, btn("右に回転", run("rotR")), btn("左に回転", run("rotL")), btn("複製", run("dupPage")), targetPages().some(p => p.scan) && btn("スキャンを直す…", run("rescan")), btn("書き出す…", run("extract")), btn("削除", run("delPage"), "del")), hint("クリックで選択。Shift で範囲、Ctrl で追加。ドラッグで並べ替え。")], true),
    section("pgadd", "ページを追加", "Insert", [h("div", { class: "row" }, btn("ファイルから…", run("import")), btn("書類を撮る…", run("scan")), btn("白紙", run("blank"))), hint("今のページの後ろに入ります。PDF と画像（PNG・JPEG・WebP）を読み込めます。「書類を撮る」は、写真の傾きと影を直します。")], true),
    section("pgsplit", "分割", "Split", [h("div", { class: "row" }, btn("分割して書き出す…", run("split"))), hint("ページ数ごと、範囲ごと、しおりごとに分けられます。")], true)];
}

/* ---------- 何も選んでいないとき：文書全体 ---------- */
function forDoc() {
  const set = (g, p, done) => { const st = { ...D.state, deco: { ...D.state.deco, [g]: { ...D.state.deco[g], ...p } } }; loadFonts(decoFonts(st)).then(() => done ? commit({ num: "ページ番号", hf: "ヘッダー・フッター", wm: "透かし" }[g], st) : live(st)); };
  const g = (s, k) => () => D.state.deco[s][k], w = (s, k) => (v, d) => set(s, { [k]: v, ...(k !== "on" && !D.state.deco[s].on ? { on: true } : {}) }, d), onoff = s => put(toggles([{ label: "付ける", get: g(s, "on"), set: w(s, "on") }])), nf = (s, k, label, unit, min, max) => put(numField({ label, unit, min, max, get: g(s, k), set: w(s, k) }));
  const num = pane("num", "num", "ページ番号", "Page number", [onoff("num"), put(sel({ label: "位置", opts: [["bc", "下・中央"], ["br", "下・右"], ["bl", "下・左"], ["tc", "上・中央"], ["tr", "上・右"], ["tl", "上・左"]], get: g("num", "pos"), set: w("num", "pos") })), put(chips({ label: "形", opts: Object.keys(NUM_FMT).map(k => [k, NUM_FMT[k](1, 10)]), get: g("num", "fmt"), set: w("num", "fmt") })),
    h("div", { class: "g2", style: "margin-top:12px" }, nf("num", "start", "始まり", "", 0, 99999), nf("num", "from", "付け始め", "p", 1, 99999), nf("num", "size", "大きさ", "pt", 4, 72), nf("num", "margin", "余白", "pt", 4, 200)), put(color({ label: "色", get: g("num", "color"), set: w("num", "color"), presets: COLORS.slice(0, 3) }))], T.mode === "edit");
  const tf = (k, l) => put(textField({ label: l, get: g("hf", k), set: w("hf", k) })), hf = pane("hf", "hf", "ヘッダー・フッター", "Header", [onoff("hf"), h("p", { class: "sub" }, "上（左・中・右）"), h("div", { class: "g3" }, tf("hl", "左"), tf("hc", "中"), tf("hr", "右")), h("p", { class: "sub" }, "下（左・中・右）"), h("div", { class: "g3" }, tf("fl", "左"), tf("fc", "中"), tf("fr", "右")), hint("{page} {pages} {date} {name} は、ページ・総ページ数・日付・作品名に変わります。"), h("div", { class: "g2", style: "margin-top:12px" }, nf("hf", "size", "大きさ", "pt", 4, 72), nf("hf", "margin", "余白", "pt", 4, 200)), put(color({ label: "色", get: g("hf", "color"), set: w("hf", "color"), presets: ["#666c75", "#16181d"] })), put(check({ label: "最初のページには付けない", get: g("hf", "skipFirst"), set: w("hf", "skipFirst") }))], false);
  const wm = pane("wm", "wm", "透かし", "Watermark", [onoff("wm"), put(textField({ label: "文字", get: g("wm", "text"), set: w("wm", "text") })), put(slider({ label: "大きさ", min: 8, max: 200, def: 72, get: g("wm", "size"), set: w("wm", "size") })), put(slider({ label: "角度", min: -90, max: 90, def: 45, get: g("wm", "angle"), set: w("wm", "angle") })), put(slider({ label: "不透明度", min: 2, max: 100, def: 15, get: () => Math.round(D.state.deco.wm.op * 100), set: (v, d) => w("wm", "op")(v / 100, d) })), put(chips({ label: "並べ方", opts: [[false, "中央に 1 つ"], [true, "敷き詰める"]], get: g("wm", "tile"), set: w("wm", "tile") })), put(chips({ label: "重なり", opts: [[false, "文書の前"], [true, "文書の後ろ"]], get: g("wm", "back"), set: w("wm", "back") })), put(color({ label: "色", get: g("wm", "color"), set: w("wm", "color"), presets: ["#a3312a", "#666c75", "#2b6cb0"] }))], false);
  const kv = h("dl", { class: "kv" }), info = { el: kv, refresh: () => { const p = D.state.pages[V.cur], z = viewSize(p), mm = v => (v * 25.4 / 72).toFixed(0); kv.replaceChildren(...[["ページ数", D.state.pages.length], ["このページ", `${mm(z.w)} × ${mm(z.h)} mm`], ["元のファイル", p.src ? D.srcs.get(p.src).name : "白紙"]].flatMap(([a, b]) => [h("dt", {}, a), h("dd", {}, String(b))])); } }; info.refresh();
  return [pane("info", "info", "文書", "Document", [put(info), h("div", { class: "row", style: "margin-top:12px" }, btn("文書の情報…", run("info")))], true), num, hf, wm];
}

/* ---------- 左のパネル ---------- */
let tab = "thumbs", srcNotes = new Map();
export const curTab = () => tab;
export function leftTab(t) { tab = t; $$("#lp [role=tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === t))); $("#thumbs").hidden = t !== "thumbs"; $("#llist").hidden = t === "thumbs"; left(); }
export function resetPanels() { key = ""; srcNotes.clear(); }
function left() { if (!D.state || tab === "thumbs") return; const b = $("#llist"); if (b.contains(document.activeElement) && document.activeElement.matches("input")) return; b.replaceChildren(...(tab === "outline" ? outline() : comments())); }
const editOutline = (label, f) => { const walk = L => f(L).map(n => ({ ...n, children: walk(n.children) })); commit(label, { ...D.state, outline: walk(D.state.outline) }); };
function outline() {
  const rows = [], cur = D.state.pages[V.cur]?.id;
  const walk = (L, d) => L.forEach(n => {
    const nm = h("span", { class: "nm", title: n.title }, n.title), i = pageIdx(n.page), rename = async () => { const t = await ask("しおりの名前", "名前", n.title); if (t) editOutline("しおりの名前", M => M.map(x => x.id === n.id ? { ...x, title: t } : x)); };
    rows.push(h("div", { class: "lr", tabindex: 0, style: `padding-left:${4 + d * 14}px`, onclick: e => { if (!e.target.closest(".ib") && i >= 0) goPage(i); }, ondblclick: rename, onkeydown: e => { if (e.key === "Enter" && i >= 0) goPage(i); if (e.key === "F2") rename(); } }, h("i", { class: "dot", style: n.page === cur ? "opacity:1" : null }), nm, iconBtn("trash", "しおりを削除", () => editOutline("しおりを削除", M => M.filter(x => x.id !== n.id)), ""), h("small", {}, i >= 0 ? i + 1 : "—"))); walk(n.children, d + 1);
  }); walk(D.state.outline, 0);
  const add = btn("今のページを追加", async () => { const p = D.state.pages[V.cur], t = await ask("しおりを追加", "名前", `${V.cur + 1} ページ`, "追加"); if (!t) return; const L = [...D.state.outline], at = L.findIndex(n => pageIdx(n.page) > V.cur); L.splice(at < 0 ? L.length : at, 0, { id: uid(), title: t, page: p.id, children: [] }); commit("しおりを追加", { ...D.state, outline: L }); });
  return [h("div", { class: "lhead" }, add), ...(rows.length ? rows : [h("p", { class: "empty" }, "しおりはありません")])];
}
/** 元の PDF に入っているコメント。1 度読んだら覚えておく */
async function readNotes(p) { const k = p.src + "|" + p.index; if (srcNotes.has(k)) return; srcNotes.set(k, []); try { const L = (await (await srcPage(p)).getAnnotations()).filter(a => a.contentsObj?.str?.trim() && !["Widget", "Link", "Popup"].includes(a.subtype)).map(a => ({ who: a.titleObj?.str || "", text: a.contentsObj.str, y: a.rect[3] })); if (L.length) { srcNotes.set(k, L); if (tab === "comments") left(); } } catch { /* 読めない注釈は出さない */ } }
function comments() {
  const out = []; D.state.pages.forEach((p, i) => {
    if (p.src && i < 400) readNotes(p); const m = viewMat(p), old = srcNotes.get(p.src + "|" + p.index) || [];
    const L = p.objs.filter(o => o.type !== "text" && o.type !== "image" && !o.sig && styKey(o) !== "check"); if (!L.length && !old.length) return; out.push(h("p", { class: "sub" }, `${i + 1} ページ`));
    for (const o of L) { const q = o.type === "mark" ? o.rects[0] : o.type === "line" ? { x: o.x1, y: o.y1 } : o; out.push(h("button", { class: "cm", type: "button", "aria-pressed": String(T.sel.ids.has(o.id)), onclick: () => { goPage(i, ap(m, q.x, q.y)[1]); if (T.mode === "page") setMode("note"); setTool("select"); select(p.id, [o.id]); } }, h("i", { class: "cdot", style: `background:${o.color || o.stroke || "transparent"}` }), h("span", {}, h("b", {}, NAME(o) + (o.type === "stamp" ? `「${o.label}」` : "")), o.note && h("span", { class: "ct" }, o.note)))); }
    for (const a of old) out.push(h("button", { class: "cm", type: "button", onclick: () => goPage(i, p.rot ? null : p.box[3] - a.y) }, h("i", { class: "cdot" }), h("span", {}, h("b", {}, a.who || "元の PDF のコメント"), h("span", { class: "ct" }, a.text))));
  });
  return out.length ? out : [h("p", { class: "empty" }, "コメントはありません", h("br"), "注釈を付けると、ここに並びます")];
}
