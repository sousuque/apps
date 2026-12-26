// node arborant/tests/run.mjs [組の名前…]　… ヘッドレスの Chrome で、マウスとキーで操作して確かめる
// 組は text・edit・arrow・files・mobile。別々のプロセスで並べて動かせる。書き出したものは OUT に残る
import fs from "node:fs"; import path from "node:path"; import { start, wait, OUT } from "./lib.mjs";
const want = process.argv.slice(2), R = { ok: 0, ng: 0 };
const is = (n, v, i) => { if (v) R.ok++; else { R.ng++; console.log(`  NG ${n} ${i === undefined ? "" : JSON.stringify(i)}`.slice(0, 900)); } }, eq = (n, a, b) => is(n, JSON.stringify(a) === JSON.stringify(b), [a, b]);
const EX = "[S [NP 太郎が] [VP [NP 本を] [V 読んだ]]]";
const src = p => p.ev(() => document.querySelector("#src").value), drawn = p => p.until(() => { const a = window.__a; return a.S.lay && !a.S.lay.waits.length && document.querySelector("#busy").hidden; });
const type = async (p, t) => { await p.ev(() => { const s = document.querySelector("#src"); s.focus(); s.select(); }); await p.type(t); await drawn(p); };
/* いま画面に出ている絵を、節の番号ごとの位置で読む */
const pic = p => p.ev(() => [...document.querySelectorAll("#stage .box")].map(b => { const r = b.getBoundingClientRect(), { S, T, L } = __a, n = T.find(S.doc.figs[S.fi].tree, b.dataset.id).node; return [L.nameOf(n), Math.round(r.x), Math.round(r.y), Math.round(r.width)]; }));
const node = (p, t, n = 0) => p.ev((t, n) => { const { S, T } = __a, f = S.doc.figs[S.fi], q = [...T.walk(f.tree)].filter(r => r.node.t === t)[n]; if (!q) return null; const r = document.querySelector(`#stage .box[data-id="${q.node.id}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, t, n);
const saved = p => p.until(() => document.querySelector("#sstate").textContent === "保存済み");
const newDoc = async (B, o) => { const p = await B.open("/arborant/", o); await p.click("#newBtn"); await drawn(p); return p; };
const files = p => p.ev(async () => Promise.all(__made.splice(0).map(async f => ({ name: f.name, size: f.size, b64: btoa(Array.from(new Uint8Array(await f.arrayBuffer()), c => String.fromCharCode(c)).join("")) }))));
const press = (p, label, root = "dialog") => p.ev((l, r) => { const b = [...document.querySelectorAll(r + " button")].find(b => b.textContent.trim() === l && !b.disabled); if (!b) throw new Error("ありません：" + l); b.click(); }, label, root);

const again = async (B, p, what) => { const a = await pic(p), s = await src(p), q = await B.open("/arborant/"); await q.click("#newBtn"); await drawn(q); await type(q, s); await q.ev(() => document.querySelector("#src").blur()); await wait(100); const b = await pic(q); eq(what + "：文字列から同じ図に戻る", b, a); eq("別の画面のエラー", q.errors, []); await q.close(); };
const G = {
  async text(B) {
    const p = await newDoc(B);
    eq("はじめは入力の例", await src(p), EX);
    const nodes = await pic(p); eq("節の数", nodes.map(n => n[0]).sort(), ["NP", "NP", "S", "V", "VP", "太郎が", "本を", "読んだ"].sort());
    await type(p, EX.slice(0, -1)); const e = await p.ev(() => ({ msg: document.querySelector("#err").textContent, shown: !document.querySelector("#err").hidden, bad: [...document.querySelectorAll("#hl .bad")].map(m => m.textContent), inv: document.querySelector("#src").getAttribute("aria-invalid") }));
    is("足りないかっこを知らせる", e.shown && /1 つ足りません/.test(e.msg) && /1 行目の 1 文字目の \[S/.test(e.msg), e); eq("位置に印が付く", e.bad, ["["]); eq("直前の正しい図が残る", (await pic(p)).length, 8); await p.shot("error");
    await press(p, "その場所へ", "#err"); eq("その場所へ飛ぶ", await p.ev(() => [document.querySelector("#src").selectionStart, document.querySelector("#src").selectionEnd]), [0, 1]);
    const [x, y] = await node(p, "VP"); await p.click(x, y); await p.click("#stage"); await p.click(x, y); await p.key("Delete"); eq("誤りのある間は、図の編集で文字列を消さない", await src(p), EX.slice(0, -1));
    await press(p, "終わりに ] を 1 つ補う", "#err"); eq("補うと直る", await src(p), EX); is("誤りの表示が消える", await p.ev(() => document.querySelector("#err").hidden));
    await type(p, "[S [NP 太郎が]\n  [VP 読んだ]]]"); is("余りの位置", /2 行目の 12 文字目の \] が余って/.test(await p.ev(() => document.querySelector("#err").textContent)), await p.ev(() => document.querySelector("#err").textContent));
    await type(p, EX); await p.ev(() => document.querySelector("#src").setSelectionRange(20, 20)); await wait(80); eq("文字列の位置から、図の節が選ばれる", await p.ev(() => [__a.S.lay.nodes.has(__a.S.sel), document.querySelector("#hl mark").textContent]), [true, "本を"]);
    await p.click(...await node(p, "VP")); eq("図の節を選ぶと、文字列の部分が強調される", await p.ev(() => document.querySelector("#hl mark").textContent), "[VP [NP 本を] [V 読んだ]]"); await p.shot("select"); is("選択の枠が、節の大きさに合う", await p.ev(() => { const a = document.querySelector("#mark .n-sel").getBoundingClientRect(), b = document.querySelector(`#stage .box[data-id="${__a.S.sel}"]`).getBoundingClientRect(); return Math.abs(a.width - b.width) < 4; }));
    is("強調の位置が文字と合う", await p.ev(() => { const a = document.querySelector("#hl"), b = document.querySelector("#src"), s = k => { const c = getComputedStyle(k); return [c.font, c.padding, c.lineHeight, k.clientWidth, c.wordBreak, k.scrollHeight].join(); }; return s(a) === s(b) ? true : (console.log(s(a), s(b)), false); }));
    await p.click("#src"); await p.key("Ctrl+A"); await p.type("[X 𠮷野 ɕiɴbɯɴ N_{sg} X^{0} \\[a\\]]"); await drawn(p); eq("書体にない字だけを知らせる", await p.ev(() => document.querySelector("#missing").textContent), "書体にない字：𠮷");
    await p.key("Ctrl+Z"); eq("文字列の欄で元に戻す", await src(p), EX); await p.key("Ctrl+Shift+Z"); is("やり直す", (await src(p)).startsWith("[X 𠮷野"));
    eq("エラーがない", p.errors, []);
  },
  async edit(B) {
    const p = await newDoc(B), at = (t, n) => node(p, t, n), back = w => again(B, p, w);
    await p.click(...await at("NP", 1)); await p.key("Insert"); is("名前の欄が開く", await p.ev(() => document.activeElement.id === "ren")); await p.type("Adj'_{i j}"); await p.key("Enter"); eq("子を足して名前を付ける", await src(p), "[S [NP 太郎が] [VP [NP 本を [\"Adj'_{i j}\"]] [V 読んだ]]]");
    await p.key("Shift+Enter"); await p.type("N^"); await p.key("Enter"); await p.key("Insert"); await p.type("New York"); await p.key("Enter"); is("空白を含む名前", (await src(p)).includes('[N^ ["New York"]]'), await src(p)); await back("足したあと");
    for (let i = 0; i < 3; i++) await p.key("Delete"); await p.click(...await at("NP", 1)); await p.key("T"); eq("三角形", await src(p), "[S [NP 太郎が] [VP [NP^ 本を] [V 読んだ]]]"); is("三角形が出る", await p.ev(() => __a.S.lay.tris.length === 1)); await p.key("T"); eq("もう一度で戻る", await src(p), EX);
    await p.drag(await at("V"), await at("S")); eq("引っぱって、別の節の子にする", await src(p), "[S [NP 太郎が] [V 読んだ] [VP [NP 本を]]]"); await back("動かしたあと"); await p.key("Ctrl+Z"); eq("元に戻す", await src(p), EX);
    const v = await at("V"); await p.drag(await at("NP", 0), [v[0] + 14, v[1]]); eq("節の右端に落とすと、右隣に入る", await src(p), "[S [VP [NP 本を] [V 読んだ] [NP 太郎が]]]"); await p.key("Ctrl+Z");
    await p.dbl(...await at("太郎が")); await p.type("花子が"); await p.key("Enter"); eq("ダブルクリックで名前を変える", await src(p), EX.replace("太郎", "花子")); await p.key("Ctrl+Z");
    await p.click(...await at("NP")); await p.key("Alt+Right"); eq("入れ替え", await src(p), "[S [VP [NP 本を] [V 読んだ]] [NP 太郎が]]"); await p.key("Ctrl+Z");
    await p.click(...await at("V")); for (const l of ["バー", "太字"]) await p.click(`#deco [aria-label=${l}]`); is("バーと太字", (await src(p)).includes("[\\b{V'} 読んだ]"), await src(p)); await back("飾りのあと"); await p.key("Ctrl+Z"); await p.key("Ctrl+Z"); eq("飾りを取り消す", await src(p), EX);
    eq("エラーがない", p.errors, []);
  },
  async arrow(B) {
    const p = await newDoc(B), at = (t, n) => node(p, t, n), back = w => again(B, p, w);
    /* 矢印と痕跡 */
    await p.click(...await at("本を")); await p.key("A"); await p.click(...await at("太郎が")); eq("矢印", await p.ev(() => __a.S.lay.arrows.length), 1); await p.click("#props .arw .chip:nth-child(3)"); eq("添え字", await src(p), "[S [NP 太郎が_i] [VP [NP 本を_i] [V 読んだ]]]"); await p.shot("arrow");
    await p.ev(() => { const s = document.querySelector("#src"); s.focus(); s.setSelectionRange(7, 9); }); await p.type("次郎"); await drawn(p); eq("文字列を直しても矢印が残る", [await p.ev(() => __a.S.lay.arrows.length), await src(p)], [1, "[S [NP 次郎が_i] [VP [NP 本を_i] [V 読んだ]]]"]);
    await type(p, "[CP [DP] [C' C [TP 太郎が [VP [DP 何を] [V 読んだ]]]]]"); await p.click("#stage"); await p.click(...await at("DP", 1)); await p.key("M"); await p.click(...await at("DP", 0)); eq("痕跡を残して移動", await src(p), "[CP [DP_i 何を] [C' C [TP 太郎が [VP [DP t_i] [V 読んだ]]]]]"); eq("矢印も付く", await p.ev(() => __a.S.doc.figs[0].arrows.filter(a => __a.S.lay.arrows.some(b => b.id === a.id)).length), 1); await p.shot("trace"); await p.ev(() => __a.commit(f => { f.arrows = []; })); await back("移動のあと（矢印は文字列に入らないので外して比べる）"); await p.key("Ctrl+Z");
    /* 語釈と見た目 */
    await p.click("#props .acc:nth-child(3) .grp"); await wait(600); await p.fill("#props .glo .tf", "what-ACC"); await p.fill("#props .acc:nth-child(3) textarea", "‘What did Taro read?’"); eq("グロスと訳文", await p.ev(() => __a.S.lay.texts.filter(t => /gloss|trans/.test(t.kind)).map(t => t.kind)), ["gloss", "trans"]);
    await p.click("#props .acc:nth-child(4) .grp"); await wait(600); await press(p, "最下段にそろえる", "#props"); is("葉がそろう", await p.ev(() => { const { S, T } = __a; return new Set(T.words(S.doc.figs[0].tree).map(w => S.lay.nodes.get(w.id).y)).size === 1; })); await p.click('#props [aria-label="背景を選ぶ"] ~ .chip'); eq("透明", await p.ev(() => __a.S.doc.style.bg), null); await p.shot("style");
    await p.ev(() => { const s = document.querySelector('#props input[type=range][aria-label="枝の角度"]'); s.value = 35; s.dispatchEvent(new Event("input")); s.dispatchEvent(new Event("change")); }); eq("枝の角度", await p.ev(() => __a.S.lay.st.angle), 35);
    /* 文字列の飾りと、写す・貼る */
    await type(p, "[S a]"); await p.ev(() => document.querySelector("#src").setSelectionRange(3, 4)); await p.click("#deco [aria-label=斜体]"); eq("文字列の欄の飾り", await src(p), "[S \\i{a}]"); eq("エラーがない", p.errors, []);
  },
  async files(B) {
    const p = await newDoc(B); await p.click("#menus .mb:nth-child(3)"); await p.ev(() => { document.querySelectorAll(".menu .mi")[2].click(); }); await wait(100); await p.ev(() => document.querySelector(".submenu .mi:nth-child(2)").click()); await drawn(p); eq("ひな形が図として増える", await p.ev(() => [__a.S.doc.figs.length, __a.S.fi, __a.S.lay.arrows.length]), [2, 1, 1]);
    await type(p, "[TP [DP_i^ 赤い本を] [T' [\\i{v}P [DP_{sg} ɕiɴbɯɴ] [V^{0} t͡ʃɯː]] [T ∅]]]"); await p.click("#props .acc:nth-child(5) .grp"); await wait(600); await p.click("#props .acc:nth-child(5) .chk input"); await press(p, "並べて見る", "#figs"); eq("番号を付けて並べる", await p.ev(() => __a.S.parts.map(q => q.l.texts.find(t => t.kind === "number")?.s.runs.map(r => r.s).join(""))), ["(1)", "(2)"]); await wait(200); await p.shot("all");
    await p.fill("#dname", "確認/作品"); await p.click("#exp"); const ready = () => p.until(() => !document.querySelector("dialog .btn.pri").disabled), got = [];
    await p.until(() => document.querySelector("dialog")); await ready();
    for (const [f, o] of [["SVG", "文字のまま"], ["SVG", "輪郭に変える"], ["PNG", "2 倍"], ["PDF"], ["LaTeX", "文書全体"], ["文字列"]]) {
      if (!await p.ev(() => !!document.querySelector("dialog"))) { await p.click("#exp"); await p.until(() => document.querySelector("dialog")); }
      await press(p, f); await press(p, "すべての図"); if (o) await press(p, o); await wait(80); await ready(); if (f === "PDF" || f === "LaTeX") await p.shot("export-" + f); await press(p, "保存"); const [q] = await files(p); got.push(q); await p.until(() => !document.querySelector("dialog")); if (q) fs.writeFileSync(path.join(OUT, "ui-" + f + (o === "文字のまま" ? "-text" : "") + path.extname(q.name)), Buffer.from(q.b64, "base64"));
    }
    eq("書き出しの名前", got.map(g => g?.name), ["確認_作品.svg", "確認_作品.svg", "確認_作品.png", "確認_作品.pdf", "確認_作品.tex", "確認_作品.txt"]); is("中身がある", got.every(g => g?.size > 60), got.map(g => g?.size));
    is("PNG の印", Buffer.from(got[2].b64, "base64").subarray(1, 4).toString() === "PNG"); is("PDF の印", Buffer.from(got[3].b64, "base64").subarray(0, 5).toString() === "%PDF-"); is("SVG に外部参照がない", !/href|url\(|@import/.test(Buffer.from(got[0].b64, "base64").toString()));
    const before = await p.ev(() => JSON.stringify(__a.S.doc)); await saved(p); await p.click("#menus .mb:nth-child(1)"); await p.ev(() => [...document.querySelectorAll(".menu .mi")].find(m => m.textContent.startsWith("作業用ファイルに")).click()); const [w] = await files(p); eq("作業用ファイル", w.name, "確認_作品.arborant");
    await p.goto("/arborant/"); await p.until(() => document.querySelector(".rc .th[src]")); await p.shot("recent"); await p.click(".rc .nm"); await drawn(p); eq("閉じて開き直しても同じ", await p.ev(() => JSON.stringify(__a.S.doc)), before); await p.click("#brand"); await p.until(() => !document.body.classList.contains("editing"));
    await press(p, "削除", "#recent"); await press(p, "削除する"); await p.until(() => !document.querySelector(".rc")); await p.ev(b => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], "a.arborant")); dispatchEvent(new DragEvent("drop", { dataTransfer: d, bubbles: true, cancelable: true })); }, w.b64); await drawn(p); eq("作業用ファイルから戻せる", await p.ev(() => { const { updated, ...d } = __a.S.doc; return JSON.stringify(d); }), (({ updated, ...d }) => JSON.stringify(d))(JSON.parse(before))); await saved(p);
    const q = await B.open("/arborant/"); await q.until(() => document.querySelector(".rc")); await q.click(".rc .nm"); await q.until(() => window.AppKeep.away === true); is("別のタブでは編集を止める", true); await q.close();
    eq("外への通信がない", await p.ev(() => performance.getEntriesByType("resource").map(r => new URL(r.name).host).filter(h => h !== location.host && !/^fonts\.(googleapis|gstatic)\.com$/.test(h))), []); eq("エラーがない", p.errors.filter(e => !/fonts\.g/.test(e)), []);
  },
  async mobile(B) {
    const p = await newDoc(B, { width: 390, height: 780, mobile: true }); const r = await p.ev(() => Object.fromEntries(["#lp", "#obar", "#work", "#src"].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return [s, [b.x, b.y, b.right, b.bottom].map(Math.round)]; })));
    is("文字列が上、図が下", r["#lp"][3] <= r["#work"][1] && r["#work"][3] - r["#work"][1] > 200 && r["#work"][2] <= 390, r); eq("横にはみ出さない", await p.ev(() => document.documentElement.scrollWidth <= innerWidth), true); await p.shot("mobile");
    await p.tap(await node(p, "VP")); eq("指で選ぶ", await p.ev(() => document.querySelector("#hl mark")?.textContent), "[VP [NP 本を] [V 読んだ]]"); await p.slide(await node(p, "V"), await node(p, "S")); eq("指で動かす", await src(p), "[S [NP 太郎が] [V 読んだ] [VP [NP 本を]]]");
    await p.ev(() => document.querySelector("#obar .only-m").click()); await wait(500); is("設定が開く", await p.ev(() => { const b = document.querySelector("#rp").getBoundingClientRect(); return b.right <= innerWidth + 1 && b.x >= 0; })); await p.shot("mobile-props"); eq("エラーがない", p.errors, []);
  },
};
const B = await start(); try { for (const [k, f] of Object.entries(G)) { if (want.length && !want.includes(k)) continue; const t = Date.now(); { const c = await B.open("/blank"); await c.send("Storage.clearDataForOrigin", { origin: B.url, storageTypes: "all" }); await c.close(); } try { await f(B); } catch (e) { is(k + "：最後まで動く", false, String(e.stack || e).slice(0, 700)); } console.log(`■ ${k}（${((Date.now() - t) / 1000).toFixed(1)} 秒）`); } } finally { await B.stop(); }
console.log(`${R.ok} 件が通り、${R.ng} 件が違いました`); process.exit(R.ng ? 1 : 0);
