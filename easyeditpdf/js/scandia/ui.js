// Scandia の画面：取り込み → 四隅 → 見やすさ → 仕上げ
import { $, $$, h, s, uid, clamp, pickFiles } from "../util.js";
import { ls } from "../store.js";
import { cancelAct, chips, confirmDel, dialog, iconBtn } from "../ui.js";
import * as L from "../../vendor/pdf-lib/pdf-lib.esm.min.js";
import { FULL, PAPERS, validQuad } from "./core.js";
import { openSession } from "./session.js";

const PICK = "image/png,image/jpeg,image/webp", USABLE = "使える形式は PNG・JPEG・WebP です";
const MODES = [["raw", "元のまま", "傾きだけを直します"], ["doc", "書類", "影を消し、紙を白くします"], ["bw", "白黒", "白と黒だけにします。ファイルが小さくなります"], ["board", "板書", "ホワイトボードは地を白く、黒板は白い地に濃い字にします"]];
const CORNER = ["左上の角", "右上の角", "右下の角", "左下の角"], coarse = matchMedia("(pointer:coarse)");
const btn = (t, run, cls = "", title) => h("button", { class: "btn sm " + cls, type: "button", title, onclick: run }, t);

let css; const style = () => css ||= new Promise(res => { const l = h("link", { rel: "stylesheet", href: new URL("../../css/scandia.css", import.meta.url).href, onload: res, onerror: res }); document.head.append(l); });
/** 裏方（worker.js）に頼む */
function helper() {
  const w = new Worker(new URL("./worker.js", import.meta.url), { type: "module" }), wait = new Map(); let n = 0, dead = false;
  const fail = () => { dead = true; for (const [, r] of wait) r[1](new Error("worker")); wait.clear(); };
  w.addEventListener("message", e => { const r = wait.get(e.data.n); if (!r) return; wait.delete(e.data.n); if (e.data.err) r[1](new Error(e.data.err)); else r[0](e.data.res); }); w.addEventListener("error", fail);
  return { get dead() { return dead; }, call: (op, arg) => dead ? Promise.reject(new Error("worker")) : new Promise((res, rej) => { wait.set(++n, [res, rej]); w.postMessage({ n, op, arg }); }), end: () => { w.terminate(); fail(); } };
}

/** 紙の大きさ（pt）と、その中での絵の位置 */
function place(w, hh, paper) {
  const land = w > hh; let W, H; if (paper === "fit") { const k = 841.89 / Math.max(w, hh); W = w * k; H = hh * k; } else { [W, H] = PAPERS[paper]; if (land) [W, H] = [H, W]; }
  const k = Math.min(W / w, H / hh); let iw = w * k, ih = hh * k; if (W - iw < 1.5) iw = W; if (H - ih < 1.5) ih = H; return { W, H, x: (W - iw) / 2, y: (H - ih) / 2, iw, ih };
}
async function addPage(doc, r, paper) {
  const a = place(r.w, r.h, paper), p = doc.addPage([a.W, a.H]); if (!r.bits) return p.drawImage(await doc.embedJpg(r.bytes), { x: a.x, y: a.y, width: a.iw, height: a.ih });
  // 白黒は 1 画素 1 ビットのまま入れる
  const c = doc.context, ref = c.register(c.stream(r.bytes, { Type: "XObject", Subtype: "Image", Width: r.w, Height: r.h, ColorSpace: "DeviceGray", BitsPerComponent: 1, Filter: "FlateDecode" })), name = p.node.newXObject("Im", ref);
  p.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(a.iw, 0, 0, a.ih, a.x, a.y), L.drawObject(name), L.popGraphicsState());
}

/**
 * Scandia を開く。やめたら null
 *   files  はじめに取り込む画像
 *   embed  「画像から PDF を作る」の途中から。入れる場所は呼んだ側が決める
 *   edit   作ったページを直す：[{ blob, w, h, quad, mode, rot, paper }]
 *   doc    開いている PDF：{ n: ページ数, cur: 今のページ（0 から） }
 * 返すもの：{ bytes, pages: [{ blob, w, h, quad, mode, rot, paper } か、変えていなければ null], to: "new" | "add", at, done }
 */
export async function scan({ files = [], embed, edit, doc } = {}) {
  await style(); const W = helper(), sess = edit ? null : await openSession(!embed), pref = { mode: "doc", paper: "a4", ...ls.get("scandia", {}) }, photos = new Map(), fixed = !!edit;
  let S = { pages: [], paper: edit?.[0]?.paper || pref.paper }, cur = null, adding = 0, closed = false, view = null, viewKey = "", note = null, out = null, queue = Promise.resolve();
  if (edit) for (const e of edit) { const k = "p" + uid(); photos.set(k, { blob: e.blob, w: e.w, h: e.h }); S.pages.push({ id: uid(), photo: k, quad: e.quad, auto: true, mode: e.mode, rot: e.rot }); }
  if (sess?.back) { S = sess.back.state; for (const [k, v] of sess.back.photos) photos.set(k, v); note = [`前回の続きです（${S.pages.length} 枚）。`]; }
  cur = S.pages[0]?.id ?? null; const first = S, hist = [S]; let hi = 0;
  const page = () => S.pages.find(p => p.id === cur), at = id => S.pages.findIndex(p => p.id === id), keyOf = p => [p.photo, p.quad.join(), p.mode, p.rot, S.paper].join("|");

  /* ---------- 状態と履歴 ---------- */
  let tagNow = null;
  /** 状態を変えて履歴に残す。同じ tag が続く間は 1 つにまとめる */
  function commit(st, tag) { S = st; if (tag && tagNow === tag && hi) hist[hi] = S; else { hist.length = hi + 1; hist.push(S); if (hist.length > 101) hist.shift(); hi = hist.length - 1; } tagNow = tag || null; sess?.state(S); show(); }
  const patch = (f, id = cur) => commit({ ...S, pages: S.pages.map(p => p.id === id ? { ...p, ...f(p) } : p) });
  function travel(n) { const i = hi + n; if (i < 0 || i >= hist.length) return; hi = i; S = hist[i]; tagNow = null; if (at(cur) < 0) cur = S.pages[0]?.id ?? null; note = null; sess?.state(S); show(); }
  function go(id) { if (id === cur) return; cur = id; note = null; show(); }

  /* ---------- 画面 ---------- */
  const count = h("span", { class: "sstate" }), msg = h("span", { class: "sc-msg", role: "status" }), undo = iconBtn("undo", "取り消し（Ctrl+Z）", () => travel(-1)), redo = iconBtn("redo", "やり直し（Ctrl+Shift+Z）", () => travel(1)), fin = h("button", { class: "btn pri", type: "button", onclick: finish }, fixed ? "反映する" : "完了");
  const tabs = h("div", { class: "sc-tabs", role: "tablist", "aria-label": "表示" }, [["crop", "範囲"], ["out", "仕上がり"]].map(([v, t]) => h("button", { class: "tab", role: "tab", type: "button", "data-v": v, onclick: () => setView(v) }, t)));
  const pic = h("canvas"), dim = s("path", { class: "dim", "fill-rule": "evenodd" }), halo = s("path", { class: "halo" }), ln = s("path", { class: "ln" }), hd = CORNER.map((t, i) => s("circle", { class: "hd", tabindex: 0, role: "button", "aria-label": t + "（矢印キーで動かす）", "data-i": i })), svg = s("svg", {}, dim, halo, ln, ...hd), fit = h("div", { class: "sc-fit" }, pic, svg), loupe = h("canvas", { class: "sc-loupe", hidden: true, width: 280, height: 280, "aria-hidden": "true" });
  const crop = h("div", { class: "sc-pane sc-crop" }, fit, loupe), res = h("canvas", { role: "img", "aria-label": "仕上がり" }), outp = h("div", { class: "sc-pane sc-out" }, res);
  const shoot = (label, cls) => coarse.matches && h("button", { class: "btn " + cls, type: "button", onclick: () => camera() }, label);
  const empty = h("div", { class: "sc-empty" }, h("div", { class: "drop" }, h("span", {}, "書類や板書の写真から、傾きと影を直した PDF を作ります。", h("br"), "写真はどこにも送りません。"), h("div", { class: "row" }, shoot("撮る", "pri"), h("button", { class: "btn " + (coarse.matches ? "" : "pri"), type: "button", onclick: () => choose() }, "画像を選ぶ")), h("span", { class: "hint" }, coarse.matches ? "書類の四隅が入るように撮ってください。" : "ここに落とすか、貼り付けて（Ctrl+V）も取り込めます。")));
  const main = h("div", { class: "sc-main", "data-view": "crop" }, crop, h("i", { class: "vs" }), outp, empty);
  const mode = chips({ opts: MODES, get: () => page()?.mode, set: v => { note = null; pref.mode = v; ls.set("scandia", { ...ls.get("scandia", {}), mode: v }); patch(() => ({ mode: v })); if (tabs.offsetParent) setView("out"); } }); mode.el.setAttribute("aria-label", "見やすさ");
  const all = btn("すべてのページに", () => { const m = page().mode; commit({ ...S, pages: S.pages.map(p => ({ ...p, mode: m })) }); say(`すべてのページを「${MODES.find(x => x[0] === m)[1]}」にしました。`); }, "", "今の見やすさを、すべてのページに使う");
  const turn = d => patch(p => ({ rot: (p.rot + d + 360) % 360 })), move = d => { const i = at(cur), j = i + d; if (j < 0 || j >= S.pages.length) return; const L = [...S.pages]; [L[i], L[j]] = [L[j], L[i]]; commit({ ...S, pages: L }); };
  const prev = btn("前へ", () => move(-1), "", "このページを 1 つ前に動かす"), next = btn("後ろへ", () => move(1), "", "このページを 1 つ後ろに動かす");
  const tools = h("div", { class: "sc-tools" }, mode.el, all, h("div", { class: "row" }, btn("自動で合わせる", auto, "", "四隅をもう一度探す"), btn("全体にする", () => { note = null; patch(() => ({ quad: FULL, auto: true })); }, "", "画像全体を範囲にする"), btn("左に回転", () => turn(-90)), btn("右に回転", () => turn(90))), !fixed && h("div", { class: "row" }, prev, next, btn(coarse.matches ? "撮り直す" : "差し替える", retake, "", "このページの写真を入れ替える"), btn("削除", drop, "del")));
  const list = h("div", { class: "sc-list", role: "group", "aria-label": "ページ" }), adds = !fixed && h("div", { class: "sc-add" }, shoot("次を撮る", "sm"), h("button", { class: "btn sm", type: "button", onclick: () => choose() }, "画像を足す")), strip = h("div", { class: "sc-strip" }, list, adds);
  const d = h("dialog", { class: "scandia ed", "aria-label": "Scandia" }, h("header", { class: "abar" }, h("b", { class: "sc-brand" }, "Scandia"), count, h("span", { class: "sp" }), undo, redo, h("button", { class: "link", type: "button", onclick: quit }, "やめる"), fin), h("div", { class: "obar" }, tabs, msg), main, tools, strip);

  const say = (t, bad) => { note = [t, bad]; words(); };
  function words() {
    const p = page(); let t = "", bad = false; if (adding) t = `読み込んでいます…（残り ${adding} 枚）`; else if (note) [t, bad] = note; else if (p && tabs.offsetParent && main.dataset.view === "out") t = MODES.find(x => x[0] === p.mode)[2] + "。"; else if (p) t = p.auto === false ? "四隅が見つかりませんでした。角をドラッグして、書類に合わせてください。" : "角をドラッグすると、範囲を直せます。"; msg.textContent = msg.title = t; msg.classList.toggle("bad", !!bad);
  }
  function setView(v) { main.dataset.view = v; $$(".tab", tabs).forEach(b => b.setAttribute("aria-selected", String(b.dataset.v === v))); words(); layout(); }
  function show() {
    const p = page(), n = S.pages.length; count.textContent = n ? `${n} ${fixed ? "ページ" : "枚"}` : ""; main.classList.toggle("none", !p); tools.hidden = strip.hidden = !p; fin.disabled = !p || adding > 0; undo.disabled = hi <= 0; redo.disabled = hi >= hist.length - 1; words();
    if (p) { mode.refresh(); all.disabled = n < 2 || S.pages.every(q => q.mode === p.mode); prev.disabled = at(cur) <= 0; next.disabled = at(cur) >= n - 1; layout(); loadView(); } thumbs(); paint();
  }

  /* ---------- 写真と四隅 ---------- */
  let vw = 0, vh = 0, live = null;
  function layout() {
    const p = page(); if (!p) return; const f = photos.get(p.photo), r = crop.getBoundingClientRect(), pad = coarse.matches ? 26 : 30, k = Math.min((r.width - pad * 2) / f.w, (r.height - pad * 2) / f.h); if (!(k > 0)) return;
    vw = f.w * k; vh = f.h * k; fit.style.width = vw + "px"; fit.style.height = vh + "px"; svg.setAttribute("viewBox", `0 0 ${vw} ${vh}`); lines(live || p.quad);
  }
  function lines(q) {
    const P = q.map(([x, y]) => [x * vw, y * vh]), path = "M" + P.map(a => a.map(v => v.toFixed(1)).join(" ")).join("L") + "Z"; halo.setAttribute("d", path); ln.setAttribute("d", path); dim.setAttribute("d", `M0 0H${vw}V${vh}H0Z` + path);
    hd.forEach((c, i) => { c.setAttribute("cx", P[i][0]); c.setAttribute("cy", P[i][1]); c.setAttribute("r", coarse.matches ? 12 : 8); });
  }
  async function loadView() {
    const p = page(), k = p.photo; if (viewKey === k) return; viewKey = k; const f = photos.get(k); if (!view || view.k !== k) pic.style.visibility = "hidden";
    try { const bm = await W.call("view", { id: k, blob: f.blob }); if (closed || viewKey !== k) return bm.close(); view = { k }; pic.width = bm.width; pic.height = bm.height; pic.getContext("2d").drawImage(bm, 0, 0); bm.close(); pic.style.visibility = ""; } catch (e) { if (!closed) { console.warn(e); viewKey = ""; if (W.dead) broken(); } }
  }
  const broken = () => say("画像の処理を始められませんでした。ブラウザを新しくするか、開き直してください。", true);
  /** 指やカーソルで隠れる角のまわりを、反対の側に大きく出す */
  function zoom(i, px) {
    const x = loupe.getContext("2d"), r = crop.getBoundingClientRect(), css = getComputedStyle(d), col = n => css.getPropertyValue(n).trim(), k = 5 / (pic.width / vw), [cx, cy] = [live[i][0] * pic.width, live[i][1] * pic.height], M = 140; loupe.hidden = false; loupe.className = "sc-loupe " + (px - r.left < r.width / 2 ? "r" : "l");
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = col("--ph"); x.fillRect(0, 0, 280, 280); x.setTransform(k, 0, 0, k, M - cx * k, M - cy * k); x.drawImage(pic, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0);
    const to = j => [M + (live[j][0] * pic.width - cx) * k, M + (live[j][1] * pic.height - cy) * k]; for (const [w, c] of [[7, "--bg"], [3, "--acc"]]) { x.lineWidth = w; x.strokeStyle = col(c); x.beginPath(); x.moveTo(...to((i + 3) % 4)); x.lineTo(M, M); x.lineTo(...to((i + 1) % 4)); x.stroke(); }
  }
  /** 角を動かす。形がくずれる動きは受け付けない */
  function put(i, x, y) { const q = live.map((p, j) => j === i ? [clamp(x, 0, 1), clamp(y, 0, 1)] : p), f = photos.get(page().photo); if (validQuad(q, f.w, f.h)) { live = q; lines(q); } }
  crop.addEventListener("pointerdown", e => {
    const p = page(); if (!p || e.button || live) return; const r = fit.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, D = p.quad.map(q => Math.hypot(q[0] * vw - x, q[1] * vh - y)), i = D.indexOf(Math.min(...D)); if (D[i] > (e.pointerType === "mouse" ? 22 : 48)) return;
    e.preventDefault(); live = p.quad; const ox = p.quad[i][0] * vw - x, oy = p.quad[i][1] * vh - y, id = p.id; crop.setPointerCapture(e.pointerId); hd[i].classList.add("on"); hd[i].focus({ preventScroll: true }); zoom(i, e.clientX);
    const mv = ev => { if (ev.pointerId !== e.pointerId) return; put(i, (ev.clientX - r.left + ox) / vw, (ev.clientY - r.top + oy) / vh); zoom(i, ev.clientX); };
    const end = ev => { if (ev.pointerId !== e.pointerId) return; crop.removeEventListener("pointermove", mv); crop.removeEventListener("pointerup", end); crop.removeEventListener("pointercancel", end); hd[i].classList.remove("on"); loupe.hidden = true; const q = live; live = null; if (ev.type === "pointerup" && q !== p.quad) { note = null; patch(() => ({ quad: q, auto: true }), id); } else layout(); };
    crop.addEventListener("pointermove", mv); crop.addEventListener("pointerup", end); crop.addEventListener("pointercancel", end);
  });
  svg.addEventListener("keydown", e => { const i = +(e.target.dataset?.i ?? -1), m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (i < 0 || !m || live) return; e.preventDefault(); e.stopPropagation(); const p = page(), k = e.shiftKey ? 10 : 1; live = p.quad; put(i, p.quad[i][0] + m[0] * k / vw, p.quad[i][1] + m[1] * k / vh); const q = live; live = null; if (q !== p.quad) { note = null; commit({ ...S, pages: S.pages.map(a => a.id === cur ? { ...a, quad: q, auto: true } : a) }, "key" + cur + i); } });
  async function auto() { const p = page(), f = photos.get(p.photo); say("四隅を探しています…"); try { const q = await W.call("detect", { blob: f.blob }); if (closed || !S.pages.some(a => a.id === p.id)) return; note = null; if (q) patch(() => ({ quad: q, auto: true }), p.id); else say("四隅が見つかりませんでした。角をドラッグして、書類に合わせてください。", true); } catch (e) { if (!closed) { console.warn(e); broken(); } } }

  /* ---------- 仕上がりと見本 ---------- */
  let painted = "", painting = false;
  async function paint() {
    if (painting) return; painting = true;
    try { for (let p; !closed && (p = page()) && painted !== keyOf(p);) { const k = keyOf(p), f = photos.get(p.photo); outp.classList.add("busy"); const bm = await W.call("preview", { id: p.photo, blob: f.blob, w: f.w, h: f.h, max: 1200, page: { ...p, paper: S.paper } }); if (page() && keyOf(page()) === k) { res.width = bm.width; res.height = bm.height; res.getContext("2d").drawImage(bm, 0, 0); painted = k; res.dataset.key = k; } bm.close(); } }
    catch (e) { if (!closed) { console.warn(e); if (W.dead) broken(); } } finally { painting = false; outp.classList.remove("busy"); }
  }
  const pics = new Map(); let small = false; // ページ → { key, el }
  function thumbs() {
    const old = new Map([...list.children].map(e => [e.dataset.id, e]));
    const L = S.pages.map((p, i) => { let e = old.get(p.id); if (!e) { e = h("button", { type: "button", class: "sc-th", "data-id": p.id, onclick: () => go(p.id) }, h("span", { class: "sc-pic" }, h("canvas", { width: 1, height: 1 })), h("span", { class: "n" })); } const chk = p.auto === false; e.setAttribute("aria-pressed", String(p.id === cur)); e.classList.toggle("chk", chk); e.setAttribute("aria-label", `${i + 1} ページ目${chk ? "（四隅を確かめてください）" : ""}`); e.lastChild.textContent = chk ? `${i + 1} 要確認` : i + 1; return e; });
    if (L.length !== list.children.length || L.some((e, i) => list.children[i] !== e)) list.replaceChildren(...L); if (shownCur !== cur) { shownCur = cur; L[at(cur)]?.scrollIntoView({ block: "nearest", inline: "nearest" }); } drawThumbs();
  }
  let shownCur = null;
  async function drawThumbs() {
    if (small) return; small = true;
    try { for (let p; !closed && !adding && (p = [page(), ...S.pages].find(q => q && pics.get(q.id) !== keyOf(q)));) { const k = keyOf(p), f = photos.get(p.photo), bm = await W.call("preview", { id: p.photo, blob: f.blob, w: f.w, h: f.h, max: 240, page: { ...p, paper: S.paper } }), c = $(`[data-id="${p.id}"] canvas`, list); if (c) { c.width = bm.width; c.height = bm.height; c.getContext("2d").drawImage(bm, 0, 0); } bm.close(); pics.set(p.id, k); } }
    catch (e) { if (!closed) console.warn(e); } finally { small = false; }
  }

  /* ---------- 並べ替え：マウスはそのままドラッグ、指は長押ししてから ---------- */
  let sorting = false; list.addEventListener("contextmenu", e => { if (coarse.matches) e.preventDefault(); }); strip.addEventListener("touchmove", e => { if (sorting) e.preventDefault(); }, { passive: false });
  list.addEventListener("pointerdown", e => {
    const el = e.target.closest(".sc-th"); if (!el || e.button || fixed) return; const id = el.dataset.id, x0 = e.clientX, y0 = e.clientY, touch = e.pointerType !== "mouse"; let on = false, to = -1, t = 0;
    const begin = () => { on = sorting = true; el.classList.add("drag"); }, clear = () => $$(".before,.after", list).forEach(a => a.classList.remove("before", "after")); if (touch) t = setTimeout(begin, 350);
    const mv = ev => { if (!on) { const far = Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6; if (!far) return; if (touch) return end(); begin(); } clear(); const L = [...list.children], r = strip.getBoundingClientRect(); to = L.findIndex(a => { const b = a.getBoundingClientRect(); return ev.clientX < b.left + b.width / 2; }); if (to < 0) to = L.length; (L[to] ? L[to].classList.add("before") : L.at(-1).classList.add("after")); if (ev.clientX > r.right - 40) strip.scrollLeft += 12; else if (ev.clientX < r.left + 40) strip.scrollLeft -= 12; };
    const end = ev => { clearTimeout(t); removeEventListener("pointermove", mv); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); clear(); el.classList.remove("drag"); if (on) { const i = at(id); if (ev?.type === "pointerup" && to >= 0 && i >= 0 && to !== i && to !== i + 1) { const L = [...S.pages], [p] = L.splice(i, 1); L.splice(to > i ? to - 1 : to, 0, p); commit({ ...S, pages: L }); } } on = sorting = false; };
    addEventListener("pointermove", mv); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  });

  /* ---------- 取り込む ---------- */
  const snap = () => new Promise(r => { const i = h("input", { type: "file", accept: "image/*", capture: "environment", style: "display:none" }); i.addEventListener("change", () => { r([...i.files]); i.remove(); }); i.addEventListener("cancel", () => { r([]); i.remove(); }); d.append(i); i.click(); }), camera = async () => add(await snap());
  const choose = async () => add(await pickFiles(PICK));
  /** 順番に取り込む。into があれば、そのページの写真を入れ替える */
  function add(files, into) { if (!files.length || closed) return; if (into) files = files.slice(0, 1); adding += files.length; note = null; show(); queue = queue.then(() => take(files, into)); return queue; }
  async function take(files, into) {
    const bad = [], tag = "add" + uid(); let n = 0, miss = 0, first = null;
    for (const f of files) {
      if (closed) return; try {
        const r = await W.call("add", { blob: f }); if (closed) return; const k = "p" + uid(), p = { blob: r.blob, w: r.w, h: r.h }; photos.set(k, p); await sess?.photo(k, p); if (closed) return; adding--; const put = { photo: k, quad: r.quad || FULL, auto: !!r.quad }; if (!r.quad) miss++; n++;
        if (into) { if (at(into) >= 0) patch(() => ({ ...put, rot: 0 }), into); } else { const q = { id: uid(), ...put, mode: pref.mode, rot: 0 }; if (!first) { first = q.id; cur = q.id; } commit({ ...S, pages: [...S.pages, q] }, tag); }
      } catch (e) { if (closed) return; adding--; console.warn(e); if (W.dead) { adding = 0; show(); return broken(); } bad.push(f.name || "画像"); }
    }
    if (tabs.offsetParent) setView("crop"); show();
    if (bad.length) say(`開けませんでした：${bad.slice(0, 3).join("、")}${bad.length > 3 ? ` ほか ${bad.length - 3} 件` : ""}。${USABLE}。`, true); else if (n > 1) say(`${n} 枚を取り込みました。${miss ? `${miss} 枚は「要確認」です。角を書類に合わせてください。` : "角をドラッグすると、範囲を直せます。"}`); else if (n && !miss) say("四隅を見つけました。ずれていたら、角をドラッグして直せます。");
  }
  async function retake() { const id = cur; add(coarse.matches ? await snap() : await pickFiles(PICK, false), id); }
  function drop() { const i = at(cur); if (i < 0) return; const L = S.pages.filter(p => p.id !== cur); cur = (L[i] || L[i - 1])?.id ?? null; note = null; commit({ ...S, pages: L }); if (L.length) say("ページを削除しました。取り消しで戻せます。"); }

  /* ---------- 仕上げ ---------- */
  async function finish() {
    if (!S.pages.length || adding) return; const n = S.pages.length, o = { to: doc && !embed ? "add" : "new", pos: "after", no: doc ? doc.cur + 1 : 1 }; let busy = false, stop = false;
    const field = (t, ...k) => h("div", { class: "field" }, h("span", {}, t), h("div", { class: "fbody" }, k)), num = h("input", { class: "in n", inputmode: "numeric", value: o.no, "aria-label": "ページ" }), nth = h("label", { class: "inl" }, num, `ページ目の後ろ（全 ${doc?.n} ページ）`), bar = h("i", { style: "width:0" }), prog = h("div", { class: "exbar sc-prog", hidden: true }, bar), hint = h("p", { class: "hint", role: "status" });
    const paper = chips({ opts: [["a4", "A4"], ["b5", "B5"], ["fit", "画像に合わせる"]], get: () => S.paper, set: v => { ls.set("scandia", { ...ls.get("scandia", {}), paper: v }); commit({ ...S, paper: v }, "paper"); } });
    const sync = () => { pos.hidden = o.to !== "add"; nth.hidden = o.pos !== "nth"; }, to = chips({ opts: [["add", "開いている PDF に足す"], ["new", "新しい PDF にする"]], get: () => o.to, set: v => { o.to = v; sync(); } }), where = chips({ opts: [["top", "先頭"], ["after", "今のページの後ろ"], ["end", "最後"], ["nth", "ページを指定"]], get: () => o.pos, set: v => { o.pos = v; sync(); } }), pos = field("入れる場所", where.el, nth); sync();
    const box = h("div", {}, field("紙の大きさ", paper.el, h("p", { class: "hint" }, "紙の向きは、書類の形に合わせます。")), doc && !embed && !fixed && field("仕上げ", to.el), doc && !embed && !fixed && pos);
    const r = await dialog({
      title: fixed ? "スキャンを直す" : "PDF にする", small: `${n} ページ`, body: [box, prog, hint], locked: () => busy,
      acts: [{ label: "キャンセル", run: (ctl, b) => { if (busy) { stop = true; b.disabled = true; return false; } return null; } }, { label: fixed ? "反映する" : embed || !doc ? "PDF を作る" : "作る", cls: "pri", run: async (ctl, b) => {
        let where = 0; if (doc) { where = { top: 0, after: doc.cur + 1, end: doc.n, nth: parseInt(num.value) }[o.pos]; if (o.to === "add" && !(where >= 0 && where <= doc.n)) { hint.textContent = `0 から ${doc.n} までの数を入れてください（0 は先頭）。`; hint.classList.add("bad"); num.focus(); return false; } }
        busy = true; stop = false; b.disabled = true; box.inert = true; prog.hidden = false; hint.classList.remove("bad"); ctl.acts.firstChild.textContent = "止める"; const from = new Map(first.pages.map(p => [p.id, keyOf({ ...p }).replace(/\|[^|]*$/, "|" + first.paper)]));
        const back = t => { busy = false; b.disabled = box.inert = ctl.acts.firstChild.disabled = false; prog.hidden = true; ctl.acts.firstChild.textContent = "キャンセル"; hint.textContent = t; return false; };
        try {
          const pdf = await L.PDFDocument.create({ updateMetadata: false }), pages = []; let made = 0;
          for (const [i, p] of S.pages.entries()) {
            if (stop) return back("止めました。"); hint.textContent = `${i + 1} / ${n} ページを仕上げています…`; bar.style.width = i / n * 100 + "%"; if (fixed && from.get(p.id) === keyOf(p)) { pages.push(null); continue; }
            const f = photos.get(p.photo); await addPage(pdf, await W.call("render", { blob: f.blob, page: { ...p, paper: S.paper } }), S.paper); made++; pages.push({ ...f, same: edit?.[i]?.blob === f.blob, quad: p.quad, mode: p.mode, rot: p.rot, paper: S.paper });
          }
          if (stop) return back("止めました。"); bar.style.width = "100%"; return { bytes: made ? await pdf.save({ addDefaultPage: false }) : null, pages, to: o.to, at: where };
        } catch (e) { console.warn(e); return back(W.dead ? "画像の処理が止まりました。やめて開き直すと、続きから始められます。" : "PDF を作れませんでした。空き容量やメモリーを確かめて、もう一度試してください。"); }
      } }],
    });
    if (r) { out = { ...r, done: () => sess?.clear() }; d.close(); } else show();
  }
  async function quit() { const dirty = fixed ? hi > 0 : S.pages.length || adding; if (dirty && !await confirmDel(fixed ? "直したことを捨てる" : "Scandia をやめる", fixed ? "直したことを反映せずに閉じます。" : `取り込んだ ${S.pages.length} 枚を消して閉じます。元の画像ファイルは消えません。`, fixed ? "捨てる" : "消して閉じる")) return; await sess?.clear(); d.close(); }

  /* ---------- キー・貼り付け・ドロップ ---------- */
  const top = () => $$("dialog[open]").at(-1) === d, images = L => [...(L || [])].filter(f => f.type.startsWith("image/") || /\.(png|jpe?g|webp|heic|heif|avif|tiff?|bmp|gif)$/i.test(f.name));
  d.addEventListener("cancel", e => { if (e.target !== d) return; e.preventDefault(); quit(); });
  d.addEventListener("keydown", e => {
    if (e.isComposing || !top()) return; const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), eat = f => { e.preventDefault(); f(); }; if (e.key === "Escape") return eat(quit); if (!page()) return;
    if (mod && k === "z") return eat(() => travel(e.shiftKey ? 1 : -1)); if (mod && k === "y") return eat(() => travel(1)); if (mod && k === "]") return eat(() => turn(90)); if (mod && k === "[") return eat(() => turn(-90)); if (mod) return;
    if (e.altKey && /^Arrow(Left|Right)$/.test(e.key) && !fixed) return eat(() => move(e.key === "ArrowLeft" ? -1 : 1)); if (e.key === "PageDown") return eat(() => { const p = S.pages[at(cur) + 1]; if (p) go(p.id); }); if (e.key === "PageUp") return eat(() => { const p = S.pages[at(cur) - 1]; if (p) go(p.id); }); if (e.key === "Delete" && !fixed) return eat(drop);
  });
  const paste = e => { if (!top() || fixed) return; const f = images(e.clipboardData?.files); if (f.length) { e.preventDefault(); add(f); } else if (e.clipboardData?.files.length) say(`画像ではないので、取り込めませんでした。${USABLE}。`, true); }; document.addEventListener("paste", paste);
  d.addEventListener("dragover", () => { if (!fixed) $(".drop", empty).classList.add("over"); }); d.addEventListener("dragleave", e => { if (!d.contains(e.relatedTarget)) $(".drop", empty).classList.remove("over"); });
  d.addEventListener("drop", e => { $(".drop", empty).classList.remove("over"); if (fixed || !top()) return; const all = [...(e.dataTransfer?.files || [])], f = images(all).sort((a, b) => a.name.localeCompare(b.name, "ja", { numeric: true })); if (f.length) { e.preventDefault(); add(f); } else if (all.length) say(`画像ではないので、取り込めませんでした。${USABLE}。`, true); });
  const ro = new ResizeObserver(() => { if (!live) layout(); }); ro.observe(crop);

  document.body.append(d); d.showModal(); setView("crop"); show(); if (sess?.back) sess.state(S); if (files.length) add([...files]);
  await new Promise(r => d.addEventListener("close", e => { if (e.target === d) r(); }));
  closed = true; ro.disconnect(); document.removeEventListener("paste", paste); W.end(); d.remove(); sess?.close(); return out;
}
