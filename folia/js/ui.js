// 部品：お知らせ・メニュー・ダイアログ・開閉・入力欄・色
import { $, $$, h, icon, clamp, calc, r2, keyLabel } from "./util.js";
import { ls } from "./store.js";

/* ---------- お知らせ：ふつう 2.6 秒、失敗 6 秒 ---------- */
export function toast(msg, err) {
  const t = h("div", { class: "toast" + (err ? " err" : "") }, msg);
  $("#toasts").append(t); setTimeout(() => t.remove(), err ? 6000 : 2600);
}

/* ---------- テーマ ---------- */
const THEMES = ["auto", "light", "dark"], TNAME = { auto: "自動", light: "ライト", dark: "ダーク" };
let theme = ls.get("theme", "auto");
export function applyTheme() {
  const r = document.documentElement;
  if (theme === "auto") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", theme);
  $$("[data-theme-toggle]").forEach(b => b.textContent = "テーマ：" + TNAME[theme]);
  $("meta[name=theme-color]").content = getComputedStyle(r).getPropertyValue("--bg").trim();
}
export function initTheme() {
  $$("[data-theme-toggle]").forEach(b => b.addEventListener("click", () => {
    theme = THEMES[(THEMES.indexOf(theme) + 1) % 3]; ls.set("theme", theme); applyTheme();
  }));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme); applyTheme();
}

/* ---------- メニュー ----------
   項目は "-" か { label, key, run, off, on, sub } */
let OPEN = null, subT = 0;
export const menuOpen = () => !!OPEN;
function fadeOut(m) { m.classList.add("out"); m.inert = true; setTimeout(() => m.remove(), 180); }
function closeSub() { if (!OPEN?.sub) return; fadeOut(OPEN.sub); OPEN.parent.setAttribute("aria-expanded", "false"); OPEN.sub = OPEN.parent = null; }
export function closeMenu() { if (!OPEN) return; clearTimeout(subT); closeSub(); const { m, btn } = OPEN; OPEN = null; btn?.setAttribute("aria-expanded", "false"); fadeOut(m); }
function buildMenu(items) {
  const m = h("div", { class: "menu", role: "menu" });
  for (const it of items) {
    if (it === "-") { m.append(h("div", { class: "msep" })); continue; }
    const b = h("button", { type: "button", class: "mi", role: "on" in it ? "menuitemcheckbox" : "menuitem", "aria-checked": "on" in it ? String(!!it.on) : null }, h("span", {}, it.label));
    b.disabled = !!it.off;
    if (it.sub) {
      b.subItems = it.sub; b.setAttribute("aria-haspopup", "true"); b.setAttribute("aria-expanded", "false"); b.append(h("i", { class: "ar", "aria-hidden": "true" }));
      b.addEventListener("pointerenter", () => { clearTimeout(subT); subT = setTimeout(() => openSub(b), 80); });
      b.addEventListener("click", () => { clearTimeout(subT); openSub(b); });
    } else {
      if (it.key) b.append(h("kbd", {}, keyLabel(it.key)));
      b.addEventListener("click", () => { closeMenu(); it.run(); });
    }
    m.append(b);
  }
  return m;
}
export function openMenu(items, x, y, btn) {
  closeMenu(); const m = buildMenu(items); document.body.append(m); m.classList.add("ed-menu");
  m.style.left = clamp(x, 4, Math.max(4, innerWidth - m.offsetWidth - 4)) + "px";
  m.style.top = clamp(y, 4, Math.max(4, innerHeight - m.offsetHeight - 4)) + "px";
  m.addEventListener("pointerover", e => { const b = e.target.closest(".mi"); if (!b || b.subItems || !OPEN?.sub) return; clearTimeout(subT); subT = setTimeout(closeSub, 200); });
  OPEN = { m, btn, sub: null, parent: null }; btn?.setAttribute("aria-expanded", "true");
}
function openSub(b) {
  if (!OPEN || !OPEN.m.contains(b) || OPEN.parent === b) return; closeSub();
  const m = buildMenu(b.subItems); m.classList.add("submenu"); m.addEventListener("pointerenter", () => clearTimeout(subT)); document.body.append(m);
  const r = b.getBoundingClientRect(), p = OPEN.m.getBoundingClientRect(), right = p.right - 1 + m.offsetWidth <= innerWidth - 4;
  m.classList.toggle("left", !right);
  m.style.left = Math.max(4, right ? p.right - 1 : p.left - m.offsetWidth + 1) + "px"; m.style.top = clamp(r.top - 7, 4, Math.max(4, innerHeight - m.offsetHeight - 4)) + "px";
  OPEN.sub = m; OPEN.parent = b; b.setAttribute("aria-expanded", "true");
}
/** 帯のメニュー。getItems は開くたびに呼ぶ */
export function menuBar(nav, defs) {
  for (const [name, getItems] of defs) {
    const b = h("button", { class: "mb", type: "button", "aria-haspopup": "true", "aria-expanded": "false" }, name);
    const op = () => { const r = b.getBoundingClientRect(); openMenu(getItems(), r.left, r.bottom + 2, b); };
    b.addEventListener("click", () => OPEN?.btn === b ? closeMenu() : op());
    b.addEventListener("pointerenter", () => { if (OPEN?.btn && OPEN.btn !== b) op(); });
    nav.append(b);
  }
}
document.addEventListener("pointerdown", e => {
  if (OPEN && !OPEN.m.contains(e.target) && !OPEN.sub?.contains(e.target) && !OPEN.btn?.contains(e.target)) closeMenu();
}, true);
addEventListener("blur", closeMenu); addEventListener("resize", closeMenu);
document.addEventListener("keydown", e => {
  if (!OPEN || e.isComposing) return;
  const A = document.activeElement, inSub = !!OPEN.sub?.contains(A), L = $$(".mi:not(:disabled)", inSub ? OPEN.sub : OPEN.m), i = L.indexOf(A);
  const eat = () => { e.preventDefault(); e.stopPropagation(); };
  if ((e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") && A?.subItems) { eat(); openSub(A); $(".mi:not(:disabled)", OPEN.sub)?.focus(); }
  else if ((e.key === "ArrowLeft" || e.key === "Escape") && inSub) { eat(); const q = OPEN.parent; closeSub(); q.focus(); }
  else if (e.key === "ArrowDown") { eat(); (L[i + 1] || L[0])?.focus(); }
  else if (e.key === "ArrowUp") { eat(); (L[i - 1] || L[L.length - 1])?.focus(); }
  else if (e.key === "Escape") { eat(); const b = OPEN.btn; closeMenu(); b?.focus(); }
}, true);

/* ---------- ダイアログ ----------
   acts: [{ label, cls, value, run }]。run が false を返すと閉じない。Esc と外側はキャンセルと同じ */
export function dialog({ title, small, body, acts = [], cls = "", locked, ready }) {
  return new Promise(res => {
    const hs = h("small", {}, small || "");
    const d = h("dialog", { class: cls, "aria-label": title }, h("h2", {}, title, hs), h("div", { class: "dbody" }, body));
    let val = null;
    const close = v => { val = v; d.close(); };
    const row = h("div", { class: "acts" });
    for (const a of acts) {
      const b = h("button", { type: "button", class: "btn " + (a.cls || "") }, a.label);
      if (a.focus) b.setAttribute("autofocus", "");
      b.addEventListener("click", async () => { if (a.run) { const r = await a.run(ctl, b); if (r === false) return; close(r === undefined ? a.value ?? true : r); } else close(a.value ?? null); });
      a.el = b; row.append(b);
    }
    d.append(row);
    const ctl = { el: d, close, small: t => hs.textContent = t, acts: row };
    d.addEventListener("cancel", e => { if (locked?.()) e.preventDefault(); });
    d.addEventListener("pointerdown", e => { d._out = e.target === d; });
    d.addEventListener("click", e => { if (e.target === d && d._out && !locked?.()) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener("close", () => { d.remove(); res(val); });
    d.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.isComposing && e.target.matches("input:not([type=checkbox])")) { const p = $(".btn.pri:not(:disabled)", row); if (p) { e.preventDefault(); e.target.blur(); p.click(); } }
    });
    document.body.append(d); d.showModal(); ready?.(ctl); ($("[autofocus]", d) || $(".btn.pri", row))?.focus();
  });
}
export const cancelAct = { label: "キャンセル", value: null };
export const confirmDel = (title, text, label = "削除する") =>
  dialog({ title, cls: "confirm", body: h("p", {}, text), acts: [{ label: "キャンセル", value: null, focus: true }, { label, cls: "warn", value: true }] });
export async function ask(title, label, value, act = "OK") {
  const i = h("input", { class: "in", value, spellcheck: "false", autofocus: true });
  const p = dialog({ title, cls: "confirm", body: h("label", { class: "field" }, h("span", {}, label), i), acts: [{ ...cancelAct }, { label: act, cls: "pri", run: () => i.value.trim() || false }] });
  i.select(); return p;
}

/* ---------- 開閉する区切り ---------- */
let accN = 0;
export function section(key, title, en, kids, open) {
  const st = ls.get("acc", {}), on = st[key] ?? open ?? false, id = "acc" + (++accN);
  const btn = h("button", { class: "grp", type: "button", "aria-expanded": String(on), "aria-controls": id }, h("span", {}, title), h("i", { class: "dot", "aria-hidden": "true" }), h("small", {}, en), h("i", { class: "ic", "aria-hidden": "true" }));
  const el = h("div", { class: "acc" + (on ? " open" : "") }, h("h3", {}, btn), h("div", { class: "pn", id }, h("div", {}, h("div", { class: "inner" }, kids))));
  btn.addEventListener("click", () => {
    const o = btn.getAttribute("aria-expanded") !== "true"; btn.setAttribute("aria-expanded", o); el.classList.toggle("open", o);
    ls.set("acc", { ...ls.get("acc", {}), [key]: o });
  });
  return el;
}

/* ---------- 入力欄 ----------
   どれも { el, refresh } を持つ。get() が今の値、set(v, done) の done は手を離したとき true */
export function slider({ label, min, max, step = 1, def, get, set, unit = "" }) {
  const dec = (String(step).split(".")[1] || "").length, signed = min < 0;
  const r = h("input", { type: "range", min, max, step, "aria-label": label }), n = h("input", { class: "num", inputmode: "decimal", "aria-label": label + "の値" }), lb = h("label", { title: "ダブルクリックで初期値に戻す" }, label);
  const el = h("div", { class: "sl" }, lb, r, n);
  const show = v => {
    const p = x => (clamp(x, min, max) - min) / (max - min) * 100, a = p(def), b = p(v);
    r.style.setProperty("--a", Math.min(a, b) + "%"); r.style.setProperty("--b", Math.max(a, b) + "%");
    if (document.activeElement !== n) n.value = (signed && v > 0 ? "+" : "") + v.toFixed(dec) + unit;
    el.classList.toggle("mod", Math.abs(v - def) > 1e-6);
  };
  const refresh = () => { const v = get(); if (v == null) { n.value = ""; n.placeholder = "混在"; return; } r.value = v; show(v); };
  const reset = () => { set(def, true); refresh(); };
  r.addEventListener("input", () => { set(+r.value, false); show(+r.value); });
  r.addEventListener("change", () => set(+r.value, true));
  r.addEventListener("dblclick", reset); lb.addEventListener("dblclick", reset);
  n.addEventListener("focus", () => n.select());
  n.addEventListener("keydown", e => { if (e.key === "Enter") n.blur(); });
  n.addEventListener("change", () => { const v = calc(n.value.replace(/[%°+]/g, "").replace(unit, "")); if (v != null) set(clamp(v, min, max), true); });
  n.addEventListener("blur", refresh);
  refresh(); return { el, refresh };
}

export function numField({ label, unit, min = -1e6, max = 1e6, get, set, off }) {
  const inp = h("input", { inputmode: "decimal", "aria-label": label }), lb = h("label", {}, label);
  const el = h("div", { class: "nf" }, lb, inp, unit && h("span", { class: "u" }, unit));
  let cur;
  const refresh = () => { cur = get(); if (document.activeElement === inp) return; inp.value = cur == null ? "" : r2(cur); inp.placeholder = cur == null ? "混在" : ""; inp.disabled = !!off?.(); };
  const put = (v, done) => { cur = clamp(r2(v), min, max); inp.value = cur; set(cur, done); };
  inp.addEventListener("focus", () => inp.select());
  inp.addEventListener("change", () => { const v = calc(inp.value); if (v != null) put(v, true); else inp.value = cur == null ? "" : r2(cur); });
  inp.addEventListener("blur", refresh);
  inp.addEventListener("keydown", e => {
    if (e.key === "Enter") inp.blur();
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); put((calc(inp.value) ?? cur ?? 0) + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1), true); inp.select(); }
  });
  lb.addEventListener("pointerdown", e => {
    if (inp.disabled) return;
    e.preventDefault(); lb.setPointerCapture(e.pointerId); const x0 = e.clientX, v0 = cur || 0; let mv = false;
    const m = ev => { const d = ev.clientX - x0; if (Math.abs(d) > 2) mv = true; if (mv) put(v0 + Math.round(d / 2) * (ev.shiftKey ? 10 : 1), false); };
    const u = () => { lb.removeEventListener("pointermove", m); lb.removeEventListener("pointerup", u); lb.removeEventListener("pointercancel", u); if (mv) set(cur, true); else inp.focus(); };
    lb.addEventListener("pointermove", m); lb.addEventListener("pointerup", u); lb.addEventListener("pointercancel", u);
  });
  refresh(); return { el, refresh };
}

/** いくつかの中から 1 つ選ぶチップ。opts: [[値, 名前, title?]] */
export function chips({ label, opts, get, set, off }) {
  const box = h("div", { class: "chips", role: "group", "aria-label": label || null });
  const bs = opts.map(([v, t, tip]) => { const b = h("button", { class: "chip", type: "button", title: tip || null }, t); b.addEventListener("click", () => { set(v, true); refresh(); }); box.append(b); return [v, b]; });
  const refresh = () => { const c = get(); for (const [v, b] of bs) { b.setAttribute("aria-pressed", String(v === c)); const o = off?.(v); b.disabled = !!o; if (o) b.title = o; } };
  refresh(); return { el: label ? h("div", { class: "cf" }, h("p", { class: "sub" }, label), box) : box, refresh };
}
export function toggles(items) {
  const box = h("div", { class: "chips" });
  const bs = items.map(({ label, get, set }) => { const b = h("button", { class: "chip", type: "button" }, label); b.addEventListener("click", () => { set(!get(), true); refresh(); }); box.append(b); return [get, b]; });
  const refresh = () => bs.forEach(([g, b]) => b.setAttribute("aria-pressed", String(!!g())));
  refresh(); return { el: box, refresh };
}
export function select({ label, opts, get, set }) {
  const sl = h("select", { class: "sel" }, opts.map(([v, t]) => h("option", { value: v }, t)));
  const refresh = () => { sl.value = get() ?? ""; };
  sl.addEventListener("change", () => set(sl.value, true)); refresh();
  return { el: h("label", { class: "fl" }, h("span", {}, label), sl), refresh };
}
export function textField({ label, get, set, area, placeholder, rows = 3 }) {
  const i = h(area ? "textarea" : "input", { class: "tf", spellcheck: "false", placeholder, rows: area ? rows : null });
  const refresh = () => { if (document.activeElement !== i) i.value = get() ?? ""; };
  i.addEventListener("input", () => set(i.value, false)); i.addEventListener("change", () => set(i.value, true));
  if (!area) i.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) i.blur(); });
  refresh(); return { el: h("label", { class: "fl" }, h("span", {}, label), i), refresh, input: i };
}
export function check({ label, get, set }) {
  const i = h("input", { type: "checkbox" }); const refresh = () => { i.checked = !!get(); };
  i.addEventListener("change", () => set(i.checked, true)); refresh();
  return { el: h("label", { class: "chk" }, i, h("span", {}, label)), refresh };
}

/* ---------- 色 ---------- */
const hex = (r, g, b) => "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
function toHsv(c) { const [r, g, b] = rgb(c).map(v => v / 255), M = Math.max(r, g, b), d = M - Math.min(r, g, b); let hh = 0; if (d) hh = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [hh * 60, M ? d / M : 0, M]; }
function fromHsv(hh, s, v) { const f = n => { const k = (n + hh / 60) % 6; return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; }; return hex(f(5), f(3), f(1)); }
let POP = null;
export const popOpen = () => !!POP;
export function closePop() { if (!POP) return; const p = POP; POP = null; p.remove(); }
document.addEventListener("pointerdown", e => { if (POP && !POP.contains(e.target) && !POP.btn.contains(e.target)) closePop(); }, true);
document.addEventListener("keydown", e => { if (POP && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); const b = POP.btn; closePop(); b.focus(); } }, true);
let usedColors = () => [], palettes = () => [], loadPalette = null;
/** 読み込んだ配色（Palettia など）と、読み込む動き */
export const setPalettes = (get, load) => { palettes = get; loadPalette = load; };
export const setUsedColors = f => { usedColors = f; };

function openPicker(btn, get, set) {
  if (POP?.btn === btn) return closePop(); closePop();
  let [H, S, V] = toHsv(get() || "#000000");
  const knob = h("div", { class: "knob" }), sv = h("div", { class: "svb" }, knob), hb = h("b"), hue = h("div", { class: "bar1", style: "background:linear-gradient(to right,red,#ff0,lime,cyan,blue,#f0f,red)" }, hb);
  const tx = h("input", { class: "tf", "aria-label": "カラーコード", spellcheck: "false" });
  const pop = h("div", { class: "pop", role: "group", "aria-label": "色を選ぶ" }, sv, hue, h("div", { class: "row", style: "gap:8px;margin-top:10px;flex-wrap:nowrap" }, h("small", {}, "HEX"), tx));
  const show = () => { sv.style.background = `linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(${H},100%,50%))`; knob.style.left = S * 100 + "%"; knob.style.top = (1 - V) * 100 + "%"; hb.style.left = H / 3.6 + "%"; if (document.activeElement !== tx) tx.value = fromHsv(H, S, V).slice(1).toUpperCase(); };
  const out = done => { set(fromHsv(H, S, V), done); show(); if (done) ls.set("colors", [fromHsv(H, S, V), ...ls.get("colors", []).filter(c => c !== fromHsv(H, S, V))].slice(0, 8)); };
  const drag = (el, f) => el.addEventListener("pointerdown", e => { e.preventDefault(); el.setPointerCapture(e.pointerId); const m = ev => { const r = el.getBoundingClientRect(); f(clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)); out(false); }; m(e); el.addEventListener("pointermove", m); el.addEventListener("lostpointercapture", () => { el.removeEventListener("pointermove", m); out(true); }, { once: true }); });
  drag(sv, (x, y) => { S = x; V = 1 - y; }); drag(hue, x => { H = Math.min(359.9, x * 360); });
  tx.addEventListener("change", () => { let v = tx.value.trim().replace(/^#/, ""); if (/^[0-9a-f]{3}$/i.test(v)) v = [...v].map(c => c + c).join(""); if (/^[0-9a-f]{6}$/i.test(v)) { [H, S, V] = toHsv("#" + v.toLowerCase()); out(true); } else show(); });
  tx.addEventListener("keydown", e => { if (e.key === "Enter") { tx.blur(); } });
  for (const [t, L] of [["この本の色", usedColors()], ["最近使った色", ls.get("colors", [])], ...palettes().map(p => [p.name, p.colors])]) if (L.length) {
    pop.append(h("p", { class: "sub" }, t), h("div", { class: "swl" }, L.slice(0, 16).map(c => h("button", { type: "button", "aria-label": c, title: c, style: "background:" + c, onclick: () => { [H, S, V] = toHsv(c); out(true); } }))));
  }
  if (loadPalette) pop.append(h("p", { class: "sub" }, h("span"), h("button", { type: "button", class: "link", title: "Palettia などで書き出した JSON から、色を読み込みます", onclick: async () => { closePop(); if (await loadPalette()) openPicker(btn, get, set); } }, "配色を読み込む…")));
  document.body.append(pop); pop.btn = btn; POP = pop; pop.classList.add("ed");
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth; pop.style.left = clamp(r.left - w - 10 > 4 ? r.left - w - 10 : r.right + 10, 4, innerWidth - w - 4) + "px"; pop.style.top = clamp(r.top - 20, 4, Math.max(4, innerHeight - pop.offsetHeight - 4)) + "px";
  show();
}
/** 色見本 + よく使う色。none を渡すと「なし」を選べる */
export function color({ label, get, set, presets, none }) {
  const i = h("i"), sw = h("button", { class: "sw", type: "button", "aria-label": label + "を選ぶ", title: label + "を選ぶ" }, i);
  const row = h("div", { class: "swr" }, sw);
  const bs = (presets || []).map(c => { const b = h("button", { type: "button", class: "swp", "aria-label": c, title: c, style: "background:" + c }); b.addEventListener("click", () => { set(c, true); refresh(); }); row.append(b); return [c, b]; });
  let nb; if (none) { nb = h("button", { type: "button", class: "chip" }, typeof none === "string" ? none : "なし"); nb.addEventListener("click", () => { set(null, true); refresh(); }); row.append(nb); }
  const refresh = () => { const c = get(); i.style.background = c || "transparent"; bs.forEach(([v, b]) => b.setAttribute("aria-pressed", String(v === c))); nb?.setAttribute("aria-pressed", String(!c)); };
  sw.addEventListener("click", () => openPicker(sw, get, (v, d) => { set(v, d); refresh(); }));
  refresh(); return { el: h("div", { class: "cf" }, h("p", { class: "sub" }, label), row), refresh };
}

/* ---------- パネルの境目 ---------- */
export function initSplit(el, varName, key, dir, min, max) {
  const root = $("#editor"), v = ls.get(key); if (v) root.style.setProperty(varName, v + "px");
  el.addEventListener("pointerdown", e => {
    const v0 = parseFloat(getComputedStyle(root).getPropertyValue(varName)), x0 = e.clientX; let cur = v0; el.setPointerCapture(e.pointerId); el.classList.add("drag");
    const m = ev => { cur = clamp(v0 + dir * (ev.clientX - x0), min, max); root.style.setProperty(varName, cur + "px"); };
    const u = () => { el.classList.remove("drag"); el.removeEventListener("pointermove", m); ls.set(key, cur); };
    el.addEventListener("pointermove", m); el.addEventListener("lostpointercapture", u, { once: true });
  });
}
export const iconBtn = (ic, title, onclick, cls = "sm") => h("button", { class: "ib " + cls, type: "button", "aria-label": title.replace(/（.*/, ""), title, html: icon(ic), onclick });
