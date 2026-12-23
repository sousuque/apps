"use strict";
/* 画面の部品。動きはスタイルガイドの見本に合わせている */

/* ---------- メニュー ---------- 項目: [名前, キー, { on, off, run, sub }] か "-" */
let OPEN = null, subT = 0;
function fadeOut(m) { m.classList.add("out"); m.inert = true; setTimeout(() => m.remove(), REDUCED.matches ? 0 : 180); }
function closeSub() { if (!OPEN || !OPEN.sub) return; fadeOut(OPEN.sub); OPEN.parent.setAttribute("aria-expanded", "false"); OPEN.sub = OPEN.parent = null; }
function closeMenu() { if (!OPEN) return; clearTimeout(subT); closeSub(); const { m, btn } = OPEN; OPEN = null; if (btn) btn.setAttribute("aria-expanded", "false"); fadeOut(m); }
function buildMenu(items) {
  const m = document.createElement("div"); m.className = "menu"; m.setAttribute("role", "menu");
  for (const it of items) {
    if (it === "-") { m.insertAdjacentHTML("beforeend", '<div class="msep"></div>'); continue; }
    const [l, k, o = {}] = it, b = document.createElement("button"); b.type = "button"; b.className = "mi"; b.setAttribute("role", "on" in o ? "menuitemcheckbox" : "menuitem"); if ("on" in o) b.setAttribute("aria-checked", !!o.on); b.disabled = !!o.off;
    if (o.sub) {
      b.subItems = o.sub; b.setAttribute("aria-haspopup", "true"); b.setAttribute("aria-expanded", "false"); b.innerHTML = `<span>${esc(l)}</span><i class="ar" aria-hidden="true"></i>`;
      b.addEventListener("pointerenter", e => { if (e.pointerType !== "mouse") return; clearTimeout(subT); subT = setTimeout(() => openSub(b), 80); }); b.addEventListener("click", () => { clearTimeout(subT); openSub(b); });
    } else { b.innerHTML = `<span>${esc(l)}</span>${k ? `<kbd>${esc(keyLabel(k))}</kbd>` : ""}`; b.addEventListener("click", () => { closeMenu(); if (o.run) o.run(); }); }
    m.append(b);
  }
  return m;
}
function openMenu(items, x, y, btn) {
  closeMenu(); closePop(); const m = buildMenu(items); document.body.append(m);
  m.style.left = clamp(x, 4, innerWidth - m.offsetWidth - 4) + "px"; m.style.top = clamp(y, 4, Math.max(4, innerHeight - m.offsetHeight - 4)) + "px";
  m.addEventListener("pointerover", e => { const b = e.target.closest(".mi"); if (!b || b.subItems || !OPEN || !OPEN.sub) return; clearTimeout(subT); subT = setTimeout(closeSub, 200); });
  m.addEventListener("contextmenu", e => e.preventDefault());
  OPEN = { m, btn, sub: null, parent: null }; if (btn) btn.setAttribute("aria-expanded", "true");
}
function openSub(b) {
  if (!OPEN || !OPEN.m.contains(b) || OPEN.parent === b) return; closeSub();
  const s = buildMenu(b.subItems); s.classList.add("submenu"); s.addEventListener("pointerenter", () => clearTimeout(subT)); document.body.append(s);
  const r = b.getBoundingClientRect(), p = OPEN.m.getBoundingClientRect(), right = p.right - 1 + s.offsetWidth <= innerWidth - 4; s.classList.toggle("left", !right);
  s.style.left = clamp(right ? p.right - 1 : p.left - s.offsetWidth + 1, 4, Math.max(4, innerWidth - s.offsetWidth - 4)) + "px"; s.style.top = clamp(r.top - 7, 4, Math.max(4, innerHeight - s.offsetHeight - 4)) + "px";
  OPEN.sub = s; OPEN.parent = b; b.setAttribute("aria-expanded", "true");
}
function menuButton(b, items) {
  const op = () => { const r = b.getBoundingClientRect(); openMenu(items(), r.left, r.bottom + 2, b); };
  b.addEventListener("click", () => OPEN && OPEN.btn === b ? closeMenu() : op());
  b.addEventListener("pointerenter", e => { if (e.pointerType === "mouse" && OPEN && OPEN.btn && OPEN.btn !== b) op(); });
}
document.addEventListener("pointerdown", e => {
  if (OPEN && !OPEN.m.contains(e.target) && !(OPEN.sub && OPEN.sub.contains(e.target)) && !(OPEN.btn && OPEN.btn.contains(e.target))) closeMenu();
  if (POP && !POP.el.contains(e.target) && !POP.anchor.contains(e.target) && !app.picking) closePop();
}, true);
/* 開いているメニューのキー。使ったら true */
function menuKey(e) {
  if (!OPEN) return false; const A = document.activeElement, inSub = !!(OPEN.sub && OPEN.sub.contains(A)), L = $$(".mi:not(:disabled)", inSub ? OPEN.sub : OPEN.m), i = L.indexOf(A);
  if ((e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") && A && A.subItems) { e.preventDefault(); openSub(A); $(".mi:not(:disabled)", OPEN.sub).focus(); return true; }
  if ((e.key === "ArrowLeft" || e.key === "Escape") && inSub) { e.preventDefault(); const q = OPEN.parent; closeSub(); q.focus(); return true; }
  if (e.key === "ArrowDown") { e.preventDefault(); (L[i + 1] || L[0]).focus(); } else if (e.key === "ArrowUp") { e.preventDefault(); (L[i - 1] || L[L.length - 1]).focus(); }
  else if (e.key === "Escape") { e.preventDefault(); const b = OPEN.btn; closeMenu(); if (b) b.focus(); }
  return true;
}

/* ---------- ダイアログ ---------- 閉じたときの値を返す。外側と Esc はキャンセルと同じ */
$$("dialog").forEach(d => d.addEventListener("pointerdown", e => { if (e.target === d && !d.classList.contains("working")) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(""); } }));
$$("dialog").forEach(d => d.addEventListener("cancel", e => { if (d.classList.contains("working")) e.preventDefault(); }));
function showDialog(d) { closeMenu(); closePop(); d.returnValue = ""; d.showModal(); const f = $("[autofocus]", d); if (f) f.focus(); return new Promise(r => d.addEventListener("close", () => r(d.returnValue), { once: true })); }
async function confirmDialog(title, body, action) {
  const d = $("#dConfirm"); $("h2", d).textContent = title; $("p", d).textContent = body; $(".warn", d).textContent = action; return (await showDialog(d)) === "ok";
}
async function askName(title, value) {
  const d = $("#dName"), i = $("input", d); $("h2", d).textContent = title; i.value = value; const p = showDialog(d); i.select(); return (await p) === "ok" ? i.value.trim() : null;
}

/* ---------- 入力の部品 ---------- どれも要素を返し、el.sync() で今の値を読み直す */
function h(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }
let fieldNo = 0;
/* 数値欄。get() が null なら「混在」 */
function numField(o) {
  const el = h(`<div class="nf"><label>${esc(o.label)}</label><input inputmode="decimal" aria-label="${esc(o.aria || o.label)}">${o.unit ? `<span class="u">${esc(o.unit)}</span>` : ""}</div>`), inp = $("input", el), lab = $("label", el), min = o.min ?? -1e7, max = o.max ?? 1e7;
  el.sync = () => { if (document.activeElement === inp && !el.live) return; const v = o.get(); inp.value = v == null ? "" : round2(v); inp.placeholder = v == null ? "混在" : ""; };
  const set = v => { o.set(clamp(round2(v), min, max)); el.live = true; el.sync(); el.live = false; };
  inp.addEventListener("focus", () => inp.select());
  inp.addEventListener("change", () => { const v = calc(inp.value); if (v != null) { set(v); commit(o.commit || o.aria || o.label); } el.live = true; el.sync(); el.live = false; });
  inp.addEventListener("keydown", e => {
    if (e.isComposing) return; if (e.key === "Enter") inp.blur(); if (e.key === "Escape") { el.live = true; el.sync(); el.live = false; inp.blur(); e.stopPropagation(); }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); set((calc(inp.value) ?? o.get() ?? 0) + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1) * (o.step || 1)); inp.select(); }
  });
  inp.addEventListener("blur", () => { commit(o.commit || o.aria || o.label); el.sync(); });
  lab.addEventListener("pointerdown", e => {
    e.preventDefault(); lab.setPointerCapture(e.pointerId); const x0 = e.clientX, v0 = o.get() ?? 0; let mv = false;
    const move = ev => { const d = ev.clientX - x0; if (Math.abs(d) > 2) mv = true; if (mv) set(v0 + Math.round(d / 2) * (ev.shiftKey ? 10 : 1) * (o.step || 1)); };
    const up = () => { lab.removeEventListener("pointermove", move); lab.removeEventListener("lostpointercapture", up); if (mv) commit(o.commit || o.aria || o.label); else inp.focus(); };
    lab.addEventListener("pointermove", move); lab.addEventListener("lostpointercapture", up);
  });
  el.sync(); return el;
}
/* スライダー。色がつくのは初期値から今の値まで。動かしている間は履歴に入れない */
function slider(o) {
  const id = "f" + ++fieldNo, el = h(`<div class="sl"><label for="${id}" title="ダブルクリックで初期値に戻す">${esc(o.label)}</label><input type="range" id="${id}" min="${o.min}" max="${o.max}" step="${o.step || 1}"><input class="num" aria-label="${esc(o.label)}の値" inputmode="decimal"></div>`), r = $("input[type=range]", el), n = $(".num", el), signed = o.min < 0;
  el.sync = () => {
    const v = o.get(), x = v ?? o.def, p = q => (q - o.min) / (o.max - o.min) * 100; r.value = x; r.style.setProperty("--a", Math.min(p(o.def), p(x)) + "%"); r.style.setProperty("--b", Math.max(p(o.def), p(x)) + "%");
    if (document.activeElement !== n) n.value = v == null ? "混在" : (signed && v > 0 ? "+" : "") + round2(v); el.classList.toggle("mod", v !== o.def); const a = el.closest(".acc"); if (a) a.classList.toggle("mod", !!$(".mod:not(.acc)", a));
  };
  const reset = () => { o.set(o.def); commit(o.label); el.sync(); };
  r.addEventListener("input", () => { render.ov.cap = o.heavy ? 1024 : 0; o.set(+r.value); el.sync(); }); r.addEventListener("change", () => { render.ov.cap = 0; render.scene(); commit(o.label); });
  r.addEventListener("dblclick", reset); $("label", el).addEventListener("dblclick", reset);
  n.addEventListener("focus", () => n.select()); n.addEventListener("change", () => { const v = calc(n.value); if (v != null) { o.set(clamp(v, o.min, o.max)); commit(o.label); } }); n.addEventListener("keydown", e => { if (e.key === "Enter") n.blur(); }); n.addEventListener("blur", () => el.sync());
  el.sync(); return el;
}
/* チップ。items: [{ label, on(), run(), title }] */
function chips(items) {
  const el = h('<div class="chips"></div>');
  for (const i of items) { const b = h(`<button class="chip" type="button">${esc(i.label)}</button>`); if (i.title) b.title = i.title; if (i.off) b.disabled = true; b.addEventListener("click", () => { i.run(); el.sync(); }); el.append(b); }
  el.sync = () => $$(".chip", el).forEach((b, k) => { if (items[k].on) { b.setAttribute("aria-pressed", !!items[k].on()); if (items[k].mod) b.classList.toggle("mod", !!items[k].on()); } }); el.sync(); return el;
}
function colorField(o) {
  const el = h(`<div class="cf"><span class="cl">${esc(o.label)}</span><button class="sw" type="button" aria-label="${esc(o.label)}の色"><i></i></button><span class="cv"></span></div>`), b = $(".sw", el);
  el.sync = () => { const v = o.get(); $("i", el).style.background = v && v !== "none" ? v : "none"; $(".cv", el).textContent = v == null ? "混在" : v === "none" ? "なし" : v.toUpperCase(); };
  b.addEventListener("click", () => openPicker(b, { ...o, set: v => { o.set(v); el.sync(); }, done: () => { commit(o.commit || o.label); el.sync(); } })); el.sync(); return el;
}
/* 開閉する区切り。開いているかは端末に覚える */
function section(key, ja, en, kids, open = true) {
  const st = pref.get("sec", {}), on = st[key] ?? open, id = "pn-" + key;
  const el = h(`<div class="acc${on ? " open" : ""}"><h3><button class="grp" type="button" aria-expanded="${on}" aria-controls="${id}"><span>${esc(ja)}</span><i class="dot" aria-hidden="true"></i><small>${esc(en)}</small><i class="ic" aria-hidden="true"></i></button></h3><div class="pn" id="${id}"><div><div class="inner"></div></div></div></div>`);
  $(".inner", el).append(...kids.filter(Boolean));
  $(".grp", el).addEventListener("click", () => { const v = !el.classList.contains("open"); el.classList.toggle("open", v); $(".grp", el).setAttribute("aria-expanded", v); pref.set("sec", { ...pref.get("sec", {}), [key]: v }); });
  return el;
}
const subHead = (t, link, run) => { const e = h(`<div class="sub"><span>${esc(t)}</span></div>`); if (link) { const b = h(`<button class="link" type="button">${esc(link)}</button>`); b.addEventListener("click", run); e.append(b); } return e; };
const g2 = (...k) => { const e = h('<div class="g2"></div>'); e.append(...k); return e; };
const kv = rows => h(`<dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`);

/* ---------- 色の小窓 ---------- */
let POP = null;
function closePop() { if (!POP) return; const p = POP; POP = null; p.el.remove(); if (p.done) p.done(); }
function boardColors() {
  const s = new Set(); for (const e of els()) for (const k of ["fill", "stroke", "color"]) if (e[k] && e[k] !== "none" && (k !== "color" || e.text)) s.add(e[k]); return [...s].slice(0, 16);
}
function pushRecent(c) { if (c === "none") return; pref.set("recent", [c, ...pref.get("recent", []).filter(x => x !== c)].slice(0, 16)); }
/* o: { get, set(色), done(), none } */
function openPicker(anchor, o) {
  if (POP && POP.anchor === anchor) return closePop(); closePop();
  const start = o.get() || INK; let c = hexRgb(start === "none" ? "#ffffff" : start), s = rgbHsv(c), a = start === "none" ? 1 : c.a, none = start === "none", changed = false;
  const el = h(`<div class="pop" role="dialog" aria-label="色"><div class="svb"><i class="knob"></i></div><div class="bar1 hue"><b></b></div><div class="bar1 alp"><b></b></div>
    <div class="g2 pv"><label class="fl"><span>HEX</span><input class="tf hx" spellcheck="false"></label><label class="fl"><span>不透明度</span><input class="tf al" inputmode="decimal"></label></div>
    <div class="row pb"><button class="link eye" type="button">スポイト</button>${o.none ? '<button class="link non" type="button">なし</button>' : ""}</div><div class="sub">この作品の色</div><div class="swl bc"></div><div class="sub">最近使った色</div><div class="swl rc2"></div></div>`);
  const hexNow = () => { const r = hsvRgb(s); return rgbHex(r.r, r.g, r.b, a); };
  const draw = () => {
    const hu = hsvRgb({ h: s.h, s: 1, v: 1 }), hx = hexNow(); $(".svb", el).style.background = `linear-gradient(transparent,#000),linear-gradient(90deg,#fff,rgb(${hu.r},${hu.g},${hu.b}))`; const k = $(".knob", el); k.style.left = s.s * 100 + "%"; k.style.top = (1 - s.v) * 100 + "%";
    $(".hue b", el).style.left = s.h / 3.6 + "%"; $(".alp b", el).style.left = a * 100 + "%"; $(".alp", el).style.background = `linear-gradient(90deg,transparent,${hx.slice(0, 7)}),repeating-conic-gradient(#c9ccd1 0 25%,#fff 0 50%) 0 0/8px 8px`;
    if (document.activeElement !== $(".hx", el)) $(".hx", el).value = none ? "なし" : hx.slice(0, 7).toUpperCase(); if (document.activeElement !== $(".al", el)) $(".al", el).value = Math.round(a * 100) + "%"; const n = $(".non", el); if (n) n.setAttribute("aria-pressed", none);
  };
  const apply = () => { none = false; changed = true; o.set(hexNow()); draw(); };
  const use = v => { if (v === "none") { none = true; changed = true; o.set("none"); return draw(); } c = hexRgb(v); const n = rgbHsv(c); if (!n.s) n.h = s.h; s = n; a = c.a; apply(); };
  const track = (q, f) => q.addEventListener("pointerdown", e => { e.preventDefault(); q.setPointerCapture(e.pointerId); const mv = ev => { const r = q.getBoundingClientRect(); f(clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)); apply(); }; mv(e); q.addEventListener("pointermove", mv); q.addEventListener("lostpointercapture", () => q.removeEventListener("pointermove", mv), { once: true }); });
  track($(".svb", el), (x, y) => { s = { ...s, s: x, v: 1 - y }; }); track($(".hue", el), x => { s = { ...s, h: Math.min(359.9, x * 360) }; }); track($(".alp", el), x => { a = Math.round(x * 100) / 100; });
  $(".hx", el).addEventListener("change", e => { const v = parseHex(e.target.value); if (v) use(v.length > 7 ? v : v + (a < 1 ? hex2(a * 255) : "")); e.target.blur(); draw(); });
  $(".al", el).addEventListener("change", e => { const v = calc(e.target.value.replace(/[%％]/g, "")); if (v != null) { a = clamp(v / 100, 0, 1); apply(); } e.target.blur(); draw(); });
  $$("input", el).forEach(i => { i.addEventListener("focus", () => i.select()); i.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) i.blur(); }); });
  $(".eye", el).addEventListener("click", () => input.pickColor(v => use(v))); if (o.none) $(".non", el).addEventListener("click", () => use("none"));
  const fill = (box, list) => { box.replaceChildren(...list.map(v => { const b = h(`<button type="button" title="${v.toUpperCase()}"></button>`); b.style.background = v; b.addEventListener("click", () => use(v)); return b; })); box.previousElementSibling.hidden = !list.length; };
  fill($(".bc", el), boardColors()); fill($(".rc2", el), pref.get("recent", []).filter(isColor));
  document.body.append(el); const r = anchor.getBoundingClientRect(), w = el.offsetWidth, H = el.offsetHeight; el.style.left = clamp(r.left - w - 12 > 4 && r.right + w + 12 > innerWidth ? r.left - w - 12 : r.right + 12, 4, innerWidth - w - 4) + "px"; el.style.top = clamp(r.top - 14, 4, Math.max(4, innerHeight - H - 4)) + "px";
  POP = { el, anchor, done: () => { if (changed) { if (!none) pushRecent(hexNow()); if (o.done) o.done(); } } }; draw();
}

/* ---------- はじめての案内 ---------- */
function tour(steps, end) {
  let i = 0; const ring = h('<div class="gring"></div>'), box = h('<div class="gbox" role="dialog" aria-label="案内"></div>'); document.body.append(ring, box);
  const close = () => { ring.remove(); box.remove(); removeEventListener("resize", show); app.tour = null; end(); };
  const show = () => {
    const [q, t, b] = steps[i], r = $(q).getBoundingClientRect(); ring.style.cssText = `left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px`;
    box.innerHTML = `<h3>${esc(t)}</h3><p>${esc(b)}</p><div class="acts"><span class="n">${i + 1} / ${steps.length}</span>${i < steps.length - 1 ? '<button class="btn sm skip" type="button">スキップ</button>' : ""}<button class="btn sm pri next" type="button">${i < steps.length - 1 ? "次へ" : "はじめる"}</button></div>`;
    const w = box.offsetWidth, H = box.offsetHeight; let x = r.left + r.width / 2 - w / 2, y = r.top > innerHeight / 2 ? r.top - H - 16 : r.bottom + 16; if (r.height > innerHeight * .6) { y = r.top + 60; x = r.left > innerWidth / 2 ? r.left - w - 16 : r.left + r.width / 2 - w / 2; }
    box.style.left = clamp(x, 12, innerWidth - w - 12) + "px"; box.style.top = clamp(y, 12, innerHeight - H - 12) + "px";
    const s = $(".skip", box); if (s) s.onclick = close; $(".next", box).onclick = () => { if (++i < steps.length) show(); else close(); }; $(".next", box).focus();
  };
  addEventListener("resize", show); app.tour = close; show();
}
