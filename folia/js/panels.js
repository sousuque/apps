// 右のパネル：選んでいるものに応じて替わる
import { $, h } from "./util.js";
import { section, slider, numField, chips, select, textField, color } from "./ui.js";
import { S, change, photoOf, used } from "./state.js";
import { mapPage, mapItem, setTemplate, setRole, newText, reshape, ROLE, unmove } from "./model.js";
import { TPL, SIZE_NAME, sizeOf, framesOf, bodyOf, dimsOf, r2 } from "./geom.js";
import { FONTS, weightOf } from "./type.js";
import * as Edit from "./edit.js"; import * as Cull from "./cull.js"; import * as Over from "./overview.js";
import { toast } from "./ui.js";

let key = "", ctrls = [], ctx = {}, wantFocus = false;
export const init = c => { ctx = c; };
const add = (...L) => L.map(c => { if (c.refresh) ctrls.push(c); return c.el || c; });
const sub = t => h("p", { class: "sub" }, t), btns = (...L) => h("div", { class: "row" }, L.map(([t, f, cls = ""]) => h("button", { class: "btn sm " + cls, type: "button", onclick: f }, t)));
const show = (el, on) => { ctrls.push({ refresh: () => { el.hidden = !on(); } }); el.hidden = !on(); return el; };

/* ---------- ひな形の見本 ---------- */
export function tplSvg(tpl, book) {
  const T = TPL[tpl], W = book.size.w * T.span, H = book.size.h, fake = { ...book, bind: book.bind }, page = { span: T.span, tpl, margin: null, items: [] }, B = bodyOf(fake, page, 2); let s = `<rect x="0" y="0" width="${W}" height="${H}" vector-effect="non-scaling-stroke"/>`;
  for (const f of framesOf(tpl, B, book.gap, W, H, book.bind)) s += `<rect class="f" x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}"/>`; if (T.span === 2) s += `<path class="t" style="stroke:var(--line)" d="M${W / 2} 0V${H}" vector-effect="non-scaling-stroke"/>`;
  if (!T.n) s += [.42, .5, .58].map((y, i) => `<path class="t" d="M${W * (i ? .28 : .34)} ${H * y}H${W * (i ? .72 : .66)}" vector-effect="non-scaling-stroke"/>`).join(""); return `<svg viewBox="-1 -1 ${W + 2} ${H + 2}" aria-hidden="true">${s}</svg>`;
}
export function applyTpl(ids, tpl) {
  let out = 0; const s = new Set(ids), book = { ...S.book, pages: S.book.pages.map(p => { if (!s.has(p.id)) return p; const r = setTemplate(p, tpl, S.book.bind); out += r.out; return r.page; }) }; change(book, "ひな形を変更"); S.sel = []; S.crop = null; if (S.view === "edit" && ids[0]) Edit.goPage(ids[0]); if (out) toast(`枠に入らない ${out} 枚の写真をページから外しました`);
}
function tplPicker(get, ids) { const box = h("div", { class: "tpls" }), bs = TPL.slice(1).map(t => { const b = h("button", { class: "tpl", type: "button", title: t.name, html: tplSvg(t.id, S.book) + `<span>${t.name}</span>`, onclick: () => applyTpl(ids(), t.id) }); box.append(b); return [t.id, b]; }); const refresh = () => { const v = get(); for (const [t, b] of bs) b.setAttribute("aria-pressed", String(t === v)); }; refresh(); return { el: box, refresh }; }

/* ---------- 選んだもの ---------- */
const G = () => Edit.selected(), first = () => G()[0];
const setSel = (v, label, live, tag) => { const ids = S.sel, book = { ...S.book, pages: S.book.pages.map(p => p.items.some(i => ids.includes(i.id)) ? { ...p, items: p.items.map(i => ids.includes(i.id) ? { ...i, ...(typeof v === "function" ? v(i) : v) } : i) } : p) }; change(book, label, { live, tag }); };
const same = f => { const L = G().map(g => f(g)); return L.length && L.every(v => v === L[0]) ? L[0] : null; };
function frameFields() {
  const F = [["X", "x"], ["Y", "y"], ["幅", "w"], ["高さ", "h"]].map(([label, k]) => numField({ label, unit: "mm", min: k === "w" || k === "h" ? 3 : -1e3, max: 2e3, get: () => { const g = first(); return g ? r2(g.q.rect[k]) : null; }, set: (v, done) => { const g = first(); if (!g) return; const r = g.q.rect; setSel({ x: r2(r.x), y: r2(r.y), w: r2(r.w), h: r2(r.h), moved: true, [k]: v }, "枠の位置と大きさ", !done); } }));
  const back = h("div", { class: "row" }, h("button", { class: "link", type: "button", onclick: () => setSel(unmove, "ひな形の位置に戻す") }, "ひな形の位置に戻す")); return [h("div", { class: "g2" }, add(...F)), show(back, () => G().some(g => g.it.moved))];
}
export const capOf = id => { const g = Edit.find(id); return g?.page.items.find(i => i.for === id) || null; };
function photoPanel(id) {
  const g0 = Edit.find(id), ph = () => Edit.find(id)?.q.photo, view = () => Edit.find(id)?.q.view, out = [];
  if (!g0.it.photo) return [h("div", { class: "empty" }, "空の枠です。", h("br"), "左の写真をここへ引くか、ダブルクリックで入れます。"), section("frame", "枠", "Frame", frameFields(), true)];
  const info = h("p", { class: "hint" }); ctrls.push({ refresh() { const v = view(), p = ph(); if (!v || !p) return; info.textContent = `印刷時 ${Math.floor(v.dpi)} dpi${v.dpi < 200 ? "（200 dpi 未満。粗く見えることがあります）" : ""}`; info.classList.toggle("bad", v.dpi < 200); } });
  const pos = k => slider({ label: k === "cx" ? "左右の位置" : "上下の位置", min: 0, max: 100, def: 50, unit: "%", get: () => Math.round((view()?.[k] ?? .5) * 100), set: (v, done) => setSel({ [k]: v / 100 }, "写真の位置", !done) });
  const crop = h("div", {}, add(slider({ label: "拡大", min: 100, max: 400, def: 100, unit: "%", get: () => Math.round((first()?.it.z || 1) * 100), set: (v, done) => setSel({ z: v / 100 }, "写真の拡大", !done) }), pos("cx"), pos("cy")), h("p", { class: "hint" }, "写真をダブルクリックすると、紙面の上で動かせます。"));
  out.push(section("photo", "写真", "Photo", [...add(chips({ label: "入れ方", opts: [["cover", "いっぱいに", "枠いっぱいに広げ、はみ出した所を切り抜く"], ["contain", "全体を入れる", "切り抜かずに、写真全体を枠に収める"], ["auto", "自動", "隠れる所が 20% 以下なら、いっぱいに広げる"]], get: () => same(g => g.it.fit), set: v => setSel({ fit: v }, "写真の入れ方") })), show(crop, () => view()?.fit === "cover"), info, btns(["90° 回す", () => Cull.turnPhoto([ph().id])], ...(ctx.imagedit() ? [["Imagedit で直す", () => ctx.toImagedit(ph())]] : [])), show(h("div", { class: "row" }, h("button", { class: "link", type: "button", onclick: () => ctx.restore(ph()) }, "元の写真に戻す")), () => !!ph()?.edit)], true));
  /* 説明は、書き始めたときに作り、空にしたら消す */
  const cap = textField({ label: "この写真の説明", area: true, rows: 2, placeholder: "写真の下に出ます", get: () => capOf(id)?.text || "", set: (v, done) => setCap(id, v, done) }), more = h("div", { class: "row" }, h("button", { class: "link", type: "button", onclick: () => { const c = capOf(id); if (c) Edit.select([c.id]); } }, "書体や大きさを変える")); out.push(section("cap", "説明", "Caption", [...add(cap), show(more, () => !!capOf(id))], true));
  out.push(section("frame", "枠", "Frame", frameFields(), true), h("div", { class: "row pad" }, h("button", { class: "btn sm del", type: "button", onclick: Edit.remove }, "写真を外す"))); return out;
}
function setCap(id, v, done) {
  const g = Edit.find(id), c = capOf(id); if (!g) return; if (!c && !v.trim()) return; const over = [1, 8].includes(g.page.tpl) && !g.it.moved, tag = "cap:" + id;
  if (done && c && !v.trim()) { change(mapPage(S.book, g.page.id, p => ({ ...p, items: p.items.filter(i => i !== c) })), "説明を削除"); return; }
  if (!c) { const last = S.book.pages.flatMap(p => p.items).filter(i => i.role === "caption" && i.text).at(-1), like = last ? { font: last.font, weight: last.weight, size: last.size, lead: last.lead, track: last.track, align: last.align, vert: last.vert } : {}, t = newText("caption", S.book.bind, { ...like, for: id, text: v, ...(over ? { color: ctx.tone(g.q.photo) } : {}) }); change(mapPage(S.book, g.page.id, p => ({ ...p, items: [...p.items, t] })), "説明を追加", { tag }); return; }
  if (v !== c.text) change(mapPage(S.book, g.page.id, p => mapItem(p, c.id, i => ({ ...i, text: v }))), "説明を編集", { tag });
}
function textPanel(id) {
  const it = () => Edit.find(id)?.it, one = S.sel.length === 1, set = (v, l, live) => setSel(v, l, live), fonts = () => [...Object.entries(FONTS).map(([k, f]) => [k, f.name]), ...ctx.fonts().filter(f => !f.next || f.id === it()?.font).map(f => [f.id, f.name + (f.next ? "（前のもの）" : "")]), ...(it() && !FONTS[it().font] && !ctx.fonts().some(f => f.id === it().font) ? [[it().font, (S.book.fonts?.[it().font] || "名前不明") + "（見つかりません）"]] : [])];
  const ta = one && textField({ label: "本文", area: true, rows: 5, placeholder: "ここに書くと、紙面に出ます", get: () => it()?.text ?? "", set: v => { if (v !== it()?.text) change(mapPage(S.book, Edit.find(id).page.id, p => mapItem(p, id, i => ({ ...i, text: v }))), "文字を編集", { tag: "text:" + id }); } });
  if (ta) { ta.input.id = "body"; if (wantFocus) setTimeout(() => { ta.input.focus(); ta.input.select(); }, 30); } wantFocus = false;
  const over = h("p", { class: "hint bad" }, "枠に入りきらない行は、出ていません。枠を広げるか、文字を小さくしてください。"), miss = h("p", { class: "hint bad" }); ctrls.push({ refresh() { const l = Edit.find(id)?.q.lay; miss.hidden = !l?.miss.length; miss.textContent = l?.miss.length ? `「${l.miss.join("")}」は、この書体にありません。□ で出ます。` : ""; } });
  const roles = Object.entries(ROLE).filter(([k]) => k !== "caption" || it().role === "caption"), fsel = select({ label: "書体", opts: [...fonts(), ["+", "書体を足す…"]], get: () => same(g => g.it.font), set: async v => { if (v === "+") { const f = await ctx.addFont(); if (f) { change({ ...S.book, fonts: { ...S.book.fonts, [f.id]: f.name } }, "書体を追加", { tag: "font" }); setSel({ font: f.id, weight: 400 }, "書体", false, "font"); } key = ""; render(true); return; } if (v.startsWith("u:")) S.book = { ...S.book, fonts: { ...S.book.fonts, [v]: ctx.fonts().find(f => f.id === v)?.name || S.book.fonts[v] } }; setSel(i => ({ font: v, weight: weightOf(v, i.weight) }), "書体"); key = ""; render(); } });
  const W = FONTS[it().font] ? Object.keys(FONTS[it().font].w).map(Number) : null, sl = (label, k, min, max, def, unit = "", step = 1) => slider({ label, min, max, step, def, unit, get: () => same(g => g.it[k]), set: (v, done) => set({ [k]: v }, label, !done) }), dsz = { title: 28, chapter: 18, caption: 8, colophon: 8, free: 10 }[it().role], dl = { title: 160, chapter: 170, caption: 170, colophon: 180, free: 180 }[it().role];
  return [section("text", "文字", "Text", [...(ta ? add(ta) : [h("p", { class: "hint" }, `${S.sel.length} 個の文字を選んでいます`)]), show(over, () => !!Edit.find(id)?.q.lay?.over), miss, ...add(...(it().for ? [] : [chips({ label: "種類", opts: roles, get: () => same(g => g.it.role), set: v => { setSel(i => setRole(i, v), "文字の種類"); key = ""; render(); } })]), chips({ label: "向き", opts: [[false, "横書き"], [true, "縦書き"]], get: () => same(g => g.it.vert), set: v => setSel(i => ({ vert: v, ...(i.moved ? { w: i.h, h: i.w } : {}) }), "文字の向き") }))], true),
    section("type", "書体", "Type", [...add(fsel), ...(W ? add(chips({ label: "太さ", opts: W.map((w, i) => [w, i ? "太い" : "ふつう"]), get: () => same(g => g.it.weight), set: v => set({ weight: v }, "太さ") })) : []), h("div", { style: "margin-top:10px" }, add(sl("大きさ", "size", 4, 80, dsz, "", .5), sl("行送り", "lead", 100, 300, dl, "%", 5), sl("字間", "track", -100, 500, 0, "", 10))), ...add(chips({ label: "揃え", opts: [["start", "先頭"], ["center", "中央"], ["end", "末尾"], ["justify", "両端"]], get: () => same(g => g.it.align), set: v => set({ align: v }, "揃え") }), color({ label: "色", get: () => same(g => g.it.color) || first()?.it.color, set: (v, done) => set({ color: v }, "文字の色", !done), presets: ["#16181d", "#ffffff"] }))], true),
    ...(one ? [section("frame", "枠", "Frame", frameFields(), true)] : []), h("div", { class: "row pad" }, h("button", { class: "btn sm del", type: "button", onclick: Edit.remove }, "削除"))];
}
export function focusText() { const b = $("#body"); if (b && S.sel.length === 1) { if (innerWidth <= 1023) $("#editor").classList.add("open-r"); b.focus(); b.select(); } else { wantFocus = true; if (innerWidth <= 1023) $("#editor").classList.add("open-r"); } }

/* ---------- ページと本 ---------- */
function pagePanel(ids) {
  const P = () => S.book.pages.filter(p => ids().includes(p.id)), one = f => { const L = P().map(f); return L.length && L.every(v => JSON.stringify(v) === JSON.stringify(L[0])) ? L[0] : null; }, all = (fn, label, live) => { const s = new Set(ids()); change({ ...S.book, pages: S.book.pages.map(p => s.has(p.id) ? fn(p) : p) }, label, { live }); };
  const mg = k => numField({ label: k === "out" ? "外側" : "ノド", unit: "mm", min: 0, max: Math.min(S.book.size.w, S.book.size.h) * .4, get: () => (one(p => p.margin) || S.book.margin)[k], set: (v, done) => all(p => ({ ...p, margin: { ...(p.margin || S.book.margin), [k]: v } }), "ページの余白", !done) });
  const L = [section("tpl", "ひな形", "Layout", add(tplPicker(() => one(p => p.tpl), ids)), true)];
  if (S.view === "edit") L.push(section("addt", "文字を足す", "Text", [h("div", { class: "chips" }, ["title", "chapter", "free", "colophon"].map(r => h("button", { class: "chip", type: "button", onclick: () => Edit.addText(r) }, ROLE[r])))], true));
  L.push(section("page", "このページ", "Page", [...add(color({ label: "背景色", get: () => one(p => p.bg), set: (v, done) => all(p => ({ ...p, bg: v }), "ページの背景色", !done), none: "本と同じ" })), sub("余白"), h("div", { class: "g2" }, add(mg("out"), mg("in"))), show(h("div", { class: "row" }, h("button", { class: "link", type: "button", onclick: () => all(p => ({ ...p, margin: null }), "余白を本に合わせる") }, "本と同じ余白に戻す")), () => P().some(p => p.margin)), btns(["白ページを足す", () => ctx.blank()], ["複製", () => ctx.copyPages(ids())], ["削除", () => ctx.delPages(ids()), "del"])], S.view === "over")); return L;
}
function bookPanel() {
  const b = () => S.book, re = (patch, label, live) => change(reshape(b(), patch), label, { live }), mg = k => numField({ label: k === "out" ? "外側" : "ノド", unit: "mm", min: 0, max: Math.min(b().size.w, b().size.h) * .4, get: () => b().margin[k], set: (v, done) => re({ margin: { ...b().margin, [k]: v } }, "余白", !done) });
  return section("book", "本の設定", "Book", [...add(chips({ label: "判型", opts: Object.entries(SIZE_NAME), get: () => b().size.preset, set: v => { re({ size: sizeOf(v, b().size.dir) }, "判型"); key = ""; render(); } }), chips({ label: "向き", opts: [["port", "縦"], ["land", "横"]], get: () => b().size.dir, off: () => b().size.preset === "SQ" && "正方形には向きがありません", set: v => { re({ size: sizeOf(b().size.preset, v) }, "向き"); key = ""; render(); } }), chips({ label: "開き", opts: [["left", "左開き", "横書きの本に向く"], ["right", "右開き", "縦書きの本に向く"]], get: () => b().bind, set: v => { re({ bind: v }, "開き"); key = ""; render(); } }), chips({ label: "とじ方", opts: [["flat", "無線とじ", "背をのりで固める。ノドの余白を広めにとる"], ["saddle", "中とじ", "真ん中を針金でとじる。ページ数は 4 の倍数"]], get: () => b().stitch, set: v => re({ stitch: v }, "とじ方") })), sub("余白と間隔"), h("div", { class: "g2" }, add(mg("out"), mg("in"), numField({ label: "写真の間隔", unit: "mm", min: 0, max: 20, get: () => b().gap, set: (v, done) => re({ gap: v }, "写真の間隔", !done) }))), ...add(color({ label: "背景色", get: () => b().bg, set: (v, done) => change({ ...b(), bg: v }, "背景色", { live: !done }), presets: ["#ffffff", "#f4f1ea", "#16181d"] }), textField({ label: "著者（奥付と PDF の情報に入ります）", get: () => b().author, set: (v, done) => { if (done && v !== b().author) change({ ...b(), author: v }, "著者"); } }))], S.view !== "edit");
}
function infoPanel(p) {
  const d = dimsOf(p), c = p.cam || {}, sh = c.t ? (c.t < .4 ? `1/${Math.round(1 / c.t)} 秒` : `${r2(c.t)} 秒`) : "", at = p.at.replace(/-/g, ".").replace("T", " ").replace(/\.\d+$/, "").slice(0, 16), rows = [["撮影日時", at + (p.atFrom === "file" ? "（日時はファイルのもの）" : "")], ["大きさ", `${d.w} × ${d.h}`], ["カメラ", c.model], ["レンズ", c.lens], ["露出", [c.f && `f/${r2(c.f)}`, sh, c.iso && `ISO ${c.iso}`].filter(Boolean).join("　")], ["ファイル名", p.name], ["使用", used().get(p.id) ? `${used().get(p.id)} 回` : "していません"]].filter(r => r[1]);
  return [section("info", "写真の情報", "Info", [h("dl", { class: "kv" }, rows.flatMap(([a, b]) => [h("dt", {}, a), h("dd", {}, b)]))], true), h("div", { class: "row pad" }, btnsIn([["90° 回す", () => Cull.turnPhoto(Cull.picked())], ...(ctx.imagedit() ? [["Imagedit で直す", () => ctx.toImagedit(p)]] : []), ...(p.edit ? [["元の写真に戻す", () => ctx.restore(p)]] : []), ["本から外す", () => ctx.dropPhotos(Cull.picked()), "del"]])), h("p", { class: "hint" }, "P 採用　U 保留　X 不採用。同じキーをもう一度押すと、未選別に戻ります。")];
}
const btnsIn = L => L.map(([t, f, cls = ""]) => h("button", { class: "btn sm " + cls, type: "button", onclick: f }, t));

/* ---------- 出す ---------- */
export function render(force) {
  const box = $("#props"); let k, make; const vis = S.book.size.preset + S.book.size.dir + S.book.bind;
  if (S.view === "cull") { const p = photoOf(S.photo), n = Cull.picked().length; k = p ? `c|${n}|${JSON.stringify([p.id, p.turn, p.edit?.hash, used().get(p.id)])}` : "c|"; make = () => p ? infoPanel(p) : [h("div", { class: "empty" }, "写真を選ぶと、撮影日時などが出ます。")]; }
  else if (S.view === "edit") { const g = G(), t = g.every(q => q.it.type === "text"); if (!g.length) { const p = Edit.curPage(); k = `p|${p?.id}|${vis}|${S.book.gap}`; make = () => [...(p ? pagePanel(() => [p.id]) : [h("div", { class: "empty" }, "このページは、見開きの位置を合わせるために入った白ページです。")]), bookPanel()]; } else if (t) { k = `t|${S.sel}|${g[0].it.role}`; make = () => textPanel(S.sel[0]); } else if (g.length === 1) { k = `i|${S.sel}|${g[0].it.photo}`; make = () => photoPanel(S.sel[0]); } else { k = `m|${S.sel}`; make = () => [h("div", { class: "empty" }, `${g.length} 個を選んでいます`), h("div", { class: "row pad" }, btnsIn([...(g.length === 2 && g.every(q => q.it.type === "photo") ? [["写真を入れ替える", () => Edit.swap(...S.sel)]] : []), ["写真を外す・削除", Edit.remove, "del"]]))]; } }
  else { const ids = Over.pickedPages().map(p => p.id); k = `o|${ids}|${vis}|${S.book.gap}`; make = () => ids.length ? [h("p", { class: "hint", style: "padding-top:12px" }, `${ids.length} ページを選んでいます`), ...pagePanel(() => ids)] : [bookPanel(), h("p", { class: "hint", style: "padding-top:14px" }, "ページを選ぶと、ひな形や背景色をまとめて変えられます。ドラッグで順番を入れ替え、ダブルクリックで編集します。")]; }
  if (k !== key || force) { const top = box.scrollTop, like = k.split("|")[0] === key.split("|")[0]; key = k; ctrls = []; box.replaceChildren(...make()); if (like) box.scrollTop = top; } for (const c of ctrls) c.refresh();
}
export const reset = () => { key = ""; };
