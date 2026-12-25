// CR3 を画面で開いたときの動き。ヘッドレスの Chrome で確かめる。`node imagedit/tests/cr3.browser.mjs`
import { start, wait } from "../../moviedit/tests/lib.mjs";
import { makeCr3 } from "./cr3file.mjs";
let ok = 0, ng = 0;
const is = (name, v, got) => { v ? ok++ : ng++; if (!v || process.env.V) console.log(v ? "  ok" : "  NG", name, v ? "" : JSON.stringify(got)); }, eq = (name, a, b) => is(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b });
const B = await start(); setTimeout(() => { console.log("時間切れ"); process.exit(1); }, 80000).unref();
try {
  const p = await B.open("/imagedit/", { width: 1280, height: 860 }); await wait(700);
  // 左が赤、右が青、上に明るい帯。JPEG は同じ絵を緑がからせて、どちらを開いたか分かるようにする
  const jpeg = Buffer.from(await p.ev(async () => { const c = new OffscreenCanvas(320, 208), x = c.getContext("2d"); for (const [k, a, b, w, h] of [["#a04a40", 0, 0, 160, 208], ["#4060a0", 160, 0, 160, 208], ["#20c040", 0, 0, 320, 30]]) { x.fillStyle = k; x.fillRect(a, b, w, h); } const u = new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality: .95 })).arrayBuffer()); let s = ""; for (const v of u) s += String.fromCharCode(v); return btoa(s); }), "base64");
  const raw = (x, y) => { if (x < 40 || y < 12) return 2048; const i = x - 40, j = y - 12, c = (y & 1) * 2 + (x & 1), v = j < 30 ? [2600, 2600, 2600, 2600] : i < 160 ? [2600, 900, 900, 500] : [500, 1100, 1100, 2400]; return 2048 + v[c] + (x * 7 + y * 3) % 9; };
  const make = o => Buffer.from(makeCr3({ W: 360, H: 220, tile: 180, crop: [40, 12, 359, 219], raw, jpeg, ...o })).toString("base64");
  await p.ev(() => { window.mk = (b, name, t = 1) => new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], name, { lastModified: t }); window.px = async (x, y) => { for (let i = 0; i < 80 && (renderQueued || !POOL.prev); i++) await new Promise(r => setTimeout(r, 25)); const t = await createImageBitmap(await makeThumb()), c = new OffscreenCanvas(t.width, t.height), k = c.getContext("2d"); k.drawImage(t, 0, 0); return [...k.getImageData(Math.round(x * t.width), Math.round(y * t.height), 1, 1).data].slice(0, 3); }; window.done = async (f, n = 200) => { for (let i = 0; i < n && !f(); i++) await new Promise(r => setTimeout(r, 25)); return f(); }; });
  const a = make({});
  // 開く
  await p.ev(b => openFile(mk(b, "a.cr3")), a); eq("RAW から開く", await p.ev(() => [S.kind, S.cr3, S.W, S.H, $("#cr3Now").textContent, $("#cr3Btn").textContent, P.sharp.amount, P.nr.color]), ["raw", "raw", 320, 208, "RAW から現像", "カメラの JPEG にする", 40, 25]);
  let l = await p.ev(() => px(.25, .6)), r = await p.ev(() => px(.75, .6)); is("左が赤、右が青", l[0] > l[2] + 40 && r[2] > r[0] + 40, [l, r]);
  is("上の帯は、RAW では白", await p.ev(() => px(.5, .06)).then(v => Math.max(...v) - Math.min(...v) < 70 && v[1] < v[0] + 45), await p.ev(() => px(.5, .06)));
  // 補正して、切り替える
  await p.ev(async () => { P.exposure = .5; commit("露光量"); P.contrast = 20; commit("コントラスト"); await saveNow(); }); await p.click("#cr3Btn"); await p.ev(() => done(() => S.cr3 === "jpeg" && hist.length === 3));
  eq("JPEG に切り替わり、補正は残り、シャープは JPEG のはじめの値になる", await p.ev(() => [S.kind, S.cr3, P.exposure, P.contrast, P.sharp.amount, P.nr.color, hist.length, hi]), ["rgb", "jpeg", .5, 20, 0, 0, 3, 2]); const g = await p.ev(() => px(.5, .06)); is("上の帯は、JPEG では緑", g[1] > g[0] + 60, g);
  await p.click("#cr3Btn"); await p.ev(() => done(() => S.cr3 === "raw" && hist.length === 3)); await p.ev(async () => { P.sharp.amount = 77; commit("シャープ"); await saveNow(); }); eq("RAW に戻る", await p.ev(() => [P.sharp.amount, P.nr.color, P.exposure]), [77, 25, .5]);
  await p.click("#cr3Btn"); await p.ev(() => done(() => S.cr3 === "jpeg" && hist.length === 4)); eq("自分で変えたシャープは、切り替えても残る", await p.ev(() => P.sharp.amount), 77);
  // コピーも同じほうを使う
  await p.ev(() => openCopy(S.file, S.name, { hi: 1, hist: [{ label: "読み込み", p: clone(DEF) }, { label: "コピーを作成", p: clone(P) }] })); eq("コピーは、同じ JPEG から", await p.ev(() => [S.cr3, S.name, S.key.startsWith("cp:")]), ["jpeg", "a コピー.cr3", true]);
  await p.click("#cr3Btn"); await p.ev(() => done(() => S.cr3 === "raw")); await wait(150); eq("コピーで切り替えても、コピーのまま", await p.ev(() => [S.name, P.exposure, S.key.startsWith("cp:")]), ["a コピー.cr3", .5, true]);
  // 開き直す
  await p.goto("/imagedit/"); await wait(700); await p.ev(b => { window.mk = (b, name, t = 1) => new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], name, { lastModified: t }); window.done = async (f, n = 200) => { for (let i = 0; i < n && !f(); i++) await new Promise(r => setTimeout(r, 25)); return f(); }; });
  await p.ev(b => openFile(mk(b, "a.cr3")), a); eq("開き直しても、選んだほうと補正が残る", await p.ev(() => [S.cr3, P.exposure, P.sharp.amount]), ["raw", .5, 77]);
  // 前の版で JPEG から補正した写真（どちらを使うかの記録がない）
  await p.ev(async b => { const f = mk(b, "old.cr3", 5), d = defaults("rgb"); await idbPut("edits", fileKey(f), { name: "old.cr3", t: 1, hi: 1, hist: [{ label: "読み込み", p: d }, { label: "露光量", p: { ...d, exposure: 1 } }] }); await openFile(f); }, a); eq("前の版で補正した写真は、JPEG のまま開く", await p.ev(() => [S.kind, S.cr3, P.exposure, P.sharp.amount]), ["rgb", "jpeg", 1, 0]);
  eq("前の版で開いただけの写真は、RAW から", await p.ev(async b => { const f = mk(b, "seen.cr3", 6), d = defaults("rgb"); await idbPut("edits", fileKey(f), { name: "seen.cr3", t: 1, hi: 0, hist: [{ label: "読み込み", p: d }] }); await openFile(f); return [S.cr3, P.sharp.amount]; }, a), ["raw", 40]);
  // 現像できないもの
  await p.ev(b => openFile(mk(b, "c.cr3")), make({ levels: 3, codec: 0x300 })); eq("対応していない記録方式の C-RAW は、理由を出して JPEG", await p.ev(() => [S.kind, S.cr3, $("#cr3Now").textContent, $("#cr3Btn").hidden]), ["rgb", "jpeg", "知らない記録方式の C-RAW のため、カメラの JPEG", true]);
  // 縦の写真
  await p.ev(b => openFile(mk(b, "v.cr3")), make({ orientation: 6 })); eq("縦の写真は、RAW でも縦", await p.ev(() => { const o = outInfo(P.geo); return [S.cr3, o.w, o.h]; }), ["raw", 208, 320]);
  // CR3 でない写真
  await p.ev(b => openFile(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], "x.jpg", { type: "image/jpeg", lastModified: 1 })), jpeg.toString("base64")); eq("ふつうの JPEG には、切り替えを出さない", await p.ev(() => [S.kind, $("#cr3Row").hidden]), ["rgb", true]);
  // まとめて書き出し
  const out = await p.ev(async b => { __made.length = 0; Object.assign(EX, { fmt: "png", size: "0", cancel: false }); B.files = [{ file: mk(b, "b1.cr3", 9), name: "b1.cr3" }]; B.mode = "each"; B.out = "each"; await runBatch(); const f = __made[0], i = await createImageBitmap(f), c = new OffscreenCanvas(i.width, i.height), k = c.getContext("2d"); k.drawImage(i, 0, 0); return [f.name, i.width, i.height, ...k.getImageData(160, 12, 1, 1).data]; }, a); is("まとめて書き出しも、RAW から", out[0] === "b1_edit.png" && out[1] === 320 && out[2] === 208 && out[4] < out[3] + 45, out);
  eq("エラーが出ない", p.errors, []); await p.close();
} catch (e) { ng++; console.log("  NG 最後まで動く", String(e.stack || e).slice(0, 900)); } finally { await Promise.race([B.stop(), wait(6000)]); }
console.log(`${ok} 件が通り、${ng} 件が違いました`); process.exit(ng ? 1 : 0);
