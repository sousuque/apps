"use strict";
/* 起動画面、作品の開閉と保存、コマンド、メニューの中身 */
const THEMES = ["auto", "light", "dark"], TNAME = { auto: "自動", light: "ライト", dark: "ダーク" };
let theme = pref.get("theme", "auto"); if (!THEMES.includes(theme)) theme = "auto";
function applyTheme() {
  if (theme === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", theme);
  $$("[data-theme-toggle]").forEach(b => b.textContent = "テーマ：" + TNAME[theme]); render.theme(); $("meta[name=theme-color]").content = render.color("bg");
}
const setTheme = t => { theme = t; pref.set("theme", t); applyTheme(); };
$$("[data-theme-toggle]").forEach(b => b.addEventListener("click", () => setTheme(THEMES[(THEMES.indexOf(theme) + 1) % 3])));
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
app.home = true;

/* ---------- 保存 ---------- */
const saver = (() => {
  let timer = 0, chain = Promise.resolve(), pending = false, thumbAt = 0, thumb = null, failed = false;
  const state = (t, err) => { const s = $("#sstate"); s.textContent = t; s.classList.toggle("err", !!err); };
  function makeThumb() {
    const L = els().filter(e => !e.hide); if (!L.length) return null; const c = document.createElement("canvas"); c.width = 360; c.height = 240; const x = c.getContext("2d"), b = grow(drawBoundsOf(L), 4), k = Math.min(360 / b.w, 240 / b.h, 1);
    x.fillStyle = doc.bg; x.fillRect(0, 0, 360, 240); x.setTransform(k, 0, 0, k, 180 - (b.x + b.w / 2) * k, 120 - (b.y + b.h / 2) * k); for (const e of L) render.drawEl(x, e, { k, img: e => assets.pick(e, 256), edge: true, busy: true }); return c.toDataURL("image/webp", .8);
  }
  function write(withThumb) {
    if (!doc) return chain; clearTimeout(timer); pending = false; const D = doc;
    if (withThumb || Date.now() - thumbAt > 20000) { try { thumb = makeThumb(); thumbAt = Date.now(); } catch (e) { /* 見本はなくてもよい */ } }
    /* 取り消しを待つドラッグ中の形ではなく、最後に決まった形を書く */
    const h0 = hist[hi], rec = { id: D.id, name: D.name, bg: h0.bg, els: h0.els, view: { ...view }, colors: D.colors, created: D.created, updated: D.updated, thumb }, recs = [...new Set(rec.els.filter(e => e.asset).map(e => e.asset))].map(id => assets.rec(id)).filter(Boolean);
    chain = chain.then(async () => {
      try { const have = new Set(await store.assetKeys()), miss = recs.filter(r => !have.has(r.id)); if (miss.length) await store.putAssets(miss); await store.putBoard(rec); if (doc === D && !pending) state("保存済み"); failed = false; }
      catch (e) { fail(); }
    }); return chain;
  }
  function fail() { state("保存されません", true); if (!failed) toast("端末に保存できませんでした（「ファイル」の「保存」で作品ファイルに残してください）", true); failed = true; }
  function soon(quiet) { if (!doc || app.home) return; if (!quiet) { doc.updated = Date.now(); pending = true; if (!failed) state("保存中…"); } clearTimeout(timer); timer = setTimeout(function go() { if (input.busy()) timer = setTimeout(go, 500); else write(); }, 1000); }
  onChange(k => { if (k === "commit" || k === "colors" || k === "name") soon(); else if (k === "view") soon(true); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && doc && !app.home) write(true); }); addEventListener("pagehide", () => { if (doc && !app.home) write(true); });
  return { write, fail, reset(t) { thumb = t || null; thumbAt = t ? Date.now() : 0; failed = false; state("保存済み"); } };
})();

/* ---------- 作品の開閉 ---------- */
let releaseLock = null;
/* 同じ作品を 2 つのタブで開かない */
async function lockBoard(id) {
  if (!navigator.locks) return true;
  const tryOnce = () => new Promise(res => { navigator.locks.request("ideacanvas-" + id, { ifAvailable: true }, l => { if (!l) { res(false); return; } res(true); return new Promise(r => { releaseLock = r; }); }).catch(() => res(true)); });
  if (await tryOnce()) return true; await new Promise(r => setTimeout(r, 400)); return tryOnce();
}
function unlock() { if (releaseLock) releaseLock(); releaseLock = null; }
const blank = name => { const g = getComputedStyle(document.documentElement), now = Date.now(); return { id: uid(), name: name || "無題", bg: g.getPropertyValue("--ph").trim(), els: [], view: null, colors: [], created: now, updated: now, thumb: null }; };

async function openRec(r) {
  if (!(await lockBoard(r.id))) { toast("この作品は別のタブで開いています"); return goHome(); }
  const list = cleanEls(r.els), miss = await assets.need(list.filter(e => e.asset).map(e => e.asset));
  doc = { id: r.id, name: r.name || "無題", bg: isColor(r.bg) && r.bg !== "none" ? r.bg : "#d8dbe0", els: list, colors: (r.colors || []).filter(isColor), created: r.created, updated: r.updated }; sel = new Set(); resetHistory(); app.home = false; app.focus = false; app.grayView = false;
  $("#home").hidden = true; $("#editor").hidden = false; scrollTo(0, 0); layoutPanels(); $("#dname").value = doc.name; title(); saver.reset(r.thumb); render.resize();
  if (r.view) render.moveView(r.view); else if (list.length) render.moveView(render.fitView(drawBoundsOf(list))); else { const { W, H } = render.size(); render.moveView({ z: 1, x: -W / 2, y: -H / 2 }); }
  input.setTool("select"); emit("doc"); emit("sel"); panel.build(); syncBar(); location.hash = "b=" + r.id; loadFonts();
  if (miss.length) toast(`${miss.length} 件の画像が見つかりませんでした`, true);
  if (!pref.get("tour", false)) startTour();
}
async function closeBoard() { if (!doc || app.home) return; if (app.tour) app.tour(); input.endEdit(); input.cancel(); closePop(); closeMenu(); await saver.write(true); unlock(); app.home = true; doc = null; assets.clear(); }
let routing = false;
async function goHome() {
  await closeBoard(); app.home = true; $("#editor").hidden = true; $("#home").hidden = false; document.title = "IdeaCanvas"; if (location.hash) history.replaceState(null, "", location.pathname + location.search); drawHome();
}
async function openId(id) {
  if (routing || doc && doc.id === id) return; routing = true;
  try { await closeBoard(); const r = await store.board(id).catch(() => null); if (r) await openRec(r); else { if (id) toast("作品が見つかりませんでした", true); await goHome(); } } finally { routing = false; }
}
addEventListener("hashchange", () => { const m = /^#b=([\w-]+)$/.exec(location.hash); if (m) openId(m[1]); else if (!app.home && !routing) goHome(); });
const title = () => { document.title = `${doc.name} — IdeaCanvas`; };

/* 書体は使う文字の分だけ届く。届いたら大きさを測り直す */
function loadFonts() { const s = els().map(e => e.text || "").join("") + "あ"; return Promise.all([400, 700].map(w => document.fonts.load(`${w} 20px "Zen Kaku Gothic New"`, s))).catch(() => { }); }
document.fonts.addEventListener("loadingdone", () => {
  clearLayout(); if (!doc || app.home) return; const fix = L => { let ch = false; const n = L.map(e => { if (e.type !== "text") return e; const f = fitText(e); if (Math.abs(f.w - e.w) < .5 && Math.abs(f.h - e.h) < .5) return e; ch = true; return f; }); return ch ? n : L; };
  if (!input.busy() && !dirty()) { const n = fix(doc.els); if (n !== doc.els) { hist[hi].els = n; setEls(n); } } render.redrawMini(); render.scene();
});

/* ---------- 起動画面 ---------- */
async function drawHome() {
  const box = $("#recent"); let L; try { await store.gc(); L = await store.boards(); } catch (e) { box.innerHTML = '<p class="empty">この環境では端末に保存できません。作品ファイルで残してください。</p>'; $("#usage").textContent = ""; return; }
  box.replaceChildren(...L.map(b => {
    const n = b.els.length, r = h(`<div class="rc"><button class="thb" type="button" aria-label="${esc(b.name)} を開く">${b.thumb ? `<img class="th" src="${esc(b.thumb)}" alt="">` : '<span class="th"></span>'}</button><div><button class="nm" type="button">${esc(b.name)}</button><small>${n} 個の要素 · ${fmtDate(b.updated)}</small></div><div class="acts"><button class="link" type="button">複製</button><button class="link" type="button">名前を変更</button><button class="link del" type="button">削除</button></div></div>`), q = $$("button", r);
    q[0].onclick = q[1].onclick = () => openId(b.id);
    q[2].onclick = async () => { await store.putBoard({ ...b, id: uid(), name: b.name + " のコピー", created: Date.now(), updated: Date.now() }); drawHome(); };
    q[3].onclick = async () => { const v = await askName("名前を変更", b.name); if (v) { await store.putBoard({ ...b, name: v }); drawHome(); } };
    q[4].onclick = async () => { if (!(await confirmDialog("作品を削除", `「${b.name}」を削除します。この操作は元に戻せません。読み込む前の画像ファイルは消えません。`, "削除する"))) return; if (!(await lockBoard(b.id))) return toast("この作品は別のタブで開いています"); await store.delBoard(b.id); unlock(); drawHome(); };
    return r;
  })); if (!L.length) box.innerHTML = '<p class="empty">まだ作品がありません。</p>';
  const u = await store.usage(); $("#usage").textContent = (L.length ? "この端末のブラウザに保存しています。" : "") + (u ? `使用量は約 ${fmtSize(u)}。` : "");
}

/* ---------- コマンド ---------- */
const pickFile = i => { i.value = ""; i.click(); }; let fileHandle = null, handleFor = null;
const cmd = {
  async create(name) { await closeBoard(); const r = blank(name); routing = true; try { await openRec(r); } finally { routing = false; } saver.write(); },
  pickImages: () => pickFile($("#fImg")), openDialog: () => pickFile(app.home ? $("#fAny") : $("#fBoard")),
  async openFile(f) {
    try { if (doc) await closeBoard(); const { board, recs, lost } = await exporter.readBoard(f); await store.putAssets(recs).catch(() => { }); const r = { ...blank(), ...board }; routing = true; try { await openRec(r); } finally { routing = false; } doc.updated = Date.now(); await saver.write(true); if (lost) toast(`${lost} 件の画像を読み込めませんでした`, true); }
    catch (e) { console.error(e); toast("作品を開けませんでした（ファイルが壊れているか、IdeaCanvas の作品ファイルではありません）", true); goHome(); }
  },
  async save(as) {
    input.endEdit(); const name = safeName(doc.name) + ".ideacanvas"; if (handleFor !== doc.id) fileHandle = null;
    try {
      /* 保存先の窓は、押した直後でないと開けない。先に場所を決めてからファイルを作る */
      if (window.showSaveFilePicker) { if (!fileHandle || as) { fileHandle = await showSaveFilePicker({ suggestedName: name, types: [{ description: "IdeaCanvas の作品", accept: { "application/octet-stream": [".ideacanvas"] } }] }); handleFor = doc.id; } const b = await exporter.boardFile(), w = await fileHandle.createWritable(); await w.write(b); await w.close(); }
      else download(await exporter.boardFile(), name); toast("作品ファイルに保存しました");
    } catch (e) { if (e.name === "AbortError") return; fileHandle = null; console.error(e); toast("保存できませんでした（別の場所を選んでください）", true); }
  },
  saveFailed: () => saver.fail(),
  remove(label) { const L = selected().filter(e => !e.lock); if (!L.length) { if (sel.size) toast("ロック中の要素は削除できません（ロックを外してください）"); return; } removeEls(L.map(e => e.id)); commit(label || "削除"); },
  lock() { const L = selected(); if (!L.length) return; const v = !L.every(e => e.lock); patch(L.map(e => e.id), { lock: v }); commit(v ? "ロック" : "ロックを外す"); },
  unlockAll() { if (!els().some(e => e.lock)) return; patch(els().filter(e => e.lock).map(e => e.id), { lock: false }); commit("すべてのロックを外す"); },
  showAll() { if (!els().some(e => e.hide)) return; patch(els().filter(e => e.hide).map(e => e.id), { hide: false }); commit("すべて表示"); },
  hide() { const L = selected(); if (!L.length) return; patch(L.map(e => e.id), { hide: true }); select([]); commit("隠す"); },
  zoomAll() { const L = els().filter(e => !e.hide); if (L.length) render.flyTo(render.fitView(drawBoundsOf(L))); }, zoomSel() { const L = selected(); if (L.length) render.flyTo(render.fitView(drawBoundsOf(L), 8)); else cmd.zoomAll(); },
  zoom100() { const { W, H } = render.size(), c = render.toCanvas(W / 2, H / 2); render.flyTo({ z: 1, x: c.x - W / 2, y: c.y - H / 2 }); }, zoomBy(f) { const { W, H } = render.size(); render.zoomAt(W / 2, H / 2, f, true); },
  /* もう一度ダブルクリックしたら、元の表示に戻る */
  focusImage(e) { const t = render.fitView(bounds(e), 64), near = Math.abs(view.z / t.z - 1) < .02 && Math.abs(view.x - t.x) * view.z < 4 && Math.abs(view.y - t.y) * view.z < 4; if (near && app.back) { render.flyTo(app.back); app.back = null; } else { app.back = { ...view }; render.flyTo(t); } },
  grid() { pref.set("grid", !pref.get("grid", false)); render.scene(); panel.build(); }, snap() { const v = !pref.get("snap", true); pref.set("snap", v); toast("スナップ：" + (v ? "オン" : "オフ")); panel.build(); }, mini() { pref.set("mini", !pref.get("mini", true)); layoutPanels(); panel.build(); },
  grayView() { app.grayView = !app.grayView; render.scene(); panel.build(); }, wheel() { pref.set("wheel", !pref.get("wheel", true)); },
  panel(v) { const now = !$("#panel").hidden; pref.set(NARROW.matches ? "drawer" : "panel", v === undefined ? !now : v); layoutPanels(); panel.build(); },
  focus(v) { input.endEdit(); if (v) input.setTool("select"); closePop(); const { W, H } = render.size(), c = render.toCanvas(W / 2, H / 2); app.focus = v; $("#editor").classList.toggle("focus", v); $("#bUnfocus").hidden = !v; render.resize(); const n = render.size(); render.moveView({ x: c.x - n.W / 2 / view.z, y: c.y - n.H / 2 / view.z }); if (v) cmd.reveal(); },
  reveal() { const b = $("#bUnfocus"); b.classList.add("show"); clearTimeout(cmd.rt); cmd.rt = setTimeout(() => b.classList.remove("show"), 1800); },
  fullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => toast("全画面にできませんでした（ブラウザの設定を確認してください）", true)); },
  keys: () => showDialog($("#dKeys")), export: r => { input.endEdit(); openExport(r); },
  contextMenu() {
    const L = selected(), n = L.length, img = L.some(e => e.type === "image"), many = L.filter(e => e.type !== "arrow").length > 1; if (!n) return [["貼り付け", "Ctrl+V", { run: input.pasteMenu }], ["画像を読み込む…", "", { run: cmd.pickImages }], ["すべてを選択", "Ctrl+A", { run: () => select(els().filter(x => !x.lock && !x.hide).map(x => x.id)) }], "-", ["全体を表示", "Shift+1", { run: cmd.zoomAll }], ["グリッドを表示", "", { on: pref.get("grid", false), run: cmd.grid }], ["集中モード", "M", { on: app.focus, run: () => cmd.focus(!app.focus) }]];
    return [["切り取り", "Ctrl+X", { run: () => document.execCommand("cut") }], ["コピー", "Ctrl+C", { run: () => document.execCommand("copy") }], ["複製", "Ctrl+D", { run: input.duplicate }], ["画像としてコピー", "Ctrl+Shift+C", { run: exporter.copyPng }], "-",
    ...(img ? [["左右反転", "", { run: () => flip("x") }], ["上下反転", "", { run: () => flip("y") }]] : []), ...(many ? [["並べる", "", { sub: ARRANGE() }]] : []), ["重なりの順", "", { sub: ORDER() }], ["フレームで囲む", "", { run: frameSelection }], ["ロック", "Ctrl+L", { on: L.every(e => e.lock), run: cmd.lock }], "-", ["選択範囲を書き出す…", "", { run: () => cmd.export("sel") }], ["削除", "Delete", { run: () => cmd.remove() }]];
  }
};
const NARROW = matchMedia("(max-width:1023px)");
const ORDER = () => { const o = { off: !sel.size }; return [["最前面へ", "]", { ...o, run: () => order("front") }], ["前面へ", "Ctrl+]", { ...o, run: () => order("up") }], ["背面へ", "Ctrl+[", { ...o, run: () => order("down") }], ["最背面へ", "[", { ...o, run: () => order("back") }]]; };
const ARRANGE = () => { const n = movable().length, a = n < 2, b = n < 3; return [["グリッドに並べる", "", { off: a, run: gridArrange }], ["敷き詰める", "", { off: a, run: pack2 }], "-", ["高さをそろえる", "", { off: a, run: () => sameSize("h") }], ["幅をそろえる", "", { off: a, run: () => sameSize("w") }], ["面積をそろえる", "", { off: a, run: () => sameSize("a") }], "-", ["左揃え", "", { off: a, run: () => align("left") }], ["左右中央揃え", "", { off: a, run: () => align("cx") }], ["右揃え", "", { off: a, run: () => align("right") }], ["上揃え", "", { off: a, run: () => align("top") }], ["上下中央揃え", "", { off: a, run: () => align("cy") }], ["下揃え", "", { off: a, run: () => align("bottom") }], "-", ["左右に等間隔", "", { off: b, run: () => distribute("x") }], ["上下に等間隔", "", { off: b, run: () => distribute("y") }]]; };
const MENUS = {
  "ファイル": () => [["新規", "", { run: () => cmd.create() }], ["開く…", "Ctrl+O", { run: cmd.openDialog }], ["画像を読み込む…", "", { run: cmd.pickImages }], "-", ["保存", "Ctrl+S", { run: () => cmd.save() }], ["別名で保存…", "", { run: () => cmd.save(true) }], "-", ["書き出し…", "Ctrl+E", { run: () => cmd.export() }], "-", ["起動画面に戻る", "", { run: goHome }]],
  "編集": () => { const n = !sel.size, i = !selected().some(e => e.type === "image"); return [[canUndo() ? "取り消し：" + hist[hi].label : "取り消し", "Ctrl+Z", { off: !canUndo(), run: undo }], [canRedo() ? "やり直し：" + hist[hi + 1].label : "やり直し", "Ctrl+Shift+Z", { off: !canRedo(), run: redo }], "-", ["切り取り", "Ctrl+X", { off: n, run: () => document.execCommand("cut") }], ["コピー", "Ctrl+C", { off: n, run: () => document.execCommand("copy") }], ["画像としてコピー", "Ctrl+Shift+C", { off: n, run: exporter.copyPng }], ["貼り付け", "Ctrl+V", { run: input.pasteMenu }], ["複製", "Ctrl+D", { off: n, run: input.duplicate }], ["削除", "Delete", { off: n, run: () => cmd.remove() }], "-", ["すべてを選択", "Ctrl+A", { run: () => select(els().filter(x => !x.lock && !x.hide).map(x => x.id)) }], "-", ["左右反転", "", { off: i, run: () => flip("x") }], ["上下反転", "", { off: i, run: () => flip("y") }], ["画像の見え方をリセット", "", { off: i, run: resetImages }]]; },
  "配置": () => { const n = !sel.size; return [["並べる・そろえる", "", { sub: ARRANGE() }], ["重なりの順", "", { sub: ORDER() }], "-", ["フレームで囲む", "", { off: n, run: frameSelection }], ["ロック", "Ctrl+L", { off: n, on: !n && selected().every(e => e.lock), run: cmd.lock }], ["隠す", "", { off: n, run: cmd.hide }], "-", ["すべてのロックを外す", "", { off: !els().some(e => e.lock), run: cmd.unlockAll }], ["すべて表示", "", { off: !els().some(e => e.hide), run: cmd.showAll }]]; },
  "表示": () => [["全体を表示", "Shift+1", { run: cmd.zoomAll }], ["100%", "Shift+0", { run: cmd.zoom100 }], ["選択範囲を表示", "Shift+2", { off: !sel.size, run: cmd.zoomSel }], "-", ["集中モード", "M", { on: app.focus, run: () => cmd.focus(!app.focus) }], ["全画面", "", { on: !!document.fullscreenElement, run: cmd.fullscreen }], ["パネル", "", { on: !$("#panel").hidden, run: () => cmd.panel() }], ["ミニマップ", "", { on: pref.get("mini", true), run: cmd.mini }], "-", ["グリッド", "", { on: pref.get("grid", false), run: cmd.grid }], ["スナップ", "", { on: pref.get("snap", true), run: cmd.snap }], ["全体をグレースケールで見る", "", { on: app.grayView, run: cmd.grayView }], ["ホイールで拡大・縮小", "", { on: pref.get("wheel", true), run: cmd.wheel }], "-", ["テーマ", "", { sub: THEMES.map(t => [TNAME[t], "", { on: theme === t, run: () => setTheme(t) }]) }]],
  "ヘルプ": () => [["はじめての案内", "", { run: startTour }], ["ショートカット", "?", { run: cmd.keys }]]
};
function buildMenus() {
  const box = $("#menus"), small = matchMedia("(max-width:720px)").matches; box.replaceChildren(); const mk = (n, f) => { const b = h(`<button class="mb" type="button" aria-haspopup="true" aria-expanded="false">${n}</button>`); menuButton(b, f); box.append(b); };
  /* 入れ子は 1 段までなので、まとめたときは中の見出しを平らにする */
  const flat = L => L.flatMap(i => i !== "-" && i[2] && i[2].sub ? i[2].sub.filter(x => x !== "-").map(([n, k, o]) => [i[0] === "テーマ" ? "テーマ：" + n : n, k, o]) : [i]);
  if (small) mk("メニュー", () => Object.entries(MENUS).map(([n, f]) => [n, "", { sub: flat(f()) }])); else for (const [n, f] of Object.entries(MENUS)) mk(n, f);
}
function startTour() {
  if (app.tour) return; if (app.focus) cmd.focus(false); tour([["#tools", "道具", "ここから付箋・図・矢印・ペンを選びます。重ねると名前とキーが出ます。"], ["#work", "作業面", "画像はどこにでもドロップでき、貼り付けもできます。ホイールで拡大、Space を押しながらのドラッグで移動します。"], ["#strip", "倍率と集中モード", "右から 2 つめのボタンで、作品だけの表示に切り替えます。戻るときは M か Esc です。"], ["#bExport", "書き出し", "全体・選んだもの・フレームを、PNG・SVG・PDF にできます。作品は自動で保存されます。"]], () => pref.set("tour", true));
}

/* ---------- 書き出しのダイアログ ---------- */
function openExport(range) {
  const d = $("#dExport"), sv = pref.get("export", {}), F = frames(); if (!els().some(e => !e.hide)) return toast("先に画像か図を置いてください"); const selF = selected().filter(e => e.type === "frame").map(e => e.id);
  const o = { range: range || (selF.length ? "frame" : sel.size ? "sel" : "all"), fmt: sv.fmt || "png", scale: sv.scale || 2, bg: sv.bg !== false, frames: new Set(selF.length ? selF : F.map(f => f.id)) }; let run = null;
  const T = () => exporter.targets(o.range, [...o.frames]);
  const group = (box, items, k) => { const at = $$(".chip", $(box)).indexOf(document.activeElement); $(box).replaceChildren(...chips(items.map(([v, l, off, why]) => ({ label: l, off, title: why, on: () => o[k] === v, run: () => { o[k] = v; draw(); } }))).children); if (at >= 0) $$(".chip", $(box))[at].focus(); };
  function draw() {
    group("#xRange", [["all", "全体"], ["sel", "選択範囲", !sel.size, sel.size ? "" : "要素を選ぶと使えます"], ["frame", "フレーム", !F.length, F.length ? "" : "フレームを作ると使えます"]], "range"); group("#xFmt", [["png", "PNG"], ["svg", "SVG"], ["pdf", "PDF"]], "fmt"); group("#xScale", [1, 2, 3, 4].map(n => [n, n + "x"]), "scale"); group("#xBg", [[true, "あり"], [false, "透明"]], "bg");
    $("#xFramesF").hidden = o.range !== "frame"; $("#xScaleF").hidden = o.fmt === "svg"; $("#xBgF").hidden = o.fmt === "pdf"; const t = T(), n = t.length; $("#xGo").disabled = !n;
    const z = n ? exporter.sizeOf(t[0], o.fmt === "svg" ? 1 : o.scale) : null, less = o.fmt !== "svg" && t.some(q => exporter.sizeOf(q, o.scale).k < o.scale * .999), miss = t.reduce((s, q) => s + exporter.missing(q), 0);
    $("#xSize").textContent = !n ? "" : n > 1 ? n + (o.fmt === "pdf" ? " ページ" : " ファイル") : `${z.w} × ${z.h} px`;
    $("#xNote").textContent = [!n ? "書き出すフレームを選んでください。" : "", less ? "大きすぎるため、書き出せる上限まで倍率を下げます。" : "", n > 1 && o.fmt !== "pdf" ? "1 つの ZIP にまとめます。" : "", o.fmt === "pdf" ? "1 ページを 1 枚の画像にします。" : "", o.fmt === "svg" ? "書体は埋め込みません。" : "", miss ? `見つからない画像 ${miss} 件は入りません。` : ""].join("");
  }
  $("#xFrames").replaceChildren(...F.map(f => { const l = h(`<label class="chk"><input type="checkbox"${o.frames.has(f.id) ? " checked" : ""}>${esc(f.name || "フレーム")}</label>`); $("input", l).addEventListener("change", e => { e.target.checked ? o.frames.add(f.id) : o.frames.delete(f.id); draw(); }); return l; }));
  $("#xName").value = doc.name; $("#xProg").hidden = true; d.classList.remove("working"); $("#xGo").textContent = "書き出す"; $("#xCancel").textContent = "キャンセル"; $("#xCancel").disabled = false; draw();
  $("#xCancel").onclick = () => { if (run) { run.stop = true; $("#xCancel").textContent = "止めています…"; $("#xCancel").disabled = true; } else d.close(""); };
  $("#xGo").onclick = async () => {
    run = { stop: false }; pref.set("export", { fmt: o.fmt, scale: o.scale, bg: o.bg }); d.classList.add("working"); $("#xGo").disabled = true; $("#xGo").textContent = "処理中…"; $("#xCancel").textContent = "止める"; const slow = setTimeout(() => { $("#xProg").hidden = false; }, 600); let ok = false;
    try { await loadFonts(); clearLayout(); const r = await exporter.run({ ...o, name: $("#xName").value.trim() || doc.name, targets: T() }, f => { $("#xProg i").style.width = f * 100 + "%"; $("#xPct").textContent = `進み具合 ${Math.round(f * 100)}%`; }, () => run.stop); download(r.blob, r.name); ok = r.name; } catch (e) { if (e.message !== "stop") { console.error(e); ok = null; } }
    clearTimeout(slow); run = null; d.classList.remove("working"); if (ok) { d.close("ok"); toast(`${ok} を書き出しました`); } else { $("#xProg").hidden = true; $("#xGo").textContent = "書き出す"; $("#xCancel").textContent = "キャンセル"; $("#xCancel").disabled = false; draw(); if (ok === null) $("#xNote").textContent = "書き出せませんでした（倍率を下げるか、範囲を狭くしてください）。"; }
  };
  showDialog(d);
}

/* ---------- 画面のつなぎ ---------- */
const KEYS = [["道具", [["選択", "V"], ["手のひら", "H"], ["付箋", "N"], ["テキスト", "T"], ["四角／楕円", "R／O"], ["矢印", "A"], ["ペン／消しゴム", "P／E"], ["フレーム", "F"], ["スポイト", "I"], ["ペンの太さ", "[ ／ ]"]]], ["編集", [["取り消し／やり直し", "Ctrl+Z／Ctrl+Shift+Z"], ["コピー・切り取り・貼り付け", "Ctrl+C・X・V"], ["画像としてコピー", "Ctrl+Shift+C"], ["複製", "Ctrl+D／Alt+ドラッグ"], ["すべてを選択", "Ctrl+A"], ["削除", "Delete"], ["ロック", "Ctrl+L"], ["前面へ／背面へ", "Ctrl+]／Ctrl+["], ["最前面へ／最背面へ", "]／["], ["少し／大きく動かす", "矢印／Shift+矢印"], ["文字を入力する", "Enter／ダブルクリック"]]], ["表示", [["拡大・縮小", "ホイール"], ["移動", "Space+ドラッグ"], ["全体／100%／選択範囲", "Shift+1／0／2"], ["集中モード", "M"], ["ショートカット一覧", "?"]]], ["ファイル", [["開く／保存", "Ctrl+O／Ctrl+S"], ["書き出し", "Ctrl+E"]]]];
$("#tKeys").innerHTML = KEYS.map(([t, r]) => `<tr><th colspan="2">${t}</th></tr>` + r.map(([a, b]) => `<tr><td>${a}</td><td>${esc(keyLabel(b))}</td></tr>`).join("")).join(""); $("#hKeys").innerHTML = [["画像を置く", "ドロップ／Ctrl+V"], ["拡大・縮小", "ホイール"], ["移動", "Space+ドラッグ"], ["集中モード", "M"], ["スポイト", "I"], ["取り消し", "Ctrl+Z"], ["書き出し", "Ctrl+E"], ["ショートカット一覧", "?"]].map(([a, b]) => `<tr><td>${a}</td><td>${keyLabel(b)}</td></tr>`).join("");
$$("[data-close]").forEach(b => b.addEventListener("click", () => b.closest("dialog").close("")));
function layoutPanels() {
  const on = NARROW.matches ? pref.get("drawer", false) : pref.get("panel", true); $("#panel").hidden = !on; $("#editor").classList.toggle("nopanel", !on); $("#bPanel").setAttribute("aria-pressed", on); $("#mini").hidden = !pref.get("mini", true); $("#editor").style.setProperty("--pw", clamp(pref.get("panelW", 300), 240, 520) + "px"); render.resize();
}
function syncBar() { $("#bUndo").disabled = !canUndo(); $("#bRedo").disabled = !canRedo(); $("#hello").hidden = !doc || els().length > 0; if (doc) $("#hello").style.setProperty("--hello", autoInk()); }
onChange(k => { if (app.home) return; if (k === "view") $("#bZoom").textContent = Math.round(view.z * 100) + "%"; else syncBar(); });
{ const s = $("#split"); s.addEventListener("pointerdown", e => { const w0 = $("#panel").offsetWidth, x0 = e.clientX; let w = w0; s.setPointerCapture(e.pointerId); s.classList.add("drag"); const mv = ev => { w = clamp(w0 - (ev.clientX - x0), 240, 520); $("#editor").style.setProperty("--pw", w + "px"); }; s.addEventListener("pointermove", mv); s.addEventListener("lostpointercapture", () => { s.classList.remove("drag"); s.removeEventListener("pointermove", mv); pref.set("panelW", w); }, { once: true }); }); }
new ResizeObserver(() => { if (!app.home) render.resize(); }).observe($("#work"));
NARROW.addEventListener("change", () => { layoutPanels(); if (doc) panel.build(); }); matchMedia("(max-width:720px)").addEventListener("change", buildMenus);
const on = (id, f) => $(id).addEventListener("click", f);
on("#hNew", () => cmd.create()); on("#hOpen", () => pickFile($("#fAny"))); on("#brand", goHome); on("#bExport", () => cmd.export()); on("#bUndo", undo); on("#bRedo", redo); on("#bOut", () => cmd.zoomBy(1 / 1.4)); on("#bIn", () => cmd.zoomBy(1.4)); on("#bZoom", cmd.zoom100); on("#bFit", cmd.zoomAll); on("#bFocus", () => cmd.focus(true)); on("#bUnfocus", () => cmd.focus(false)); on("#bPanel", () => cmd.panel()); on("#bClosePanel", () => cmd.panel(false));
$("#editor").addEventListener("pointermove", () => { if (app.focus) cmd.reveal(); });
$("#fImg").addEventListener("change", e => { const f = [...e.target.files]; if (f.length) { const { W, H } = render.size(); input.addImages(f, render.toCanvas(W / 2, H / 2)); } });
$("#fBoard").addEventListener("change", e => { if (e.target.files[0]) cmd.openFile(e.target.files[0]); });
$("#fAny").addEventListener("change", async e => { const f = [...e.target.files], b = f.find(x => /\.ideacanvas$/i.test(x.name)); if (b) return cmd.openFile(b); if (!f.length) return; await cmd.create(); const { W, H } = render.size(); input.addImages(f, render.toCanvas(W / 2, H / 2)); });
{ const n = $("#dname"), set = () => { const v = n.value.trim() || "無題"; n.value = v; if (doc && v !== doc.name) { doc.name = v; title(); emit("name"); } }; n.addEventListener("change", set); n.addEventListener("keydown", e => { if (e.isComposing) return; if (e.key === "Enter") n.blur(); if (e.key === "Escape") { n.value = doc.name; n.blur(); e.stopPropagation(); } }); }

applyTheme(); buildMenus();
{ const m = /^#b=([\w-]+)$/.exec(location.hash); if (m) openId(m[1]); else goHome(); }
