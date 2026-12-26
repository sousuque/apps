// 画面の小さな部品：要素を作る、知らせる、尋ねる、メニュー、長押し
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
/** h("button.btn.pri", { onclick, title }, 中身…) */
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split("."), e = document.createElement(tag || "div"); if (cls.length) e.className = cls.join(" "); if (tag === "button") e.type = "button";
  for (const [k, v] of Object.entries(props || {})) { if (v == null) continue; if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "style" && typeof v === "object") for (const [a, b] of Object.entries(v)) a.startsWith("--") ? e.style.setProperty(a, b) : e.style[a] = b; else if (k === "dataset") Object.assign(e.dataset, v); else if (k in e && !k.startsWith("aria") && k !== "list") e[k] = v; else e.setAttribute(k, v === true ? "" : v); }
  e.append(...kids.flat(3).filter(k => k != null && k !== false)); return e;
}
export function icon(n, w = 24, hh = 24) { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), u = document.createElementNS("http://www.w3.org/2000/svg", "use"); s.setAttribute("class", "i"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-" + n); s.append(u); return s; }
export const ib = (ic, label, onclick, o = {}) => h("button.ib", { title: label, "aria-label": label, onclick, ...o }, icon(ic));
export const chip = (label, on, onclick, o = {}) => h("button.chip", { "aria-pressed": String(!!on), onclick, ...o }, label);

export function toast(msg, err = false, ms = err ? 7000 : 3200) { const t = h(err ? "div.toast.err" : "div.toast", null, msg), box = $("#toasts"); while (box.children.length > 2) box.firstChild.remove(); box.append(t); setTimeout(() => t.remove(), ms); return t; }
export const why = e => e?.name === "QuotaExceededError" ? "端末の空きが足りません。使っていない楽譜を消すか、空きを増やしてください" : e?.message || String(e);

/** 尋ねる。actions は [{ label, value, kind: "pri" | "del" }]。閉じたら null。body の中の input は、呼んだ側が読む */
export function ask({ title, body, actions = [{ label: "閉じる", value: null }], cls = "", open }) {
  return new Promise(res => {
    let val = null; const d = h("dialog" + (cls && "." + cls), { "aria-label": title }, title && h("h2", null, title), body, h("div.acts", null, actions.map(a => a.el || h("button.btn" + (a.kind ? "." + a.kind : ""), { onclick: async () => { if (a.check && !await a.check()) return; val = typeof a.value === "function" ? a.value() : a.value; d.close(); } }, a.label))));
    d.addEventListener("close", () => { d.remove(); res(val); }); const out = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); }; let began = false; // 窓の外で押し始めたときだけ閉じる（窓を開いた指の click では閉じない）
    d.addEventListener("pointerdown", e => { began = out(e); }); d.addEventListener("click", e => { if (began && out(e)) d.close(); began = false; });
    d.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("input:not([type=checkbox])") && !e.isComposing) { e.preventDefault(); $(".btn.pri", d)?.click(); } });
    document.body.append(d); d.showModal(); open?.(d);
  });
}
export const confirm = (title, text, label, kind = "warn") => ask({ title, cls: "confirm", body: h("p", null, text), actions: [{ label: "やめる", value: false }, { label, value: true, kind }] });
export const field = (label, input, hint) => h("label.field", null, h("span", null, label), input, hint && h("small.hint", null, hint));

/** 進み具合。step(文, 0〜1) と close()。stop が true になったら、やめる */
export function progress(title, canStop = true) {
  const p = h("p", { role: "status" }, "準備しています"), i = h("i", { style: { width: "0%" } }), st = { stop: false }, d = h("dialog.confirm.prog", { "aria-label": title }, h("h2", null, title), p, h("div.exbar", { style: { marginTop: "14px" } }, i), canStop && h("div.acts", null, h("button.btn", { onclick: () => { st.stop = true; p.textContent = "やめています"; } }, "やめる")));
  d.addEventListener("cancel", e => { e.preventDefault(); if (canStop) st.stop = true; }); document.body.append(d); d.showModal();
  return Object.assign(st, { step(t, k) { if (!st.stop) p.textContent = t; if (k != null) i.style.width = Math.round(k * 100) + "%"; }, close() { d.close(); d.remove(); } });
}
export class Stopped extends Error { constructor() { super("やめました"); } }

/** ボタンの近くに出すメニュー。items は [{ label, on, kind, checked }] か null（区切り） */
export function menu(at, items) {
  $(".menu")?.remove(); const m = h("div.menu", { role: "menu" }, items.map(i => i ? h("button.mi", { role: "menuitem", disabled: !!i.off, "aria-checked": i.checked ? "true" : null, onclick: () => { shut(); i.on(); } }, i.label) : h("div.msep"))), r = at.getBoundingClientRect(); document.body.append(m);
  const w = m.offsetWidth, hh = m.offsetHeight; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + "px"; m.style.top = (r.bottom + hh + 8 > innerHeight ? Math.max(8, r.top - hh - 4) : r.bottom + 4) + "px"; $(".mi", m)?.focus();
  const shut = () => { m.remove(); removeEventListener("pointerdown", out, true); removeEventListener("keydown", key, true); }, out = e => { if (!m.contains(e.target)) shut(); };
  const key = e => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); shut(); at.focus(); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const L = $$(".mi:enabled", m), k = L.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1); L[(k + L.length) % L.length]?.focus(); } };
  addEventListener("pointerdown", out, true); addEventListener("keydown", key, true);
}

/** 長押しでだけ効くボタン。誤って触れても動かない */
export function holdButton(label, done, ms = 1200) {
  let t = 0; const bar = h("i"), b = h("button.btn.hold", { "aria-label": label }, bar, h("span", null, label));
  const off = () => { clearTimeout(t); t = 0; bar.style.transition = "none"; bar.style.width = "0"; }, on = () => { if (t) return; bar.style.transition = `width ${ms}ms linear`; bar.offsetWidth; bar.style.width = "100%"; t = setTimeout(() => { off(); done(); }, ms); };
  b.addEventListener("pointerdown", e => { if (e.button) return; e.stopPropagation(); b.setPointerCapture?.(e.pointerId); on(); }); for (const k of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) b.addEventListener(k, off); b.addEventListener("contextmenu", e => e.preventDefault());
  b.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); if (!e.repeat) on(); } }); b.addEventListener("keyup", off); return b;
}
const two = n => String(n).padStart(2, "0");
export const when = t => { const d = new Date(t); return `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
export const bytes = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + " KB" : n < 1e9 ? (n / 1e6).toFixed(1) + " MB" : (n / 1e9).toFixed(2) + " GB";
export function download(blob, name) { const a = h("a", { href: URL.createObjectURL(blob), download: name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").slice(0, 120) }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }
export function pick({ multiple = true, accept } = {}) { return new Promise(res => { const i = h("input", { type: "file", multiple, accept }); i.style.display = "none"; i.addEventListener("change", () => { res([...i.files]); i.remove(); }); i.addEventListener("cancel", () => { res([]); i.remove(); }); document.body.append(i); i.click(); }); }
