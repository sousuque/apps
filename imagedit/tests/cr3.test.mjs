// CR3 の RAW の展開。中で作った CR3 を読み、元の値に戻るかを確かめる。`node --test imagedit/tests/cr3.test.mjs`
// 実物も調べるときは CR3=(ファイル) を付ける（リポジトリには入れない）
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { makeCr3, encodePlane } from "./cr3file.mjs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"), src = /<script[^>]*id="worker-src"[^>]*>([\s\S]*?)<\/script>/.exec(html)[1];
const box = vm.createContext({ self: { postMessage() { } }, ...Object.fromEntries(["Uint8Array", "Uint16Array", "Uint32Array", "Int32Array", "Float32Array", "DataView", "ArrayBuffer", "Error"].map(k => [k, globalThis[k]])) });
vm.runInContext(src + ";this.X = { readCr3, developCr3, crxPlane, decodeCrx, camOf };", box);
const { readCr3, developCr3, crxPlane, decodeCrx, camOf } = box.X;
const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 64, 0, 96, ...Array(120).fill(0)); // 大きさの見出しだけ
const rnd = seed => () => (seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 2 ** 32;
const buf = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.length), same = (a, b, msg) => assert.ok(a.length === b.length && a.every((v, i) => v === b[i]), msg);

test("1 つの面が、元の値に戻る（なだらか・平ら・急な変化・端の値）", () => {
  const r = rnd(7), pics = {
    "雑音": () => Math.floor(r() * 16384), "平ら": () => 2048, "真ん中で平ら": () => 8192, "ななめ": (x, y) => (x * 37 + y * 53) % 16384, "段": (x, y) => (x < 20 ? 100 : y % 7 < 3 ? 16383 : 0),
    "縞": (x, y) => (Math.floor(x / 11) + y & 1 ? 3000 : 3001), "まばらな点": () => (r() < .02 ? 16383 : 2048), "最小と最大": (x, y) => (x + y & 1 ? 16383 : 0), "長い続き": (x, y) => (y === 30 && x === 70 ? 9000 : 5000)
  };
  for (const [name, f] of Object.entries(pics)) for (const [w, h] of [[97, 41], [2, 2], [3, 9], [300, 4], [1500, 3]]) {
    const v = new Uint16Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) v[y * w + x] = f(x, y);
    const e = encodePlane((x, y) => v[y * w + x] - 8192, w, h), u = new Uint8Array(e.length + 16); u.set(e);
    const out = new Uint16Array(w * h * 4), q = crxPlane(u, 0, e.length, w, h, out, 0, w * 2, 8192);
    assert.ok(q > 0 && e.length - q >= 0 && e.length - q <= 1, `${name} ${w}×${h} 読んだ長さ ${q} / ${e.length}`);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) assert.equal(out[y * w * 2 + x * 2], v[y * w + x], `${name} ${w}×${h} (${x}, ${y})`);
  }
});

const scene = (W, crop) => { const r = rnd(3); const n = Float32Array.from({ length: 4096 }, () => (r() - .5) * 60); return (x, y) => (x < crop[0] || y < crop[1] ? 2048 + ((x * 7 + y * 13) % 5) - 2 : Math.max(0, Math.min(16383, Math.round(2048 + 3000 * (1 + Math.sin(x / 90) * Math.cos(y / 70)) + n[(x * 31 + y * 17) & 4095])))); };
for (const [name, o] of Object.entries({ "タイル 1 枚": {}, "タイル 2 枚": { tile: 128 }, "色の並びが BGGR": { layout: 3 }, "記録の版が新しい": { version: 48, wbAt: 105 }, "知らない版": { version: 99, wbAt: 93 } })) test("CR3 → 現像に渡す値：" + name, () => {
  const W = 256, H = 120, crop = [40, 12, 247, 115], raw = scene(W, crop), b = buf(makeCr3({ W, H, crop, raw, jpeg, ...o })), r = readCr3(b), d = developCr3(b, r);
  assert.deepEqual([r.best.w, r.best.h, d.width, d.height, d.bps, d.known], [96, 64, 208, 104, 14, true]);
  const want = new Uint16Array(208 * 104); for (let y = 0; y < 104; y++) for (let x = 0; x < 208; x++) want[y * 208 + x] = raw(x + 40, y + 12); same(d.cfaData, want, "値");
  assert.deepEqual([...d.cfa], o.layout === 3 ? [2, 1, 1, 0] : [0, 1, 1, 2]); assert.ok(d.black.every(v => Math.abs(v - 2048) < 1), "黒レベル " + d.black);
  assert.deepEqual([...d.wb].map(v => +v.toFixed(4)), [1.9531, 1, 1.5625]); assert.deepEqual([d.info.model, d.info.iso, d.info.focal], ["Canon EOS M50", 400, 35]);
});

test("現像できないものは、理由を出す", () => {
  const W = 64, H = 32, raw = () => 3000, go = o => { const b = buf(makeCr3({ W, H, raw, jpeg, ...o })); return () => developCr3(b, readCr3(b)); };
  assert.throws(go({ W: 256, tile: 128, H: 64, levels: 3, codec: 0x200 }), /タイルの分かれた、新しい記録方式の C-RAW/); assert.throws(go({ levels: 3, codec: 0x300 }), /知らない記録方式の C-RAW/); assert.throws(go({ levels: 3, enc: 3 }), /この形の C-RAW/); assert.throws(go({ enc: 3 }), /この形の RAW/); assert.throws(go({ model: "Canon EOS Z9" }), /色の変換表にない機種/); assert.throws(go({ wb: [0, 0, 0, 0, 0] }), /ホワイトバランス/);
  // 中身が壊れている
  const r = rnd(5), b = makeCr3({ W: 128, H: 64, raw: () => Math.floor(r() * 9000), jpeg }), at = readCr3(buf(b)).raw.off + 400; for (let i = 0; i < 300; i++) b[at + i] = 0;
  assert.throws(() => { const q = buf(b); developCr3(q, readCr3(q)); }, /展開できない/);
  // 途中で切れている
  const cut = buf(b.subarray(0, at + 200)); assert.equal(readCr3(cut).raw, null); assert.throws(() => developCr3(cut, readCr3(cut)), /RAW の入っていない/);
});

test("地域や表記で違う機種の名前", () => {
  for (const [a, b] of [["Canon EOS Kiss M", "Canon EOS M50"], ["Canon EOS R6m2", "Canon EOS R6 Mark II"], ["Canon EOS R5m2", "Canon EOS R5 Mark II"], ["Canon EOS Kiss X10i", "Canon EOS 850D"], ["Canon EOS Rebel SL3", "Canon EOS 250D"]]) assert.ok(camOf(a) && camOf(a) === camOf(b) || JSON.stringify(camOf(a)) === JSON.stringify(camOf(b)) && camOf(a), a);
  assert.equal(camOf("Canon EOS 5D"), null); assert.equal(camOf(undefined), null);
});

test("実物の CR3", { skip: !process.env.CR3 }, () => {
  const f = fs.readFileSync(process.env.CR3), b = buf(f), r = readCr3(b), d = developCr3(b, r), s = [0, 0, 0]; for (let i = 0; i < d.cfaData.length; i += 97) s[d.cfa[(Math.floor(i / d.width) & 1) * 2 + (i % d.width & 1)]]++;
  assert.equal(d.width, r.best.w); assert.equal(d.height, r.best.h); assert.ok(d.black.every(v => v > 100 && v < d.white / 4)); console.log(d.info.model, d.width + "×" + d.height, "黒", d.black.map(v => +v.toFixed(1)), "白", d.white, "WB", d.wb);
});
