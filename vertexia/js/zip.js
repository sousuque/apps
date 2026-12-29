// ZIP の書き手と読み手。写真はもう圧縮されているので、そのまま入れる。4 GB を超えるときは ZIP64 にする
const enc = new TextEncoder(), dec = new TextDecoder();
let T; const table = () => { if (T) return T; T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; T[n] = c >>> 0; } return T; };
export function crc32(b, c = 0) { const t = table(); c = ~c >>> 0; for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; }
async function crcOf(blob) { let c = 0; for (let o = 0; o < blob.size; o += 4194304) c = crc32(new Uint8Array(await blob.slice(o, o + 4194304).arrayBuffer()), c); return c; }
const MAX = 0xffffffff;
class Rec { constructor() { this.b = []; } u2(v) { this.b.push(v & 255, v >>> 8 & 255); return this; } u4(v) { return this.u2(v & 65535).u2(v >>> 16 & 65535); } u8(v) { return this.u4(v % 4294967296).u4(Math.floor(v / 4294967296)); } get out() { return Uint8Array.from(this.b); } }

export function zipStart(sink) {
  const cen = []; let pos = 0; const put = async d => { pos += d.size ?? d.length; await sink.write(d); };
  const n = new Date(), time = n.getHours() << 11 | n.getMinutes() << 5 | n.getSeconds() >> 1, date = n.getFullYear() - 1980 << 9 | n.getMonth() + 1 << 5 | n.getDate();
  return {
    /* pack なら縮めて入れる（3MF など、文字の多いもの） */
    async add(name, data, pack) {
      const raw = data instanceof Blob ? data : new Blob([data]), blob = pack ? await new Response(raw.stream().pipeThrough(new CompressionStream("deflate-raw"))).blob() : raw, how = pack ? 8 : 0, nm = enc.encode(name), full = raw.size, size = blob.size, big = Math.max(full, size) >= MAX, crc = await crcOf(raw), at = pos;
      const h = new Rec().u4(0x04034b50).u2(big ? 45 : 20).u2(0x800).u2(how).u2(time).u2(date).u4(crc).u4(big ? MAX : size).u4(big ? MAX : full).u2(nm.length).u2(big ? 20 : 0); await put(h.out); await put(nm);
      if (big) await put(new Rec().u2(1).u2(16).u8(full).u8(size).out);
      await put(blob);
      const x = new Rec(), far = at >= MAX; if (big || far) { x.u2(1).u2((big ? 16 : 0) + (far ? 8 : 0)); if (big) x.u8(full).u8(size); if (far) x.u8(at); }
      cen.push(new Rec().u4(0x02014b50).u2(45).u2(big || far ? 45 : 20).u2(0x800).u2(how).u2(time).u2(date).u4(crc).u4(big ? MAX : size).u4(big ? MAX : full).u2(nm.length).u2(x.b.length).u2(0).u2(0).u2(0).u4(0).u4(far ? MAX : at).out, nm, x.out);
    },
    async end() {
      const at = pos, k = cen.length / 3; for (const c of cen) if (c.length) await put(c); const len = pos - at;
      if (at >= MAX || k >= 65535 || len >= MAX) { const e = pos; await put(new Rec().u4(0x06064b50).u8(44).u2(45).u2(45).u4(0).u4(0).u8(k).u8(k).u8(len).u8(at).out); await put(new Rec().u4(0x07064b50).u4(0).u8(e).u4(1).out); }
      await put(new Rec().u4(0x06054b50).u2(0).u2(0).u2(Math.min(k, 65535)).u2(Math.min(k, 65535)).u4(Math.min(len, MAX)).u4(Math.min(at, MAX)).u2(0).out);
      return pos;
    },
  };
}
/** 読む。戻り値 Map（名前 → Blob を返す関数） */
export async function zipRead(file) {
  const tail0 = Math.max(0, file.size - 65557), tail = new Uint8Array(await file.slice(tail0).arrayBuffer()), v = new DataView(tail.buffer); let e = tail.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("ZIP ではありません");
  let k = v.getUint16(e + 10, true), len = v.getUint32(e + 12, true), at = v.getUint32(e + 16, true);
  if ((at === MAX || k === 65535 || len === MAX) && e >= 20 && v.getUint32(e - 20, true) === 0x07064b50) {
    const p = Number(v.getBigUint64(e - 12, true)), z = new DataView(await file.slice(p, p + 56).arrayBuffer()); if (z.getUint32(0, true) !== 0x06064b50) throw new Error("ZIP が壊れています");
    k = Number(z.getBigUint64(32, true)); len = Number(z.getBigUint64(40, true)); at = Number(z.getBigUint64(48, true));
  }
  if (at + len > file.size) throw new Error("ファイルが途中で切れています");
  const c = new Uint8Array(await file.slice(at, at + len).arrayBuffer()), d = new DataView(c.buffer), out = new Map(); let p = 0;
  for (let i = 0; i < k; i++) {
    if (p + 46 > c.length || d.getUint32(p, true) !== 0x02014b50) throw new Error("ZIP が壊れています");
    const how = d.getUint16(p + 10, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), name = dec.decode(c.subarray(p + 46, p + 46 + nl));
    let cs = d.getUint32(p + 20, true), us = d.getUint32(p + 24, true), off = d.getUint32(p + 42, true), x = p + 46 + nl; const xe = x + xl;
    while (x + 4 <= xe) { const id = d.getUint16(x, true), sz = d.getUint16(x + 2, true); if (id === 1) { let q = x + 4; if (us === MAX) { us = Number(d.getBigUint64(q, true)); q += 8; } if (cs === MAX) { cs = Number(d.getBigUint64(q, true)); q += 8; } if (off === MAX) off = Number(d.getBigUint64(q, true)); } x += 4 + sz; }
    const size = cs, o = off;
    out.set(name, async type => {
      const h = new DataView(await file.slice(o, o + 30).arrayBuffer()), s = o + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = file.slice(s, s + size, type); if (b.size !== size) throw new Error("ファイルが途中で切れています");
      if (how === 0) return b; if (how !== 8) throw new Error("対応していない圧縮です");
      return new Response(b.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
    });
    p += 46 + nl + xl + cl;
  }
  return out;
}
