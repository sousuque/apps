// テスト用の CR2 と PEF を作る（どちらも、カメラと同じ可逆の圧縮）。raw(x, y) はセンサーの値（0〜16383、RGGB）
const te = new TextEncoder(), LEN = [2, 3, 3, 3, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 11];   // 差の桁数 0〜14 に使う、符号の長さ
const CODE = (() => { let c = 0; return LEN.map((l, i) => { const v = c; c = (c + 1) << (LEN[i + 1] || l) - l; return v; }); })();
function writer() {
  const out = []; let acc = 0, n = 0; const bits = (v, c) => { for (let i = c - 1; i >= 0; i--) { acc = acc << 1 | v >> i & 1; if (++n === 8) { out.push(acc); acc = n = 0; } } };
  return { diff(d) { const c = 32 - Math.clz32(Math.abs(d)); bits(CODE[c], LEN[c]); if (c) bits(d < 0 ? d + (1 << c) - 1 : d, c); }, end() { while (n) bits(1, 1); return out; } };
}
/* リトルエンディアンの TIFF。dirs は { 名前: [[番号, 型, 値の並び・文字・{ ref: 名前 }]] }、chain は続けて並ぶ IFD、blobs は { 名前: バイト列 }。
   { ref } は、その名前の IFD かデータの場所。type 7 の { ref, size } は、そこを指す中身 */
function tiff(head, dirs, chain, blobs, rel = {}) {
  const SZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 }, u8 = [...head], pos = {}, put = [], at = v => pos[v.ref];
  const le = (v, n) => Array.from({ length: n }, (_, i) => Math.floor(v / 256 ** i) % 256), align = () => { while (u8.length & 1) u8.push(0); };
  for (const [name, b] of Object.entries(blobs)) { align(); pos[name] = u8.length; for (const v of b) u8.push(v); }
  for (const [name, ents] of Object.entries(dirs)) {
    align(); if (rel[name]) { pos[name] = u8.length; u8.push(...te.encode(rel[name])); } const base = rel[name] ? pos[name] : 0; if (!rel[name]) pos[name] = u8.length;
    const start = u8.length; for (let i = 0; i < 2 + ents.length * 12 + 4; i++) u8.push(0);
    put.push(() => { const i = chain.indexOf(name), next = i >= 0 && chain[i + 1] ? pos[chain[i + 1]] : 0; le(ents.length, 2).forEach((v, j) => { u8[start + j] = v; }); le(next, 4).forEach((v, j) => { u8[start + 2 + ents.length * 12 + j] = v; }); });
    ents.forEach(([tag, type, val], i) => {
      const e = start + 2 + i * 12, set = (o, v, n) => le(v, n).forEach((q, j) => { u8[o + j] = q; });
      set(e, tag, 2); set(e + 2, type, 2);
      if (val.ref) { put.push(() => { set(e + 4, val.size || 1, 4); set(e + 8, at(val) - base, 4); }); return; }
      const v = typeof val === 'string' ? [...te.encode(val), 0] : val, d = v.flatMap(x => (type === 5 ? [...le(x[0], 4), ...le(x[1], 4)] : le(x, SZ[type]))); set(e + 4, v.length, 4);
      if (d.length <= 4) d.forEach((q, j) => { u8[e + 8 + j] = q; }); else { align(); set(e + 8, u8.length - base, 4); u8.push(...d); }
    });
  }
  for (const f of put) f(); return { u8, pos, le };
}
const exif = more => [[0x829a, 5, [[1, 100]]], [0x829d, 5, [[56, 10]]], [0x8827, 3, [400]], [0x9003, 2, '2026:12:25 10:00:00'], [0x920a, 5, [[35, 1]]], ...more];

// slices は [枚数, 幅, 最後の幅]。crop は [左, 上, 右, 下]
export function makeCr2({ W, H, raw, crop, model = 'Canon EOS 6D', slices = [1, W / 2, W / 2], wb = [2000, 1024, 1024, 1600] }) {
  const flat = []; for (let i = 0; i <= slices[0]; i++) for (let y = 0; y < H; y++) for (let x = i * slices[1], e = x + (i < slices[0] ? slices[1] : slices[2]); x < e; x++) flat.push(raw(x, y));
  const b = writer(), top = [8192, 8192]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = flat[y * W + x], c = x & 1; b.diff(v - (x < 2 ? top[c] : flat[y * W + x - 2])); if (x < 2) top[c] = v; }
  const counts = Array.from({ length: 16 }, (_, i) => LEN.filter(l => l === i + 1).length), be2 = v => [v >> 8, v & 255];
  const jpg = [0xff, 0xd8, 0xff, 0xc4, ...be2(19 + LEN.length), 0, ...counts, ...LEN.map((_, i) => i), 0xff, 0xc3, ...be2(14), 14, ...be2(H), ...be2(W / 2), 2, 1, 0x11, 0, 2, 0x11, 0, 0xff, 0xda, ...be2(10), 2, 1, 0, 2, 0, 1, 0, 0, ...b.end().flatMap(v => (v === 255 ? [255, 0] : [v])), 0xff, 0xd9];
  const color = Array(1313).fill(0); wb.forEach((v, i) => { color[63 + i] = v; });
  const { u8, pos, le } = tiff([0x49, 0x49, 42, 0, 0, 0, 0, 0, 0x43, 0x52, 2, 0, 0, 0, 0, 0], {
    i0: [[0x10f, 2, 'Canon'], [0x110, 2, model], [0x112, 3, [1]], [0x8769, 4, { ref: 'ex' }]], i1: [[0x103, 3, [6]]], i2: [[0x103, 3, [6]]], i3: [[0x103, 3, [6]], [0x111, 4, { ref: 'jpg' }], [0x117, 4, [jpg.length]], [0xc640, 3, slices]],
    ex: exif([[0x927c, 7, { ref: 'mn', size: 4000 }]]), mn: [[0xe0, 3, [34, W, H, 1, 1, ...crop, 0, 0, 0, 0, 0, 0, 0, 0]], [0x4001, 3, color]]
  }, ['i0', 'i1', 'i2', 'i3'], { jpg });
  le(pos.i0, 4).forEach((v, i) => { u8[4 + i] = v; }); return Uint8Array.from(u8);
}
export function makePef({ W, H, raw, model = 'PENTAX K-1', black = 512, wb = [16000, 8192, 8192, 12000] }) {
  const b = writer(), top = [[0, 0], [0, 0]]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = raw(x, y); if (x < 2) { b.diff(v - top[y & 1][x]); top[y & 1][x] = v; } else b.diff(v - raw(x - 2, y)); }
  const n = LEN.length, huff = [n - 12, 0, ...Array(12).fill(0), ...CODE.flatMap((c, i) => { const v = c << 12 - LEN[i]; return [v & 255, v >> 8]; }), ...LEN];
  const { u8, pos, le } = tiff([0x49, 0x49, 42, 0, 0, 0, 0, 0], {
    i0: [[0x100, 4, [W]], [0x101, 4, [H]], [0x102, 3, [14]], [0x103, 3, [65535]], [0x106, 3, [32803]], [0x10f, 2, 'RICOH IMAGING COMPANY, LTD.'], [0x110, 2, model], [0x111, 4, { ref: 'data' }], [0x112, 3, [1]], [0x8769, 4, { ref: 'ex' }]],
    ex: exif([[0x927c, 7, { ref: 'mn', size: 4000 }]]), mn: [[0x200, 3, Array(4).fill(black)], [0x201, 3, wb], [0x220, 7, huff]]
  }, ['i0'], { data: b.end() }, { mn: 'PENTAX \0II' });
  le(pos.i0, 4).forEach((v, i) => { u8[4 + i] = v; }); return Uint8Array.from(u8);
}
