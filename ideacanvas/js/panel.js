"use strict";
/* 右のパネル：設定・レイヤー・色 */
const panel = (() => {
  const body = $("#pbody"); let tab = pref.get("tab", "prop"), key = null, fields = [];
  const F = f => { fields.push(f); return f; };
  const same = (L, k) => L.length && L.every(e => e[k] === L[0][k]) ? L[0][k] : null;

  /* 選んだものの項目を読み書きする。types で、効く種類を絞る */
  const acc = (types, k, after) => ({
    get: () => same(selected().filter(e => types.includes(e.type)), k),
    set: v => patch(selected().filter(e => types.includes(e.type)).map(e => e.id), e => { const n = { ...e, [k]: v }; return after ? after(n) : n; })
  });
  const TXT = ["note", "text", "shape", "arrow"], one = () => selected()[0];
  const flag = (types, k, label, name) => { const a = acc(types, k); return { label, on: () => a.get() === true, mod: true, run: () => { a.set(a.get() !== true); commit(name || label); } }; };
  const pickOne = (types, k, list, name, after) => { const a = acc(types, k, after); return chips(list.map(([v, label]) => ({ label, on: () => a.get() === v, run: () => { a.set(v); commit(name); rebuildSoon(); } }))); };

  function transform(L) {
    if (L.length === 1 && L[0].type === "arrow") return null;
    const multi = L.length > 1, bx = () => boundsOf(selected()) || { x: 0, y: 0 };
    const mv = ax => ({ label: ax.toUpperCase(), commit: "移動", get: () => multi ? bx()[ax] : one() ? one()[ax] : 0, set: v => { const d = v - (multi ? bx()[ax] : one()[ax]); if (d) { const s = withChildren(selected()).filter(e => !e.lock); patch(s.map(e => e.id), e => moved(e, ax === "x" ? d : 0, ax === "y" ? d : 0)); } } });
    const out = [F(numField(mv("x"))), F(numField(mv("y")))];
    if (!multi) {
      const t = L[0].type, keep = t === "image", size = (k, o) => ({ label: k.toUpperCase(), commit: "大きさ", min: 1, get: () => one() ? one()[k] : 0, set: v => patch([one().id], e => { if (t === "text") return fitText({ ...e, w: v, auto: false }); const r = v / e[k]; const n = { ...e, ...resizeAt(e, k === "w" ? v : keep ? e.w * r : e.w, k === "h" ? v : keep ? e.h * r : e.h, 0, 0) }; return t === "note" ? fitText(n) : n; }) });
      out.push(F(numField(size("w")))); if (t !== "text") out.push(F(numField(size("h"))));
      if (t !== "frame") out.push(F(numField({ label: "回転", unit: "°", get: () => one() ? one().rot : 0, set: v => patch([one().id], { rot: ((v % 360) + 540) % 360 - 180 }) })));
    }
    return section("pos", "位置と大きさ", "Transform", [g2(...out)]);
  }
  function arrangeSec(L) {
    const n = L.filter(e => e.type !== "arrow" && !e.lock).length; if (n < 2) return null; const c = (label, run, off) => ({ label, run, off, title: off ? "3 つ以上選ぶと使えます" : "" });
    return section("arr", "並べる・そろえる", "Arrange", [
      subHead("整列"), chips([c("左", () => align("left")), c("左右中央", () => align("cx")), c("右", () => align("right")), c("上", () => align("top")), c("上下中央", () => align("cy")), c("下", () => align("bottom")), c("左右に等間隔", () => distribute("x"), n < 3), c("上下に等間隔", () => distribute("y"), n < 3)]),
      subHead("並べ方"), chips([c("グリッド", gridArrange), c("敷き詰める", pack2)]),
      subHead("大きさをそろえる"), chips([c("高さ", () => sameSize("h")), c("幅", () => sameSize("w")), c("面積", () => sameSize("a"))])
    ]);
  }
  function imageSec(L) {
    if (!L.some(e => e.type === "image")) return null; const T = ["image"], b = acc(T, "bri"), c = acc(T, "con");
    return section("img", "見え方の確認", "Check", [
      F(chips([flag(T, "fx", "左右反転"), flag(T, "fy", "上下反転"), flag(T, "gray", "グレースケール")])), F(slider({ label: "明るさ", min: -100, max: 100, def: 0, heavy: true, ...b })), F(slider({ label: "コントラスト", min: -100, max: 100, def: 0, heavy: true, ...c })),
      (() => { const r = h('<div class="row"><button class="link" type="button">リセット</button></div>'); $("button", r).addEventListener("click", resetImages); return r; })()
    ]);
  }
  function textSec(L) {
    const T = L.filter(e => TXT.includes(e.type)); if (!T.length || !T.some(e => e.text || e.type === "note" || e.type === "text")) return null; const arrowOnly = T.every(e => e.type === "arrow");
    const b = acc(TXT, "bold", fitText);
    return section("txt", "文字", "Text", [
      F(pickOne(TXT, "font", Object.entries(FONT_NAME), "書体", fitText)), h('<div style="height:8px"></div>'),
      g2(F(numField({ label: "大きさ", unit: "px", min: 1, max: 2000, ...acc(TXT, "fs", fitText), commit: "文字の大きさ" })), F(colorField({ label: "色", commit: "文字の色", ...acc(TXT, "color") }))), h('<div style="height:10px"></div>'),
      F(chips([{ label: "太字", on: () => b.get() === true, run: () => { b.set(b.get() !== true); commit("太字"); } }, ...(arrowOnly ? [] : [["left", "左揃え"], ["center", "中央揃え"], ["right", "右揃え"]].map(([v, l]) => { const a = acc(["note", "text", "shape"], "align"); return { label: l, on: () => a.get() === v, run: () => { a.set(v); commit(l); } }; }))]))
    ]);
  }
  function paintSec(L) {
    const has = t => L.some(e => e.type === t), line = ["shape", "arrow", "pen"], fill = ["shape", "note", "frame"], out = [];
    if (has("shape")) out.push(subHead("形"), F(pickOne(["shape"], "kind", Object.entries(KIND_NAME), "形")));
    if (has("arrow")) { out.push(subHead("線の形"), F(pickOne(["arrow"], "route", [["straight", "直線"], ["elbow", "折れ線"], ["curve", "曲線"]], "線の形")), subHead("矢じり"), F(chips([flag(["arrow"], "ha", "始点"), flag(["arrow"], "hb", "終点")]))); }
    const row = []; if (L.some(e => fill.includes(e.type))) row.push(F(colorField({ label: "塗り", none: true, ...acc(fill, "fill") })));
    if (L.some(e => line.includes(e.type))) row.push(F(colorField({ label: "線", none: L.every(e => e.type === "shape"), commit: "線の色", ...acc(line, "stroke") })), F(numField({ label: "太さ", unit: "px", min: L.every(e => e.type === "shape") ? 0 : .5, max: 200, commit: "線の太さ", ...acc(line, "sw") })));
    if (row.length) { out.push(h('<div style="height:10px"></div>'), g2(...row)); }
    if (has("shape") || has("arrow")) out.push(h('<div style="height:10px"></div>'), F(chips([flag(["shape", "arrow"], "dash", "破線")])));
    return out.length ? section("pnt", "塗りと線", "Paint", out) : null;
  }
  function frameSec(L) {
    if (L.length !== 1 || L[0].type !== "frame") return null; const R = [["16:9", 16 / 9], ["4:3", 4 / 3], ["1:1", 1], ["A4 横", 297 / 210], ["A4 縦", 210 / 297]];
    const nm = h('<label class="fl"><span>名前</span><input class="tf" spellcheck="false" aria-label="フレームの名前"></label>'), i = $("input", nm); nm.sync = () => { if (document.activeElement !== i) i.value = one() ? one().name : ""; }; nm.sync(); F(nm);
    i.addEventListener("change", () => { patch([L[0].id], { name: i.value.trim() }); commit("名前を変更"); }); i.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) i.blur(); });
    const ex = h('<div class="row" style="margin-top:14px"><button class="btn sm" type="button">このフレームを書き出す…</button></div>'); $("button", ex).addEventListener("click", () => cmd.export("frame"));
    return section("frm", "フレーム", "Frame", [nm, subHead("比率"), F(chips(R.map(([label, r]) => ({ label, on: () => one() && Math.abs(one().w / one().h - r) < .005, run: () => { patch([one().id], e => ({ h: round2(e.w / r) })); commit("比率"); } })))), ex]);
  }
  function lookSec(L) { const T = Object.keys(TYPE_NAME); const a = acc(T, "op"); return section("look", "不透明度", "Opacity", [F(slider({ label: "不透明度", min: 0, max: 100, def: 100, get: () => { const v = a.get(); return v == null ? null : Math.round(v * 100); }, set: v => a.set(v / 100) }))]); }
  function infoSec(L) {
    if (L.length !== 1 || L[0].type !== "image") return null; const r = assets.rec(L[0].asset); if (!r) return section("inf", "ファイル", "File", [h('<p class="hint" style="margin:0">元の画像が見つかりません。</p>')]);
    return section("inf", "ファイル", "File", [kv([["ファイル名", r.name || "（なし）"], ["元の大きさ", `${Math.round(r.w)} × ${Math.round(r.h)} px`], ["容量", fmtSize(r.blob.size)]])], false);
  }
  /* 何も選んでいないとき：作品全体の設定 */
  function boardProps() {
    const n = t => els().filter(e => e.type === t).length, chk = (label, on, run) => { const e = h(`<label class="chk"><input type="checkbox">${esc(label)}</label>`), i = $("input", e); e.sync = () => { i.checked = on(); }; i.addEventListener("change", run); e.sync(); return F(e); };
    const info = h("<div></div>"); info.sync = () => info.replaceChildren(kv([["要素", els().length + " 個"], ["画像", n("image") + " 枚"], ["フレーム", n("frame") + " 個"], ["作成", fmtDate(doc.created)]])); info.sync(); F(info);
    return [
      section("bg", "背景", "Background", [F(colorField({ label: "色", commit: "背景の色", get: () => doc.bg, set: v => { doc.bg = v.slice(0, 7); emit("els"); } }))]),
      section("disp", "表示", "View", [chk("グリッドを表示", () => pref.get("grid", false), () => cmd.grid()), chk("スナップ", () => pref.get("snap", true), () => cmd.snap()), chk("ミニマップを表示", () => pref.get("mini", true), () => cmd.mini()), chk("全体をグレースケールで見る", () => app.grayView, () => cmd.grayView())]),
      section("info", "作品", "Board", [info])
    ];
  }

  /* ---------- レイヤー ---------- */
  const ICON = e => e.type === "shape" ? { rect: "rect", ellipse: "ellipse", diamond: "diamond", triangle: "triangle" }[e.kind] : { image: "image", note: "note", text: "text", arrow: "arrow", pen: "brush", frame: "frame" }[e.type];
  let lastRow = null;
  function layers() {
    if (!els().length) return [h('<p class="empty">まだ何もありません。<br>下の道具から選んで置くか、画像を<br>ドロップしてください。</p>')];
    const L = els().slice().reverse(), ot = L.filter(e => e.type !== "frame"), fr = L.filter(e => e.type === "frame"), box = h('<div class="layers" role="listbox" aria-multiselectable="true" aria-label="レイヤー"></div>');
    const row = e => {
      const r = h(`<div class="lr${e.hide ? " hid" : ""}" role="option" tabindex="-1" data-id="${esc(e.id)}">${icon(ICON(e))}<span class="nm">${esc(elLabel(e))}</span><button class="ib${e.lock ? " on" : ""}" type="button" data-a="lock" aria-label="${e.lock ? "ロックを外す" : "ロック"}" title="${e.lock ? "ロックを外す" : "ロック"}">${icon(e.lock ? "lock" : "unlock")}</button><button class="ib${e.hide ? " on" : ""}" type="button" data-a="hide" aria-label="${e.hide ? "表示する" : "隠す"}" title="${e.hide ? "表示する" : "隠す"}">${icon(e.hide ? "eyeoff" : "eye")}</button></div>`);
      r.setAttribute("aria-selected", sel.has(e.id)); return r;
    };
    if (ot.length) box.append(...ot.map(row)); if (fr.length) box.append(h('<div class="sub">フレーム</div>'), ...fr.map(row));
    box.sync = () => $$(".lr", box).forEach(r => r.setAttribute("aria-selected", sel.has(r.dataset.id))); F(box);
    box.addEventListener("click", ev => {
      const r = ev.target.closest(".lr"); if (!r || box.dragged) return; const id = r.dataset.id, a = ev.target.closest("[data-a]");
      if (a) { const k = a.dataset.a; patch([id], e => ({ [k]: !e[k] })); if (k === "hide" && byId(id).hide) select([...sel].filter(i => i !== id)); commit(k === "lock" ? "ロック" : "表示"); return; }
      if (ev.shiftKey && lastRow) { const ids = $$(".lr", box).map(x => x.dataset.id), [i, j] = [ids.indexOf(lastRow), ids.indexOf(id)].sort((p, q) => p - q); if (i >= 0) return select(ids.slice(i, j + 1)); }
      if (ev.ctrlKey || ev.metaKey) { const s = new Set(sel); if (!s.delete(id)) s.add(id); select(s); } else select([id]); lastRow = id;
    });
    box.addEventListener("dblclick", ev => { const r = ev.target.closest(".lr"); if (!r || ev.target.closest(".ib")) return; rename(r); });
    box.addEventListener("pointerdown", ev => {
      const r = ev.target.closest(".lr"); box.dragged = false; if (!r || ev.button || ev.target.closest("button,input") || ev.pointerType === "touch") return; const y0 = ev.clientY, id = r.dataset.id; let drop = null;
      const mark = () => $$(".before,.after", box).forEach(x => x.classList.remove("before", "after"));
      const mv = e => { if (!box.dragged && Math.abs(e.clientY - y0) < 5) return; if (!box.dragged) { box.dragged = true; if (!sel.has(id)) select([id]); } mark(); const isF = byId(id).type === "frame", rows = $$(".lr", box).filter(x => byId(x.dataset.id) && (byId(x.dataset.id).type === "frame") === isF); drop = null; for (const x of rows) { const b = x.getBoundingClientRect(); if (e.clientY < b.top + b.height / 2) { drop = { id: x.dataset.id, after: false }; x.classList.add("before"); return; } } const l = rows[rows.length - 1]; drop = { id: l.dataset.id, after: true }; l.classList.add("after"); };
      const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); mark(); if (box.dragged && drop) reorder(id, drop); setTimeout(() => { box.dragged = false; }, 0); };
      addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    });
    return [box];
  }
  function reorder(id, drop) {   // 一覧は上が手前。配列は後ろが手前
    const f = byId(id).type === "frame", mv = els().filter(e => sel.has(e.id) && (e.type === "frame") === f), ids = new Set(mv.map(e => e.id)); if (ids.has(drop.id)) return;
    const rest = els().filter(e => !ids.has(e.id)), i = rest.findIndex(e => e.id === drop.id); rest.splice(drop.after ? i : i + 1, 0, ...mv); setEls(rest); commit("重なりの順");
  }
  function rename(r) {
    const id = r.dataset.id, nm = $(".nm", r), i = h('<input class="tf" spellcheck="false" aria-label="名前">'); i.value = elLabel(byId(id)); nm.replaceChildren(i); i.focus(); i.select(); let done = false;
    const end = ok => { if (done) return; done = true; const v = i.value.trim(); if (ok && v !== elLabel(byId(id))) { patch([id], { name: v }); commit("名前を変更"); } key = null; build(); };
    i.addEventListener("keydown", e => { if (e.isComposing) return; if (e.key === "Enter") end(true); if (e.key === "Escape") { e.stopPropagation(); end(false); } }); i.addEventListener("blur", () => end(true));
  }

  /* ---------- 色 ---------- */
  const copy = async t => { (await copyText(t)) ? toast(`${t} をコピーしました`) : toast("コピーできませんでした（ブラウザの許可を確認してください）", true); };
  function colors() {
    const btn = h(`<div class="row" style="padding:14px 0"><button class="btn sm" type="button">${icon("eyedrop")}スポイト</button></div>`); $("button", btn).addEventListener("click", () => input.setTool("eyedrop"));
    const out = [btn, subHead("取った色", doc.colors.length ? "すべて外す" : "", () => { doc.colors = []; emit("colors"); })];
    if (!doc.colors.length) out.push(h('<p class="hint" style="margin:0">スポイトで取った色がここに残ります。HEX と RGB を押すとコピーできます。</p>'));
    for (const c of doc.colors) {
      const r = h(`<div class="cr"><span class="sw"><i style="background:${c}"></i></span><button class="link" type="button" title="HEX をコピー">${c.toUpperCase()}</button><button class="link" type="button" title="RGB をコピー">${rgbText(c)}</button><button class="ib sm del" type="button" aria-label="一覧から外す" title="一覧から外す">${icon("minus")}</button></div>`), b = $$("button", r);
      b[0].addEventListener("click", () => copy(c.toUpperCase())); b[1].addEventListener("click", () => copy(rgbText(c))); b[2].addEventListener("click", () => { doc.colors = doc.colors.filter(x => x !== c); emit("colors"); }); out.push(r);
    }
    const bc = boardColors(); if (bc.length) { const s = h('<div class="swl"></div>'); for (const c of bc) { const b = h(`<button type="button" title="${c.toUpperCase()} をコピー" aria-label="${c.toUpperCase()} をコピー"></button>`); b.style.background = c; b.addEventListener("click", () => copy(c.toUpperCase())); s.append(b); } out.push(subHead("この作品の色"), s); }
    return out;
  }

  /* ---------- 組み立て ---------- */
  const shape = () => tab === "prop" ? "p" + selected().map(e => e.id + (e.type === "shape" ? e.kind : "") + (e.text ? 1 : 0) + e.lock).join() : tab === "layer" ? "l" + els().map(e => e.id + e.hide + e.lock + elLabel(e) + (e.kind || "")).join() : "c" + doc.colors.join() + "|" + boardColors().join();
  function build() {
    if (!doc || app.home || $("#panel").hidden) return; const k = doc.id + shape(); if (k === key) { fields.forEach(f => f.sync()); return; } if (POP) closePop(); key = k; fields = []; const top = body.scrollTop;
    $$("#ptabs .tab").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab)); const L = selected(); let kids;
    if (tab === "layer") kids = layers(); else if (tab === "color") kids = colors(); else if (!L.length) kids = boardProps();
    else kids = [h(`<div class="ptitle"><span>${esc(L.length > 1 ? L.length + " 個を選択中" : elLabel(L[0]))}</span>${L.some(e => e.lock) ? '<span class="badge">ロック中</span>' : ""}</div>`), arrangeSec(L), imageSec(L), frameSec(L), paintSec(L), textSec(L), transform(L), lookSec(L), infoSec(L)].filter(Boolean);
    body.replaceChildren(...kids); fields.forEach(f => f.sync()); body.scrollTop = top;
  }
  let raf = 0; const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; build(); }); }, rebuildSoon = () => soon();
  onChange(k => { if (k === "view") return; if (tab !== "prop" && render.ov.busy) return; soon(); });
  $$("#ptabs .tab").forEach(b => b.addEventListener("click", () => { tab = b.dataset.tab; pref.set("tab", tab); key = null; body.scrollTop = 0; build(); }));
  return { build: () => { key = null; build(); }, show: t => { tab = t; key = null; cmd.panel(true); build(); } };
})();
function resetImages() { const L = selected().filter(e => e.type === "image" && !e.lock); if (!L.length) return; patch(L.map(e => e.id), { fx: false, fy: false, gray: false, bri: 0, con: 0 }); commit("リセット"); }
