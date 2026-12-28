// 書き出し・印刷・署名・文書の情報・案内
import { $, h, clamp, parseRanges, fmtBytes, safeName, download, makeZip, canvasBlob, pickFiles, uid, r2, normalizeImage } from "./util.js";
import { D, commit, emit, pageIdx } from "./doc.js";
import { V, targetPages } from "./viewer.js";
import { T, setTool, inkObj, simplify } from "./tools.js";
import { Link } from "./link.js";
import { buildPdf, eachCanvas, buildText, Stopped } from "./export.js";
import { strokeD, pathStr } from "./prims.js";
import { viewSize } from "./geom.js";
import { dialog, cancelAct, chips, slider, check, toggles, toast } from "./ui.js";
import { ls, idb } from "./store.js";

const field = (label, ...kids) => h("div", { class: "field" }, h("span", {}, label), h("div", { class: "fbody" }, kids));

/* ---------- パスワード ---------- */
export async function askPassword(name, wrong) {
  const i = h("input", { class: "in", type: "password", autocomplete: "off", autofocus: true });
  return dialog({ title: "パスワード", cls: "confirm", body: [h("p", { style: "margin-bottom:16px" }, `「${name}」はパスワードで保護されています。`), h("label", { class: "field" }, h("span", {}, "開くパスワード"), i), wrong && h("p", { class: "hint bad" }, "パスワードが違います。")], acts: [{ ...cancelAct }, { label: "開く", cls: "pri", run: () => i.value || false }] });
}
export const askRight = name => dialog({ title: "編集の制限", cls: "confirm", body: h("p", {}, `「${name}」は、作った人が編集を制限しています。編集する権利がある場合だけ続けてください。`), acts: [{ label: "キャンセル", value: null, focus: true }, { label: "続ける", cls: "pri", value: true }] });
/** 画像をページにするときの紙 */
export async function askPaper(n) {
  const o = ls.get("paper", { size: "a4", margin: 0 }), S = (k) => ({ get: () => o[k], set: v => { o[k] = v; } });
  const ok = await dialog({ title: "画像をページにする", small: `${n} 枚`, body: [field("紙の大きさ", chips({ opts: [["a4", "A4"], ["letter", "Letter"], ["fit", "画像に合わせる"]], ...S("size") }).el), field("余白", chips({ opts: [[0, "なし"], [28.35, "10 mm"]], ...S("margin") }).el), h("p", { class: "hint" }, "紙の向きは画像に合わせます。撮影場所などの情報は外します。書類を撮った写真は、Scandia で傾きと影を直せます。")], acts: [{ ...cancelAct }, { label: "傾きと影を直す…", value: "scan" }, { label: "読み込む", cls: "pri", value: true }] });
  if (ok === "scan") return ok; if (ok) ls.set("paper", o); return ok && o;
}

/* ---------- 書き出し ---------- */
const outlineGroups = st => { const at = st.outline.map(n => [pageIdx(n.page), n.title]).filter(a => a[0] >= 0).sort((a, b) => a[0] - b[0]).filter((a, i, L) => !i || a[0] !== L[i - 1][0]); if (at.length && at[0][0] > 0) at.unshift([0, "はじめ"]); return at.map(([s, t], i) => ({ idx: Array.from({ length: (at[i + 1]?.[0] ?? st.pages.length) - s }, (_, k) => s + k), name: t })); };
export async function exportDialog(preset = {}) {
  const st = D.state, total = st.pages.length, o = { fmt: "pdf", range: "all", ranges: "", split: "none", every: 1, compress: "none", annots: "keep", strip: false, lock: false, user: "", owner: "", print: true, copy: true, edit: true, dpi: 150, q: 90, ...ls.get("export", {}), ...preset };
  if (!V.sel.size && o.range === "sel") o.range = "all"; if (!st.outline.length && o.split === "outline") o.split = "none"; let ab = null, done = false;
  const name = h("input", { class: "in", value: st.name, spellcheck: "false" }), rng = h("input", { class: "in", placeholder: "1-3, 5", value: o.ranges, "aria-label": "ページの範囲" }), every = h("input", { class: "in n", inputmode: "numeric", value: o.every, "aria-label": "ページ数" }), srng = h("input", { class: "in", placeholder: "1-3, 4-8", "aria-label": "分ける範囲" });
  const user = h("input", { class: "in", type: "password", autocomplete: "new-password", "aria-label": "開くパスワード" }), owner = h("input", { class: "in", type: "password", autocomplete: "new-password", "aria-label": "権限パスワード" }), msg = h("p", { class: "hint", role: "status" }), bar = h("i", { style: "width:0" }), prog = h("div", { class: "exbar", hidden: true }, bar);
  const g = k => () => o[k], s = k => v => { o[k] = v; show(); };
  const pages = () => { if (o.range === "sel") return targetPages().map(p => pageIdx(p.id)); if (o.range === "cur") return [V.cur]; if (o.range === "part") { const r = parseRanges(rng.value, total); return r && r.flat(); } return st.pages.map((_, i) => i); };
  const groups = () => { const P = pages(); if (!P?.length) return null; if (o.fmt !== "pdf" || o.split === "none") return [{ idx: P }]; if (o.split === "every") { const n = clamp(parseInt(every.value) || 0, 0, 9999); if (!n) return null; const L = []; for (let i = 0; i < P.length; i += n) L.push({ idx: P.slice(i, i + n) }); return L; } if (o.split === "ranges") return parseRanges(srng.value, total)?.map(idx => ({ idx })) || null; const keep = new Set(P); return outlineGroups(st).map(q => ({ ...q, idx: q.idx.filter(i => keep.has(i)) })).filter(q => q.idx.length); };
  const F = {
    range: field("ページ", chips({ opts: [["all", "すべて"], ["sel", `選んだページ${V.sel.size ? `（${V.sel.size}）` : ""}`], ["cur", "今のページ"], ["part", "範囲"]], get: g("range"), set: s("range"), off: v => v === "sel" && !V.sel.size ? "ページを選ぶと使えます" : "" }).el, rng),
    split: field("分割", chips({ opts: [["none", "しない"], ["every", "ページ数ごと"], ["ranges", "範囲ごと"], ["outline", "しおりごと"]], get: g("split"), set: s("split"), off: v => v === "outline" && !st.outline.length ? "しおりがありません" : "" }).el, h("label", { class: "inl", "data-s": "every" }, every, "ページごと"), srng),
    comp: field("圧縮", chips({ opts: [["none", "なし"], ["light", "軽い"], ["std", "標準"], ["high", "強い"]], get: g("compress"), set: s("compress") }).el, h("p", { class: "hint", "data-c": "" })),
    ann: field("注釈", chips({ opts: [["keep", "注釈として残す"], ["burn", "ページに焼き付ける"]], get: g("annots"), set: s("annots") }).el, h("p", { class: "hint", "data-a": "" })),
    lock: field("保護と情報", check({ label: "パスワードを付ける", get: g("lock"), set: s("lock") }).el, h("div", { class: "lockb" }, h("label", { class: "field" }, h("span", {}, "開くパスワード"), user), h("label", { class: "field" }, h("span", {}, "権限パスワード（許可を変えるとき）"), owner), toggles([{ label: "印刷を許可", get: g("print"), set: s("print") }, { label: "コピーを許可", get: g("copy"), set: s("copy") }, { label: "編集を許可", get: g("edit"), set: s("edit") }]).el, h("p", { class: "hint" }, "パスワードは保存しません。忘れると開けなくなります。")), check({ label: "作成者などの情報を消す", get: g("strip"), set: s("strip") }).el),
    img: field("画質", chips({ opts: [[72, "72 dpi"], [150, "150 dpi"], [300, "300 dpi"]], get: g("dpi"), set: s("dpi") }).el, h("div", { "data-q": "" }, slider({ label: "JPEG 品質", min: 40, max: 100, def: 90, get: g("q"), set: s("q") }).el)),
  };
  const body = h("div", { class: "exf" }, h("label", { class: "field" }, h("span", {}, "ファイル名"), name), field("形式", chips({ opts: [["pdf", "PDF"], ["png", "PNG"], ["jpg", "JPEG"], ["txt", "テキスト"]], get: g("fmt"), set: s("fmt") }).el), Object.values(F), prog, msg); let goB, busy = false;
  function show() {
    if (busy) return; const pdf = o.fmt === "pdf"; for (const k of ["split", "comp", "ann", "lock"]) F[k].hidden = !pdf; F.img.hidden = !["png", "jpg"].includes(o.fmt); $("[data-q]", F.img).hidden = o.fmt !== "jpg"; rng.hidden = o.range !== "part"; $("[data-s]", F.split).hidden = o.split !== "every"; srng.hidden = o.split !== "ranges"; $(".lockb", F.lock).hidden = !o.lock;
    $("[data-c]", F.comp).textContent = { none: "画像はそのまま残します。", light: "見た目を変えずに小さくします。", std: "写真を 150 dpi ほどに縮めます。画面で見る・送るのに向きます。", high: "写真を 100 dpi ほどに縮めます。細かい写真は粗くなります。" }[o.compress];
    const notes = st.pages.some(p => p.objs.some(x => x.type === "note")); $("[data-a]", F.ann).textContent = o.annots === "keep" ? "ほかの PDF アプリで編集や返信ができます。" : "だれも動かせなくなります。" + (notes ? "付箋とコメントの本文は書き込みません。" : "コメントの本文は書き込みません。");
    const L = groups(), n = L?.reduce((a, q) => a + q.idx.length, 0); done = false; msg.classList.remove("bad"); msg.textContent = !L ? "ページの範囲を「1-3, 5」のように入力してください。" : L.length > 1 ? `${n} ページ · ${L.length} 個の PDF を ZIP にまとめます` : ["png", "jpg"].includes(o.fmt) && n > 1 ? `${n} 枚を ZIP にまとめます` : `${n} ページ`; if (goB) goB.disabled = !L;
  }
  [rng, every, srng].forEach(i => i.addEventListener("input", show));
  const go = async (_, b) => {
    const L = groups(); if (!L) return false; if (o.lock && !user.value && !owner.value) { msg.classList.add("bad"); msg.textContent = "パスワードを入力してください。"; user.focus(); return false; } if (o.lock && !user.value && o.print && o.copy && o.edit) { msg.classList.add("bad"); msg.textContent = "開くパスワードを入力するか、許可を減らしてください。"; return false; }
    if (o.lock && user.value && user.value === owner.value) { msg.classList.add("bad"); msg.textContent = "開くパスワードと権限パスワードは、別のものにしてください。"; return false; }
    ls.set("export", { compress: o.compress, annots: o.annots, strip: o.strip, dpi: o.dpi, q: o.q }); ab = new AbortController(); busy = true; b.disabled = true; b.textContent = "処理中…"; prog.hidden = false; msg.classList.remove("bad"); const cancel = cv.el; cancel.textContent = "止める"; const base = safeName(name.value.replace(/\.(pdf|png|jpe?g|txt|zip)$/i, "")), pc = v => { bar.style.width = v * 100 + "%"; msg.textContent = `書き出しています… ${Math.round(v * 100)}%`; };
    try {
      const warn = new Set(), sig = ab.signal, wid = String(total).length, files = []; let blob, fn;
      if (o.fmt === "pdf") { for (let i = 0; i < L.length; i++) { const q = L[i], data = await buildPdf(st, q.idx, { annots: o.annots, compress: o.compress, strip: o.strip, protect: o.lock ? { user: user.value, owner: owner.value, print: o.print, copy: o.copy, edit: o.edit } : null, sig, warn, prog: v => pc((i + v) / L.length) }); files.push({ name: `${base}_${String(i + 1).padStart(String(L.length).length, "0")}${q.name ? "_" + safeName(q.name).slice(0, 60) : ""}.pdf`, data }); } if (files.length === 1) { blob = new Blob([files[0].data], { type: "application/pdf" }); fn = base + ".pdf"; } }
      else if (o.fmt === "txt") { blob = new Blob([await buildText(st, L[0].idx, { sig, prog: pc })], { type: "text/plain;charset=utf-8" }); fn = base + ".txt"; }
      else { const P = L[0].idx, ty = o.fmt === "png" ? "image/png" : "image/jpeg"; await eachCanvas(st, P, o.dpi, async (c, i) => { files.push({ name: `${base}_${String(P[i] + 1).padStart(wid, "0")}.${o.fmt}`, data: new Uint8Array(await (await canvasBlob(c, ty, o.q / 100)).arrayBuffer()) }); }, { sig, prog: pc }); if (files.length === 1) { blob = new Blob([files[0].data], { type: ty }); fn = base + "." + o.fmt; } }
      if (!blob) { blob = makeZip(files); fn = base + ".zip"; } download(blob, fn); bar.style.width = "100%"; done = true; const src = [...D.srcs.values()].reduce((a, x) => a + x.bytes.length, 0);
      msg.textContent = `書き出しました：${fn}（${fmtBytes(blob.size)}${o.fmt === "pdf" && o.compress !== "none" && L.length === 1 && L[0].idx.length === total ? `、元は ${fmtBytes(src)}` : ""}）` + (warn.size ? `。この書体にない文字は □ になりました：${[...warn].slice(0, 10).join(" ")}` : ""); emit("exported", { name: fn, blob });
    } catch (e) { prog.hidden = true; if (e instanceof Stopped) msg.textContent = "止めました"; else { console.error(e); msg.classList.add("bad"); msg.textContent = "書き出せませんでした（" + (e.message?.match(/[ぁ-んァ-ン一-龥]/) ? e.message : "PDF の作りに対応していない所があります") + "）"; } }
    busy = false; ab = null; b.disabled = false; b.textContent = "書き出す"; cancel.disabled = false; cancel.textContent = done ? "閉じる" : "キャンセル"; return false;
  };
  const cv = { label: "キャンセル", run: () => { if (ab) { ab.abort(); cv.el.textContent = "止めています…"; cv.el.disabled = true; return false; } return null; } }, gv = { label: "書き出す", cls: "pri", run: go };
  const p = dialog({ title: "書き出し", small: `${total} ページ`, body, acts: [cv, gv], locked: () => busy }); goB = gv.el; show(); name.select(); return p;
}

/* ---------- 印刷 ---------- */
export async function printDialog() {
  const st = D.state, total = st.pages.length, box = h("div", { class: "pv" }, h("p", { class: "empty" }, "準備しています…")), rng = h("input", { class: "in", placeholder: `すべて（1-${total}）`, "aria-label": "ページの範囲" }), msg = h("p", { class: "hint", role: "status" }), nav = h("div", { class: "row", style: "justify-content:center;margin-top:10px" }); let at = 0, shots = [], ab = null, ready = null;
  const free = () => { shots.forEach(x => URL.revokeObjectURL(x.url)); shots = []; }, turn = d => { at = clamp(at + d, 0, shots.length - 1); draw(); }, n = h("small", {}), prev = h("button", { class: "btn sm", type: "button", onclick: () => turn(-1) }, "前"), next = h("button", { class: "btn sm", type: "button", onclick: () => turn(1) }, "次"); nav.append(prev, n, next);
  const draw = () => { const x = shots[at]; box.replaceChildren(x ? h("img", { src: x.url, alt: `${at + 1} 枚目の印刷の見本` }) : h("p", { class: "empty" }, "準備しています…")); n.textContent = shots.length ? `${at + 1} / ${shots.length}` : ""; prev.disabled = at <= 0; next.disabled = at >= shots.length - 1; };
  const make = async () => { ab?.abort(); const a = ab = new AbortController(), idx = rng.value.trim() ? parseRanges(rng.value, total)?.flat() : st.pages.map((_, i) => i); ready = null; pv.el.disabled = true; free(); at = 0; draw(); if (!idx) { msg.textContent = "ページの範囲を「1-3, 5」のように入力してください。"; return; } const L = []; try { await eachCanvas(st, idx, 200, async (c, i, z) => { const b = await canvasBlob(c, "image/jpeg", .92); if (a.signal.aborted) return; L.push({ url: URL.createObjectURL(b), ...z }); shots = L; if (i === 0) draw(); else { n.textContent = `${at + 1} / ${L.length}`; next.disabled = at >= L.length - 1; } msg.textContent = `準備しています… ${i + 1} / ${idx.length}`; }, { sig: a.signal }); if (a.signal.aborted) return; ready = L; pv.el.disabled = false; msg.textContent = `${L.length} ページ。用紙や部数は、次の画面で選びます。`; } catch (e) { if (!(e instanceof Stopped)) { console.error(e); msg.textContent = "印刷の準備ができませんでした"; } } };
  rng.addEventListener("change", make); const pv = { label: "印刷する", cls: "pri", run: () => { if (!ready) return false; const pr = $("#print"), css = h("style"), sizes = [...new Set(ready.map(x => `${r2(x.w)}pt ${r2(x.h)}pt`))]; css.textContent = sizes.map((z, i) => `@page s${i}{size:${z};margin:0}.s${i}{page:s${i}}`).join(""); pr.replaceChildren(css, ...ready.map(x => h("img", { src: x.url, class: "s" + sizes.indexOf(`${r2(x.w)}pt ${r2(x.h)}pt`), style: `width:${x.w}pt;height:${x.h}pt`, alt: "" }))); return Promise.all([...pr.querySelectorAll("img")].map(i => i.decode().catch(() => {}))).then(() => "print"); } };
  const p = dialog({ title: "印刷", body: [box, nav, field("ページ", rng), msg], acts: [{ ...cancelAct }, ...(Link ? [{ label: "冊子・割り付け…", value: "link" }] : []), pv] }); make(); const how = await p; if (how === "link") { ab?.abort(); Link.send("printfitpdf"); } else if (how === "print") { window.print(); setTimeout(() => $("#print").replaceChildren(), 1000); } else ab?.abort(); setTimeout(free, 60000);
}

/* ---------- 署名 ---------- */
let mine = [];
export const signs = () => mine;
export async function loadSigns() { try { mine = (await idb.all("signs")).map(pic); } catch { /* 保存できない環境 */ } }
function pic(s) { return { ...s, pic: s.strokes ? "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-s.width} ${-s.width} ${s.w + s.width * 2} ${s.h + s.width * 2}"><g fill="none" stroke="#16181d" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round">${s.strokes.map(q => `<path d="${pathStr(strokeD(q))}"/>`).join("")}</g></svg>`) : URL.createObjectURL(new Blob([s.bytes], { type: s.type })) }; }
export function useSign(s) { const ids = new Map(); T.sign = { ...s, asset() { if (!ids.has(D.id)) { const id = "a" + uid(); D.assets.set(id, { bytes: s.bytes, type: s.type, w: s.w, h: s.h }); ids.set(D.id, id); } return ids.get(D.id); } }; if (T.tool !== "sign") setTool("sign"); emit("signs"); }
export async function removeSign(s) { mine = mine.filter(x => x.id !== s.id); if (T.sign?.id === s.id) T.sign = null; try { await idb.del("signs", s.id); } catch { /* 保存していない */ } emit("signs"); }
export async function signDialog() {
  let how = "draw", strokes = [], im = null, clear = true, keep = false; const cv = h("canvas", { class: "sgc", width: 912, height: 360, "aria-label": "署名を書く所" }), c = cv.getContext("2d"), pv = h("div", { class: "sgi", hidden: true }), W = 3, cl = h("button", { class: "link", type: "button", onclick: () => { strokes = []; paint(); } }, "書き直す"), msg = h("p", { class: "hint bad", role: "status" });
  const paint = () => { c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 456, 180); c.strokeStyle = c.fillStyle = getComputedStyle(cv).color; c.lineWidth = W; c.lineCap = c.lineJoin = "round"; for (const q of strokes) c.stroke(new Path2D(pathStr(strokeD(q)))); };
  cv.addEventListener("pointerdown", e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); const at = ev => { const r = cv.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * 456, (ev.clientY - r.top) / r.height * 180]; }, q = at(e); strokes.push(q); paint(); const m = ev => { for (const k of ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]) q.push(...at(k)); paint(); }; cv.addEventListener("pointermove", m); cv.addEventListener("lostpointercapture", () => cv.removeEventListener("pointermove", m), { once: true }); });
  const load = async () => { const [f] = await pickFiles("image/png,image/jpeg,image/webp", false); if (!f) return; try { im = await normalizeImage(f); im.raw = im; await redo(); } catch { msg.textContent = "画像を開けませんでした。"; } };
  const redo = async () => { if (!im) return; const b = await createImageBitmap(new Blob([im.raw.bytes], { type: im.raw.type })), k = Math.min(1, 1200 / Math.max(b.width, b.height)), x = h("canvas"); x.width = Math.round(b.width * k); x.height = Math.round(b.height * k); const g = x.getContext("2d", { willReadFrequently: true }); g.drawImage(b, 0, 0, x.width, x.height); if (clear) { const d = g.getImageData(0, 0, x.width, x.height), a = d.data; for (let i = 0; i < a.length; i += 4) { const l = Math.min(a[i], a[i + 1], a[i + 2]); a[i + 3] = Math.min(a[i + 3], clamp((235 - l) / 60 * 255, 0, 255)); } g.putImageData(d, 0, 0); } im = { raw: im.raw, bytes: new Uint8Array(await (await canvasBlob(x, "image/png")).arrayBuffer()), type: "image/png", w: x.width, h: x.height }; pv.replaceChildren(h("img", { src: URL.createObjectURL(new Blob([im.bytes])), alt: "署名の画像" })); };
  const imgs = h("div", { hidden: true }, pv, h("div", { class: "row", style: "margin-top:12px" }, h("button", { class: "btn sm", type: "button", onclick: load }, "画像を選ぶ"), toggles([{ label: "白い所を透明にする", get: () => clear, set: v => { clear = v; redo(); } }]).el)), dr = h("div", {}, cv, h("div", { class: "row", style: "margin-top:8px" }, h("small", {}, "ペン・指・マウスで書いてください"), h("span", { style: "margin-left:auto" }, cl)));
  const body = [h("div", { style: "margin-bottom:16px" }, chips({ opts: [["draw", "手書き"], ["image", "画像"]], get: () => how, set: v => { how = v; dr.hidden = v !== "draw"; imgs.hidden = pv.hidden = v !== "image"; } }).el), dr, imgs, h("div", { style: "margin-top:16px" }, check({ label: "この端末に残す", get: () => keep, set: v => { keep = v; } }).el), h("p", { class: "hint" }, "見た目の署名です。電子証明書による電子署名ではありません。"), msg];
  const p = dialog({ title: "署名を作る", body, acts: [{ ...cancelAct }, { label: "使う", cls: "pri", run: () => { if (how === "draw") { const L = strokes.map(q => simplify(q, .35)); if (!L.length) { msg.textContent = "署名を書いてください。"; return false; } const o = inkObj(L, {}); return { id: uid(), strokes: o.strokes, w: o.bw, h: o.bh, width: W }; } if (!im) { msg.textContent = "画像を選んでください。"; return false; } return { id: uid(), bytes: im.bytes, type: im.type, w: im.w, h: im.h }; } }] }); paint();
  const s = await p; if (!s) return; s.keep = keep; if (keep) try { await idb.put("signs", s); } catch { s.keep = false; toast("署名を保存できませんでした（保存領域を確認してください）", true); } const q = pic(s); mine.push(q); useSign(q);
}

/* ---------- 文書の情報 ---------- */
export async function infoDialog() {
  const M = { ...D.state.meta }, F = [["title", "タイトル"], ["author", "作成者"], ["subject", "サブタイトル"], ["keywords", "キーワード"]].map(([k, l]) => h("label", { class: "field" }, h("span", {}, l), h("input", { class: "in", value: M[k] || "", spellcheck: "false", oninput: e => { M[k] = e.target.value; } })));
  const size = [...D.srcs.values()].reduce((a, s) => a + s.bytes.length, 0), kv = h("dl", { class: "kv" }, [["ページ数", D.state.pages.length], ["元のファイル", [...D.srcs.values()].map(s => s.name).join("、") || "なし"], ["元の大きさ", fmtBytes(size)]].flatMap(([a, b]) => [h("dt", {}, a), h("dd", {}, String(b))]));
  if (await dialog({ title: "文書の情報", body: [kv, h("div", { style: "height:24px" }), F, h("p", { class: "hint" }, "すべて消して渡したいときは、書き出しで「作成者などの情報を消す」を選んでください。")], acts: [{ ...cancelAct }, { label: "変更する", cls: "pri", value: true }] })) if (JSON.stringify(M) !== JSON.stringify(D.state.meta)) commit("文書の情報", { ...D.state, meta: M });
}

/* ---------- キーの一覧・案内 ---------- */
export const keysDialog = rows => dialog({ title: "ショートカット一覧", body: h("table", { class: "kt" }, h("tbody", {}, rows.map(r => h("tr", {}, r.length === 1 ? h("th", { colspan: 2 }, r[0]) : r.map(c => h("td", {}, c)))))), acts: [{ label: "閉じる", value: null }] });
const TOUR = [["#modes", "モード", "作業に合わせて、ページ・注釈・編集・署名を切り替えます。"], ["#tools", "道具", "左の列から道具を選びます。重ねると名前とキーが出ます。"], ["#lp", "ページ", "サムネイルのドラッグで並べ替え。しおりとコメントもここに出ます。"], ["#rp", "設定", "色や太さを変えます。何も選んでいないときは、ページ番号や透かしを付けられます。"], ["#exp", "書き出す", "圧縮・パスワード・画像への変換も、ここから選びます。"]];
export function tour(force) {
  if (!force && ls.get("tour")) return; ls.set("tour", true); $(".gbox")?.remove(); $(".gring")?.remove(); let i = 0; const L = TOUR.filter(t => { const e = $(t[0]); return e && e.offsetParent && e.getBoundingClientRect().width; }), ring = h("div", { class: "gring" }), box = h("div", { class: "gbox", role: "dialog", "aria-label": "使い方の案内" }); if (!L.length) return; document.body.append(ring, box);
  const end = () => { ring.remove(); box.remove(); removeEventListener("keydown", k, true); removeEventListener("resize", show); }, k = e => { if (e.key === "Escape") { e.stopPropagation(); end(); } };
  function show() { const [q, t, d] = L[i], r = $(q).getBoundingClientRect(); Object.assign(ring.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }); const nx = h("button", { class: "btn sm pri", type: "button", onclick: () => { if (++i < L.length) show(); else end(); } }, i < L.length - 1 ? "次へ" : "始める"); box.replaceChildren(h("h3", {}, t), h("p", {}, d), h("div", { class: "acts" }, h("span", { class: "n" }, `${i + 1} / ${L.length}`), h("button", { class: "link", type: "button", onclick: end }, "スキップ"), nx)); const w = box.offsetWidth, hh = box.offsetHeight, tall = r.height > 200; let x = tall ? (r.right + 14 + w < innerWidth ? r.right + 14 : r.left - w - 14) : r.left, y = tall ? r.top + 12 : r.bottom + 14; box.style.left = clamp(x, 12, innerWidth - w - 12) + "px"; box.style.top = clamp(y, 12, innerHeight - hh - 12) + "px"; nx.focus(); }
  addEventListener("keydown", k, true); addEventListener("resize", show); show();
}
