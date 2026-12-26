// 譜面の画面：表示、譜めくり、拡大、移動の印、本番モード。書き込みの操作は edit.js
import { $, h, icon, ib, chip, toast, ask, holdButton, why } from "./ui.js";
import { idb, inkOf, patch, ls, listen } from "./store.js";
import { cropOf, clamp, JUMPS } from "./model.js";
import { buildSteps, findStep, anchor, place, autoMode, isPhone, fullW, toPage, cutOf } from "./layout.js";
import { Turner, PenGuard, keyDir, zoneOf, swipeOf } from "./turn.js";
import { PageCache } from "./pages.js";
import { drawItems, visible } from "./ink.js";
import { Wake } from "./wake.js";
import { prefs, setPref } from "./prefs.js";
import { Editor } from "./edit.js";

export const S = { open: false, live: false, edit: false, chrome: false, songs: [], ink: new Map(), flat: [], steps: [], at: 0, slots: [], z: 1, tx: 0, ty: 0, W: 0, H: 0, cache: null, panel: null, late: 0, turns: 0 };
const stage = $("#stage"), sheet = $("#sheet"), score = $("#score"), dpr = () => Math.min(devicePixelRatio || 1, 3), guard = new PenGuard();
export const refOf = i => { const f = S.flat[i], s = S.songs[f.s], p = s.pages[f.p], file = s.files[p.f]; return { hash: file.hash, type: file.type, pw: file.pw, n: p.n }; };
export const songAt = i => S.songs[S.flat[i].s], itemsAt = i => S.ink.get(songAt(i).id)?.get(S.flat[i].p) || [];
export const here = () => anchor(S.steps[S.at]);
const wake = new Wake(s => { $("#wake").hidden = !(S.open && /none|fail/.test(s)); });

/* ---------- 開く・閉じる ---------- */
/** what は { kind: "song" | "set", id }。live は本番モードで開き直すとき */
export async function openScore(what, { live = false, first = false } = {}) {
  let set = null, ids = [what.id]; if (what.kind === "set") { set = await idb.get("sets", what.id); if (!set) return false; ids = set.songs; }
  const by = new Map(); for (const id of new Set(ids)) { const s = await idb.get("songs", id); if (s) by.set(id, s); } const songs = ids.map(id => by.get(id)).filter(Boolean); if (!songs.length) { toast(set ? "曲順に曲がありません。先に曲を足してください" : "曲が見つかりません", true); return false; }
  const ink = new Map(); for (const id of by.keys()) ink.set(id, await inkOf(id));
  S.cache?.close(); S.cache = new PageCache({ onReady: arrived, onError: (e, ref) => { console.warn(e); toast("ページを表示できません：" + why(e), true); } });
  Object.assign(S, { open: true, what, set, songs, ink, z: 1, tx: 0, ty: 0, edit: false, live: false, chrome: false, at: 0, late: 0, turns: 0 }); $("#home").hidden = true; score.hidden = false; document.documentElement.classList.add("playing"); closePanel(); setChrome(!live);
  const last = first ? { i: 0, p: 0, b: 0 } : set ? set.last : { i: 0, ...songs[0].last }; flatten(); const k = Math.max(0, S.flat.findIndex(f => f.s === Math.min(last.i || 0, songs.length - 1) && f.p === last.p)); reflow({ i: k, b: last.b || 0 }); wake.set(true);
  try { sessionStorage.setItem("standia.open", JSON.stringify(what)); } catch { } stage.focus({ preventScroll: true });
  const need = [...by.values()].flatMap(s => s.pages.map(p => ({ hash: s.files[p.f].hash, type: s.files[p.f].type, pw: s.files[p.f].pw, n: p.n }))); S.cache.fill(need); if (live) startLive(true); return true;
}
export function closeScore() {
  if (!S.open) return; if (S.edit) editor.stop(); flushLast(); S.open = false; S.live = false; score.hidden = true; score.classList.remove("live"); $("#home").hidden = false; document.documentElement.classList.remove("playing"); S.cache?.close(); S.cache = null; sheet.replaceChildren(); closePanel(); wake.set(false); $("#wake").hidden = true; try { sessionStorage.removeItem("standia.open"); sessionStorage.removeItem("standia.live"); } catch { }
}
/** 通して見るページの一覧を作る。書いている間は、余白にも書けるようにページ全体を見せる */
function flatten() {
  S.flat = S.songs.flatMap((s, si) => { const ink = S.ink.get(s.id), marks = new Map(); for (const j of s.jumps) for (const q of [j.from, j.to]) marks.set(q.p, [...marks.get(q.p) || [], q]); return s.pages.map((p, k) => ({ s: si, p: k, w: p.w, h: p.h, cut: p.cut, crop: prefs.trim && !S.edit ? cropOf(p, visible(ink.get(k) || [], s.layers), marks.get(k)) : [0, 0, 1, 1] })); });
}
export const modeNow = () => { const m = S.W > S.H ? prefs.landscape : prefs.portrait; return m === "auto" ? autoMode(S.W, S.H, isPhone(innerWidth, innerHeight)) : m; };
/** 並べ直す。今見ているページは変えない */
export function reflow(to = S.steps.length ? here() : { i: 0, b: 0 }) {
  if (!S.open) return; const r = stage.getBoundingClientRect(); S.W = r.width; S.H = r.height; if (!S.W || !S.H) return; flatten(); S.steps = buildSteps(S.flat, { mode: modeNow(), W: S.W, H: S.H, half: prefs.half && !S.edit }); S.at = findStep(S.steps, to.i, to.b); stage.dataset.paper = prefs.paper; show();
}
new ResizeObserver(() => { if (S.open && !score.hidden) { const r = stage.getBoundingClientRect(); if (Math.abs(r.width - S.W) > .5 || Math.abs(r.height - S.H) > .5) { editor.abort(); if (S.z !== 1) Object.assign(S, { z: 1, tx: 0, ty: 0 }); reflow(); } } }).observe(stage);

/* ---------- 描く ---------- */
const snap = v => Math.round(v * dpr()) / dpr();
function show() { S.slots = place(S.steps[S.at], S.flat, { W: S.W, H: S.H }); S.els = S.slots.map(pageEl); if (S.steps[S.at].k === "split") S.els.at(-1).el.classList.add("cutline"); sheet.replaceChildren(...S.els.map(e => e.el)); move(); want(); info(); saveLast(); }
function pageEl(s) {
  const f = S.flat[s.i], full = fullW(s), fh = full * f.h / f.w, x = snap(s.x), y = snap(s.y), el = h("div.pg", { style: { left: x + "px", top: y + "px", width: snap(s.w) + "px", height: snap(s.h) + "px" } }), pp = h("div.pp", { style: { left: snap(s.x - s.src[0] * full) - x + "px", top: snap(s.y - s.src[1] * fh) - y + "px", width: full + "px", height: fh + "px" } }), ink = h("canvas.ink"), o = { el, pp, ink, s, full, fh, ref: refOf(s.i) };
  el.append(pp, ink); picture(o); paintInk(o); jumpMarks(o); return o;
}
/** 用意できている絵を入れる。まだなら、小さな絵を先に見せる */
function picture(o) {
  const e = S.cache.get(o.ref); if (e) { o.pp.replaceChildren(e.canvas); o.el.classList.remove("wait"); return; }
  const put = im => { if (im && S.cache && !S.cache.get(o.ref)) o.pp.replaceChildren(im); }, im = S.cache.small.get(PageCache.key(o.ref)); o.el.classList.add("wait"); if (im) put(im); else S.cache.preview(o.ref).then(put);
}
function arrived(ref) { const k = PageCache.key(ref); for (const o of S.els || []) if (PageCache.key(o.ref) === k) picture(o); }
export function paintInk(o) {
  const { s, full, fh, ink } = o, items = visible(itemsAt(s.i), songAt(s.i).layers); ink.hidden = !items.length && !S.edit; if (ink.hidden) { ink.width = ink.height = 1; return; } let k = dpr() * S.z; if (s.w * s.h * k * k > 8e6) k = Math.sqrt(8e6 / s.w / s.h); const w = Math.max(1, Math.round(s.w * k)), hh = Math.max(1, Math.round(s.h * k)); if (ink.width !== w || ink.height !== hh) { ink.width = w; ink.height = hh; }
  const x = ink.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, hh); x.setTransform(k, 0, 0, k, -s.src[0] * full * k, -s.src[1] * fh * k); drawItems(x, items, full, fh, prefs.paper === "dark"); o.k = k;
}
export const repaint = (song, page) => { for (const o of S.els || []) if (song == null || songAt(o.s.i).id === song && (page == null || S.flat[o.s.i].p === page)) paintInk(o); };
/** 今の段と、その前後のページを、要る順に描いておく */
function want() {
  const L = [], seen = new Set(), add = (k, z) => { if (!S.steps[k]) return; for (const s of k === S.at ? S.slots : place(S.steps[k], S.flat, { W: S.W, H: S.H })) { const ref = refOf(s.i), q = PageCache.key(ref); if (!seen.has(q)) { seen.add(q); L.push({ ref, w: Math.round(fullW(s) * dpr() * z) }); } } };
  const near = prefs.half ? [1, -1, 2, -2, 3, -3] : [1, -1, 2, -2]; add(S.at, S.z); for (const d of near) add(S.at + d, 1); S.cache.want(L); for (const l of L) S.cache.preview(l.ref); // 小さな絵も先に読んでおく
}
let sharp = 0;
function move() { sheet.style.transform = S.z === 1 ? "" : `translate(${S.tx}px,${S.ty}px) scale(${S.z})`; }
function refine() { clearTimeout(sharp); sharp = setTimeout(() => { if (S.open) { want(); repaint(); } }, 160); }
export function zoomTo(z, cx = S.W / 2, cy = S.H / 2) { const z1 = clamp(z, 1, 6), px = (cx - S.tx) / S.z, py = (cy - S.ty) / S.z; S.z = z1 < 1.02 ? 1 : z1; S.tx = cx - px * S.z; S.ty = cy - py * S.z; bound(); move(); refine(); info(); }
function bound() { S.tx = clamp(S.tx, S.W * (1 - S.z), 0); S.ty = clamp(S.ty, S.H * (1 - S.z), 0); }
export function panBy(dx, dy) { S.tx += dx; S.ty += dy; bound(); move(); }

/* ---------- 譜めくり。すべて turner を通す ---------- */
export const turner = new Turner({
  gap: () => prefs.gap, go(dir) {
    if (typeof dir === "object") return jump(dir.jump); const k = S.at + (dir === "next" ? 1 : -1);
    if (k < 0 || k >= S.steps.length) { toast(k < 0 ? "最初のページです" : "最後のページです", false, 1400); return; }
    S.at = k; if (S.z !== 1) { S.ty = 0; bound(); } S.turns++; show(); if (S.els.some(o => o.el.classList.contains("wait"))) S.late++; wake.check();
  },
});
export function goto(i, b = 0) { editor.abort(); S.at = findStep(S.steps, clamp(i, 0, S.flat.length - 1), b); if (S.z !== 1) { S.ty = 0; bound(); } show(); turner.touch(); }

/* ---------- 移動の印 ---------- */
const flatOf = (song, p) => { const now = S.flat[here().i].s, k = S.flat.findIndex(f => f.s === now && S.songs[f.s].id === song && f.p === p); return k >= 0 ? k : S.flat.findIndex(f => S.songs[f.s].id === song && f.p === p); };
function jumpMarks(o) {
  const song = songAt(o.s.i), p = S.flat[o.s.i].p, at = q => { const u = (q.x - o.s.src[0]) / (o.s.src[2] - o.s.src[0]), v = (q.y - o.s.src[1]) / (o.s.src[3] - o.s.src[1]); return u >= -.01 && u <= 1.01 && v >= 0 && v < 1.0001 ? { left: u * 100 + "%", top: v * 100 + "%" } : null; };
  for (const j of song.jumps) {
    let st = j.to.p === p && at(j.to); if (st) o.el.append(h("span.jt", { style: st, dataset: { jump: j.id } }, JUMPS[j.kind].to));
    st = j.from.p === p && at(j.from); if (st) o.el.append(h("button.jb", { style: st, dataset: { jump: j.id }, "aria-label": `${JUMPS[j.kind].name}：${JUMPS[j.kind].hint}移動`, onclick: () => S.edit ? editor.jumpMenu(song, j) : turner.request({ jump: { song: song.id, ...j } }, "mark") }, JUMPS[j.kind].name, icon("go")));
  }
}
function jump(j) {
  const i = flatOf(j.song, j.to.p); if (i < 0) return; const b = j.to.y >= cutOf(S.flat[i]) ? 1 : 0; S.at = findStep(S.steps, i, b); if (S.z !== 1) { S.ty = -j.to.y * S.H * S.z + S.H / 3; bound(); } show(); S.turns++; if (S.els.some(o => o.el.classList.contains("wait"))) S.late++;
  sheet.querySelectorAll(`.jt[data-jump="${j.id}"]`).forEach(e => e.classList.add("hit"));
}
/** 今見えている印のうち、いちばん下のもので飛ぶ（J キー） */
function jumpKey() { const b = [...sheet.querySelectorAll(".jb")].sort((a, c) => c.getBoundingClientRect().top - a.getBoundingClientRect().top)[0]; if (b) b.click(); else toast("このページに移動の印はありません"); }

/* ---------- 操作の欄 ---------- */
export function setChrome(on) { S.chrome = on && !S.live && !S.edit; score.classList.toggle("chrome", S.chrome); $("#top").inert = $("#foot").inert = !S.chrome; if (!on) closePanel(); if (!S.chrome && score.contains(document.activeElement)) document.activeElement.blur(); }
function info() {
  const { i, b } = here(), f = S.flat[i], s = S.songs[f.s], st = S.steps[S.at], total = s.pages.length, pg = st.k === "two" && !st.mid && st.a[1] != null ? `${f.p + 1}–${f.p + 2}` : `${f.p + 1}${st.k === "part" ? b ? " 下" : " 上" : ""}`;
  $("#sTitle").textContent = s.title; $("#sSub").textContent = [S.set && `${S.set.name} ${f.s + 1}/${S.songs.length}`, s.part, s.composer].filter(Boolean).join("・"); for (const e of document.querySelectorAll("[data-pageno]")) e.textContent = `${pg} / ${total}`;
  const r = $("#seek"); r.max = S.flat.length; r.value = i + 1; r.style.setProperty("--b", (S.flat.length < 2 ? 0 : i / (S.flat.length - 1) * 100) + "%"); r.setAttribute("aria-valuetext", `${s.title} ${pg} ページ`); $("#zoomOff").hidden = S.z === 1; $("#zoomOff").textContent = `拡大 ${S.z.toFixed(1)} 倍を戻す`; for (const k of ["#sPrev", "#sNext"]) $(k).hidden = !S.set; $("#sList").hidden = !S.set;
}
let lastT = 0; const lastOf = () => { const { i, b } = here(), f = S.flat[i]; return S.set ? { i: f.s, p: f.p, b } : { p: f.p, b }; };
function saveLast() { clearTimeout(lastT); lastT = setTimeout(flushLast, 500); }
function flushLast() { clearTimeout(lastT); if (!S.open || !lastT || !S.steps.length) return; lastT = 0; const v = lastOf(); (S.set ? patch("sets", S.set.id, { last: v }, false) : patch("songs", S.songs[0].id, { last: v }, false)).catch(() => { }); }
addEventListener("pagehide", flushLast); document.addEventListener("visibilitychange", () => { if (document.hidden) flushLast(); });

export function closePanel() { S.panel = null; $("#panel").hidden = true; for (const b of document.querySelectorAll("[data-panel]")) b.setAttribute("aria-pressed", "false"); }
export function openPanel(k) { if (S.panel === k) return closePanel(); closePanel(); S.panel = k; $(`[data-panel=${k}]`)?.setAttribute("aria-pressed", "true"); fillPanel(); $("#panel").hidden = false; }
const row = (name, ...x) => h("div.prow", null, h("span.plab", null, name), h("div.chips", null, x));
export function fillPanel() {
  const p = $("#panel"), k = S.panel, set = o => () => { setPref(o); reflow(); fillPanel(); };
  if (k === "view") {
    const wide = S.W > S.H, key = wide ? "landscape" : "portrait", m = modeNow();
    p.replaceChildren(row(wide ? "横向きの表示" : "縦向きの表示", [["auto", "自動"], ["one", "1ページ"], ["two", "見開き"], ["half", "上下に分ける"]].map(([v, n]) => chip(n, prefs[key] === v, set({ [key]: v })))),
      row("めくり方", chip("半分だけ先にめくる", prefs.half && m !== "half", set({ half: !prefs.half }), { disabled: m === "half" })), row("余白", chip("自動で切り取る", prefs.trim, set({ trim: !prefs.trim }))),
      row("明るさ", [["white", "白"], ["cream", "生成り"], ["dark", "白黒反転"]].map(([v, n]) => chip(n, prefs.paper === v, set({ paper: v })))), row("続けて触れたとき", [[300, "0.3 秒"], [400, "0.4 秒"], [600, "0.6 秒"], [800, "0.8 秒"]].map(([v, n]) => chip(n, prefs.gap === v, set({ gap: v }))), h("span.hint", null, "の間は、めくらない")), row("拡大", ib("minus", "縮小", () => zoomTo(S.z / 1.25)), ib("plus", "拡大", () => zoomTo(S.z * 1.25)), chip("元に戻す", false, () => zoomTo(1))),
      h("p.hint", null, m === "half" ? "上下に分けても大きくならない向きでは、1ページのまま見せます。" : "拡大は、2 本の指で広げてもできます。"));
  } else if (k === "layers") p.replaceChildren(...editor.layerRows());
  else if (k === "list") p.replaceChildren(h("div.plist", null, S.songs.map((s, i) => h("button.mi", { "aria-checked": String(S.flat[here().i].s === i), onclick: () => { goto(S.flat.findIndex(f => f.s === i)); closePanel(); } }, `${i + 1}. ${s.title}`))));
}
function songStep(d) { const n = S.flat[here().i].s + d; if (n >= 0 && n < S.songs.length) goto(S.flat.findIndex(f => f.s === n)); else toast(d < 0 ? "最初の曲です" : "最後の曲です"); }

/* ---------- 本番モード ---------- */
export const hooks = { enterLive() { }, leaveLive() { } };
const full = async () => { if (document.fullscreenElement || !document.documentElement.requestFullscreen) return; try { await document.documentElement.requestFullscreen({ navigationUI: "hide" }); navigator.keyboard?.lock?.(["Escape"]).catch(() => { }); } catch { /* 操作の直後でないと全画面にできない。次に押したときに試す */ } };
export function startLive(again = false) {
  if (S.edit) editor.stop(); closePanel(); S.live = true; setChrome(false); score.classList.add("live"); if (S.z !== 1) zoomTo(1); try { sessionStorage.setItem("standia.live", "1"); } catch { } if (!again) hooks.enterLive(); full(); wake.set(true); showExit(false);
  toast("本番モード。終わるときは、中央を押して「長押しで終わる」", false, 4200); if (/none|fail/.test(wake.state)) toast("画面が消えるのを止められません。端末の設定で、画面が消えるまでの時間を長くしてください", true);
}
export function endLive() { if (!S.live) return; S.live = false; score.classList.remove("live"); showExit(false); $("dialog.leave")?.close(); try { sessionStorage.removeItem("standia.live"); } catch { } navigator.keyboard?.unlock?.(); if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); hooks.leaveLive(); setChrome(true); }
let exitT = 0; function showExit(on) { clearTimeout(exitT); $("#exit").hidden = !on; if (on) exitT = setTimeout(() => showExit(false), 4000); }
/** 戻る操作などで終わりそうになったときの確認 */
export function askLeave() { if ($("dialog.leave")) return; let d; ask({ title: "本番モード", cls: "confirm.leave", body: h("p", null, "本番モードの途中です。続けるか、長押しで終わるかを選んでください。"), actions: [{ el: holdButton("長押しで終わる", () => { d.close(); endLive(); }) }, { label: "続ける", value: null, kind: "pri" }], open: x => { d = x; $(".btn.pri", x).focus(); } }).then(() => { if (S.live) full(); }); }
$("#exit").append(holdButton("長押しで終わる", endLive));
addEventListener("beforeunload", e => { if (S.open && S.live) { e.preventDefault(); e.returnValue = ""; } });
document.addEventListener("fullscreenchange", () => { if (S.live && !document.fullscreenElement && !matchMedia("(display-mode:fullscreen)").matches) toast("全画面が外れました。譜面を押すと戻ります", false, 5000); });

/* ---------- 指・ペン・マウス ---------- */
const P = new Map(); let G = null;
const xy = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
/** 画面の点がどのページの上か。{ o, u, v } */
export function at(x, y, only) { const X = (x - S.tx) / S.z, Y = (y - S.ty) / S.z, o = only || S.els.find(({ s }) => X >= s.x && X <= s.x + s.w && Y >= s.y && Y <= s.y + s.h); if (!o) return null; const [u, v] = toPage(o.s, X, Y); return { o, u, v }; }
stage.addEventListener("pointerdown", e => {
  if (!S.open || e.target.closest(".jb")) return; if (e.pointerType === "mouse" && e.button !== 0) return; const [x, y] = xy(e), pen = e.pointerType === "pen", touch = e.pointerType === "touch";
  if (pen) { guard.penDown(); if (!prefs.penSeen) { setPref({ penSeen: true, finger: false }); if (S.edit) { editor.bar(); toast("ペンを使うので、指では書かないようにしました"); } } for (const q of P.values()) q.dead = true; if (G && G.type !== "pen") { editor.abort(); G = null; } }
  const p = { id: e.pointerId, x, y, sx: x, sy: y, type: e.pointerType, dead: touch && !guard.allow(S.edit ? Math.max(e.width, e.height) : 0) }; P.set(e.pointerId, p); try { stage.setPointerCapture(e.pointerId); } catch { } if (p.dead) return;
  const fingers = [...P.values()].filter(q => !q.dead && q.type === "touch");
  if (touch && fingers.length > 1) { if (S.live) { p.dead = true; return; } if (fingers.length > 2) return; editor.abort(); const [a, b] = fingers; G = { k: "pinch", a, b, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, z: S.z, tx: S.tx, ty: S.ty }; return; }
  if (G) return; if (S.edit && (pen || !touch || prefs.finger)) { closePanel(); G = { k: "tool", id: e.pointerId, type: e.pointerType }; editor.down(x, y, e); return; }
  G = { k: "tap", id: e.pointerId, type: e.pointerType };
});
stage.addEventListener("pointermove", e => {
  if (e.pointerType === "pen" && (e.buttons || S.edit)) guard.penMove(); const p = P.get(e.pointerId); if (!p || p.dead || !G) return; const [x, y] = xy(e), dx = x - p.x, dy = y - p.y; p.x = x; p.y = y;
  if (G.k === "pinch") { if (p !== G.a && p !== G.b) return; const d = Math.hypot(G.a.x - G.b.x, G.a.y - G.b.y), cx = (G.a.x + G.b.x) / 2, cy = (G.a.y + G.b.y) / 2, z = clamp(G.z * d / G.d, 1, 6); S.z = z; S.tx = cx - (G.cx - G.tx) / G.z * z; S.ty = cy - (G.cy - G.ty) / G.z * z; bound(); move(); return; }
  if (e.pointerId !== G.id) return; if (G.k === "tool") { const L = e.getCoalescedEvents?.() || []; editor.move((L.length ? L : [e]).map(xy), e); return; }
  if (G.k === "tap" && Math.hypot(x - p.sx, y - p.sy) > 12) G.k = S.z > 1 ? "pan" : "swipe"; if (G.k === "pan") panBy(dx, dy);
});
function finish(e, ok) {
  const p = P.get(e.pointerId); P.delete(e.pointerId); if (e.pointerType === "pen") guard.penUp(); if (!p || p.dead || !G) return;
  if (G.k === "pinch") { if (p === G.a || p === G.b) { G = null; for (const q of P.values()) q.dead = true; if (S.z < 1.04) zoomTo(1); else { refine(); info(); } } return; }
  if (e.pointerId !== G.id) return; const g = G; G = null; if (!ok) { if (g.k === "tool") editor.abort(); return; } const [x, y] = xy(e);
  if (g.k === "tool") return editor.up(x, y, e); if (g.k === "swipe") { const d = !S.edit && swipeOf(x - p.sx, y - p.sy, S.W); if (d) turned(d, "swipe"); return; } if (g.k !== "tap" || S.edit) return;
  if (S.live) full(); if (S.panel) return closePanel(); const z = zoneOf(x, S.W); if (z !== "mid") return turned(z, "tap"); if (S.live) showExit($("#exit").hidden); else setChrome(!S.chrome);
}
function turned(d, from) { if (turner.request(d, from) && S.chrome) setChrome(false); }
stage.addEventListener("pointerup", e => finish(e, true)); stage.addEventListener("pointercancel", e => finish(e, false)); stage.addEventListener("contextmenu", e => e.preventDefault());
/* 指を離したあとの click を出さない。開いたばかりの窓や操作の欄が、同じ指で押されてしまうため */
stage.addEventListener("touchend", e => { if (e.cancelable && !e.target.closest(".jb")) e.preventDefault(); }, { passive: false });
stage.addEventListener("wheel", e => { if (!S.open) return; e.preventDefault(); const u = e.deltaMode ? 20 : 1, [x, y] = xy(e); if (e.ctrlKey) { if (!S.live) zoomTo(S.z * Math.exp(-e.deltaY * u * .004), x, y); } else if (S.z > 1) panBy(-e.deltaX * u, -e.deltaY * u); else { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(d) * u >= 4 && !editor.busy()) turned(d > 0 ? "next" : "prev", "wheel"); } }, { passive: false });

/* ---------- キーボード ---------- */
document.addEventListener("keydown", e => {
  if (!S.open || $("dialog[open]") || $(".menu") || e.isComposing || e.target.matches?.("input,textarea,select")) return; const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), stop = () => { e.preventDefault(); e.stopPropagation(); };
  if (S.live && (k === "f5" || ctrl && /^[rwpsfon]$/.test(k))) return stop(); if (S.edit && ctrl && (k === "z" || k === "y")) { stop(); return k === "y" || e.shiftKey ? editor.redo() : editor.undo(); } if (ctrl || e.altKey) return;
  const d = keyDir(e); if (d) { if (e.key === " " && e.target.closest?.("button")) return; stop(); if (!e.repeat && !editor.busy()) turned(d, "key"); return; }
  if (k === "escape") { stop(); if (S.live) showExit(true); else if (S.panel) closePanel(); else if (S.edit) editor.stop(); else setChrome(!S.chrome); } else if (k === "j") { stop(); if (!e.repeat && !S.edit) jumpKey(); }
  else if (S.live) return; else if (k === "home") { stop(); goto(0); } else if (k === "end") { stop(); goto(S.flat.length - 1); } else if (k === "e") { stop(); S.edit ? editor.stop() : editor.start(); } else if (k === "+" || k === ";") zoomTo(S.z * 1.25); else if (k === "-") zoomTo(S.z / 1.25); else if (k === "0") zoomTo(1);
});

/* ---------- 部品をつなぐ ---------- */
export const editor = new Editor();
$("#sBack").onclick = () => hooks.back(); $("#sEdit").onclick = () => editor.start(); $("#sLive").onclick = () => startLive(); $("#sPrev").onclick = () => songStep(-1); $("#sNext").onclick = () => songStep(1); $("#zoomOff").onclick = () => zoomTo(1);
for (const b of document.querySelectorAll("[data-panel]")) b.addEventListener("click", () => openPanel(b.dataset.panel)); $("#seek").addEventListener("input", e => goto(+e.target.value - 1)); $("#seek").addEventListener("keydown", e => e.stopPropagation());
/* ほかのタブで変わったら、読み直す */
listen(async m => { if (!S.open) return; if (m.t === "ink" && S.ink.has(m.song)) { const r = await idb.get("ink", [m.song, m.page]); if (editor.dirty.has(m.song + ":" + m.page)) return; S.ink.get(m.song)?.set(m.page, r?.items || []); repaint(m.song, m.page); } else if (m.t === "songs" && m.id) { const s = await idb.get("songs", m.id), mine = S.songs.find(x => x.id === m.id); if (s && mine && !editor.busy()) { Object.assign(mine, s); reflow(); } } });
export const songsChanged = () => { if (S.panel) fillPanel(); };
