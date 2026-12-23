/* 開発用の確認。ブラウザの開発者ツールで、作品を開いた状態で次を実行する
     await import("/tests/check.js").then(m => m.run())
   新しい作品を作って確かめ、最後に消す。今ある作品には触らない */
const W = (0, eval)("this"), g = n => (0, eval)(n);
export async function run() {
  const out = [], ok = (n, v, info = "") => out.push([v ? "○" : "×", n, info].join(" ").trim()), near = (a, b, t = 1) => Math.abs(a - b) <= t, wait = ms => new Promise(r => setTimeout(r, ms));
  const { cmd, input, exporter, assets, store, render, pack, undo, redo, commit, patch, select, addEls, base, bounds, arrowGeo, fitText, cleanEls, removeEls, layout, calc, wrap, hexRgb, newFrame, align, distribute, gridArrange, pack2, sameSize, order, childrenOf, saver, goHome, openId } = Object.fromEntries("cmd,input,exporter,assets,store,render,pack,undo,redo,commit,patch,select,addEls,base,bounds,arrowGeo,fitText,cleanEls,removeEls,layout,calc,wrap,hexRgb,newFrame,align,distribute,gridArrange,pack2,sameSize,order,childrenOf,saver,goHome,openId".split(",").map(n => [n, g(n)]));
  const doc = () => g("doc"), els = () => doc().els, by = id => els().find(e => e.id === id);
  const T = { text: "", color: "#16181d", fs: 18, bold: false, align: "left", font: "sans" };
  await cmd.create("自動の確認"); const boardId = doc().id;

  /* 計算 */
  ok("四則計算と全角", calc("１０８０/2") === 540 && calc("(1+2)*3") === 9 && calc("abc") === null);
  const w10 = s => [...s].length * 10; ok("行頭に句読点を置かない", wrap("あいうえお、かき", 50, w10).every(l => !/^、/.test(l)), JSON.stringify(wrap("あいうえお、かき", 50, w10)));
  ok("英単語の途中で折らない", JSON.stringify(wrap("hello world", 60, w10)) === '["hello","world"]'); ok("長い単語は折る", wrap("abcdefghij", 40, w10).length === 3);

  /* 画像 */
  const mk = (w, h, type, name, c1 = "#336699") => new Promise(r => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.fillStyle = c1; x.fillRect(0, 0, w, h); x.fillStyle = "#ff0000"; x.fillRect(0, 0, w / 2, h / 2); c.toBlob(b => r(new File([b], name, { type })), type); });
  const F = [await mk(1600, 1000, "image/png", "a.png"), await mk(800, 1200, "image/png", "b.png", "#228844"), await mk(3000, 2000, "image/webp", "c.webp"), new File(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="100" height="50" fill="#00aa00"/></svg>'], "d.svg", { type: "image/svg+xml" })];
  await input.addImages(F, { x: 0, y: 0 }); const I = els().slice(); ok("画像 4 枚を読み込む", I.length === 4); ok("高さがそろう", I.every(e => near(e.h, I[0].h, .01))); ok("重ならない", I.every((a, i) => I.every((b, j) => i >= j || a.x + a.w <= b.x + .01 || b.x + b.w <= a.x + .01 || a.y + a.h <= b.y + .01 || b.y + b.h <= a.y + .01)));
  ok("SVG の比率", near(I[3].w / I[3].h, 2, .01)); await input.addImages([F[0]], { x: 5000, y: 0 }); ok("同じ画像は 1 つだけ持つ", els()[4].asset === I[0].asset); undo();
  const px = async (e, u, v) => { const c = await exporter.raster({ rect: { x: e.x, y: e.y, w: e.w, h: e.h }, list: [by(e.id)] }, 1, false), d = c.getContext("2d").getImageData(Math.floor(c.width * u), Math.floor(c.height * v), 1, 1).data; return [...d]; };
  let p = await px(I[0], .75, .75); ok("色が元の画像と同じ", p[0] === 0x33 && p[1] === 0x66 && p[2] === 0x99, p.join()); select([I[0].id]); patch([I[0].id], { fx: true }); p = await px(I[0], .75, .25); ok("左右反転", p[0] === 255 && p[1] === 0, p.join());
  patch([I[0].id], { fx: false, gray: true }); p = await px(I[0], .75, .75); ok("グレースケール", near(p[0], p[1]) && near(p[1], p[2]) && near(p[0], .2126 * 51 + .7152 * 102 + .0722 * 153, 2), p.join());
  patch([I[0].id], { gray: false, bri: 50 }); p = await px(I[0], .75, .75); ok("明るさ +50", near(p[0], 77, 2) && near(p[1], 153, 2), p.join()); patch([I[0].id], { bri: 0, con: -100 }); p = await px(I[0], .75, .75); ok("コントラスト -100", near(p[0], 128, 2) && near(p[2], 128, 2), p.join());
  g("resetImages")(); ok("リセット", by(I[0].id).con === 0 && by(I[0].id).fx === false);

  /* 並べる */
  const ids = I.map(e => e.id); select(ids); gridArrange(); pack2(); { const B = ids.map(by), rows = [...new Set(B.map(e => Math.round(e.y)))], R = rows.map(y => Math.max(...B.filter(e => Math.round(e.y) === y).map(e => e.x + e.w))); ok("敷き詰めると右端がそろう", R.every(r => near(r, R[0], .5)), rows.length + " 行"); ok("比率は変わらない", B.every((e, i) => near(e.w / e.h, I[i].w / I[i].h, .001))); }
  sameSize("w"); ok("幅がそろう", ids.map(by).every(e => near(e.w, by(ids[0]).w, .01))); align("left"); ok("左がそろう", ids.map(by).every(e => near(e.x, by(ids[0]).x, .01))); distribute("y");
  { const o = els().map(e => e.id); select([ids[0]]); order("front"); ok("最前面へ", els()[els().length - 1].id === ids[0]); undo(); ok("取り消しで順が戻る", els().map(e => e.id).join() === o.join()); }

  /* 矢印 */
  const A = { ...base("shape", 2000, 0, 200, 100), ...T, kind: "ellipse", fill: "none", stroke: "#16181d", sw: 2, dash: false, text: "起点" }, B = { ...base("note", 2600, 300, 200, 200), ...T, fill: "#f4dd8c", text: "付箋の文字\nふたつめ" }, AR = { ...base("arrow", 0, 0, 1, 1), ...T, fs: 14, a: { id: A.id }, b: { id: B.id, side: "w" }, stroke: "#16181d", sw: 2, dash: true, route: "straight", ha: false, hb: true, text: "はい" };
  addEls([A, B, AR], "図"); let G = arrowGeo(by(AR.id)); ok("辺に固定した端", near(G.p1.x, 2600, .01) && near(G.p1.y, 400, .01)); { const q = G.p0, d = ((q.x - 2100) / 100) ** 2 + ((q.y - 50) / 50) ** 2; ok("楕円の輪郭の上に端がある", near(d, 1, .02), d.toFixed(3)); }
  patch([B.id], { x: 3000, rot: 90 }); G = arrowGeo(by(AR.id)); ok("動かして回した要素についてくる", near(G.p1.x, 3100, .01) && near(G.p1.y, 300, .01), JSON.stringify(G.p1)); commit("回転");
  for (const r of ["elbow", "curve"]) { let bad = 0; for (let a = 0; a < 360; a += 15) { patch([B.id], { rot: 0, x: 2100 + 500 * Math.cos(a) - 100, y: 50 + 500 * Math.sin(a) - 100 }); for (const s of [undefined, "n", "e", "s", "w"]) { patch([AR.id], { route: r, b: s ? { id: B.id, side: s } : { id: B.id } }); const q = arrowGeo(by(AR.id)); if (q.pts.some(z => !isFinite(z.x + z.y)) || r === "elbow" && q.pts.some((z, i, l) => i && Math.abs(z.x - l[i - 1].x) > .01 && Math.abs(z.y - l[i - 1].y) > .01)) bad++; } } ok(r + " の形が崩れない", !bad, bad + " 件"); }
  g("revert")(); const end0 = arrowGeo(by(AR.id)).p1; removeEls([B.id]); ok("相手を消すと端がその場に残る", by(AR.id) && near(by(AR.id).b.x, end0.x, .01)); g("revert")(); ok("戻すとつながりも戻る", by(AR.id).b.id === B.id);

  /* フレームと文字 */
  const f = newFrame({ x: 1900, y: -100, w: 1500, h: 800 }); addEls([f], "フレーム"); ok("フレームの中身", childrenOf(by(f.id)).length === 3, childrenOf(by(f.id)).map(e => e.type).join()); ok("フレームは一番後ろ", els()[0].id === f.id);
  const t = fitText({ ...base("text", 0, 3000, 10, 10), ...T, text: "一行の文字", auto: true }); ok("文字の箱が合う", near(t.w, layout(t).w, .01) && near(t.h, 27, .01)); const n2 = fitText({ ...B, text: "長い文章を入れる。".repeat(40) }); ok("付箋が下に伸びる", n2.h > 300 && near(n2.y, B.y, .01));

  /* 履歴 */
  const S = JSON.stringify(els()); let n = 0; while (g("canUndo")()) { undo(); n++; } ok("すべて取り消すと空になる", els().length === 0, n + " 回"); while (g("canRedo")()) redo(); ok("すべてやり直すと元どおり", JSON.stringify(els()) === S);

  /* 保存と開き直し */
  await saver.write(true); assets.clear(); await goHome(); await openId(boardId); ok("端末から開き直しても同じ", JSON.stringify(els()) === S); p = await px(by(ids[1]), .75, .75); ok("画像も戻る", p[0] === 0x22 && p[1] === 0x88, p.join());
  const file = await exporter.boardFile(); const rb = await exporter.readBoard(new File([file], "x.ideacanvas")); ok("作品ファイルの往復", rb.lost === 0 && rb.board.els.length === els().length && rb.board.name === "自動の確認", (file.size / 1e3 | 0) + " KB");
  let threw = false; try { await exporter.readBoard(new File(["壊れた"], "x.ideacanvas")); } catch (e) { threw = true; } ok("壊れたファイルを断る", threw);
  const cl = cleanEls([{ type: "shape", x: "1", w: NaN, fill: 'red" onload="x', id: "q" }, { type: "evil" }, null, { type: "arrow", a: { id: "nai" }, b: {} }, { type: "shape", id: "q" }]); ok("おかしな値を直す", cl.length === 3 && cl[0].fill === "none" && cl[0].x === 0 && !cl[1].a.id && new Set(cl.map(e => e.id)).size === 3);

  /* 書き出し */
  const run = (o) => exporter.run({ scale: 1, bg: true, name: "書き出し", ...o }, () => { }, () => false), all = exporter.targets("all"); const png = await run({ fmt: "png", targets: all, scale: 2 }), im = await createImageBitmap(png.blob), sz = exporter.sizeOf(all[0], 2); ok("PNG の大きさ", im.width === sz.w && im.height === sz.h, `${im.width}×${im.height}`);
  const svg = await run({ fmt: "svg", targets: all }), st = await svg.blob.text(), xd = new DOMParser().parseFromString(st, "image/svg+xml"); ok("SVG が正しい XML", !xd.querySelector("parsererror") && xd.querySelectorAll("use").length === 4 && st.includes("付箋の文字"), (svg.blob.size / 1e3 | 0) + " KB");
  { const u = URL.createObjectURL(svg.blob), i = new Image(); await new Promise((r, j) => { i.onload = r; i.onerror = j; i.src = u; }); const c = document.createElement("canvas"), c2 = await exporter.raster(all[0], 1, true); c.width = c2.width; c.height = c2.height; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); const a = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, b = c2.getContext("2d").getImageData(0, 0, c.width, c.height).data; let d = 0; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 60) d++; ok("SVG と PNG の見た目が同じ", d / (a.length / 4) < .005, (d / (a.length / 4) * 100).toFixed(3) + "% が違う"); URL.revokeObjectURL(u); }
  const fr = exporter.targets("frame", [f.id]); const pdf = await run({ fmt: "pdf", targets: [...fr, ...all] }), ps = new TextDecoder("latin1").decode(await pdf.blob.arrayBuffer()); { const x = +/startxref\n(\d+)/.exec(ps)[1], offs = [...ps.slice(x).matchAll(/(\d{10}) 00000 n/g)].map(m => +m[1]); ok("PDF の番地が正しい", ps.startsWith("xref", x) && offs.every((o, i) => ps.startsWith(i + 1 + " 0 obj", o)) && /\/Count 2/.test(ps)); }
  const zip = await run({ fmt: "png", targets: [...fr, ...fr] }), zf = await pack.unzip(zip.blob); ok("複数は ZIP にまとまり、名前が重ならない", zip.name.endsWith(".zip") && zf.size === 2, [...zf.keys()].join());
  const big = exporter.sizeOf({ rect: { w: 30000, h: 20000 } }, 4); ok("大きすぎるときは上限に収める", big.w <= 16384 && big.w * big.h <= 1.21e8, `${big.w}×${big.h}`);

  await goHome(); await store.delBoard(boardId); out.push(`${out.filter(s => s[0] === "×").length} 件の失敗 / ${out.length} 件`); return out;
}
