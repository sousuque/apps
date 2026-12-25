// 公開された仕様のとおりに、確かめるための小さな PSD を組み立てる（atelia の書き出しとは別に書いたもの）
import zlib from 'node:zlib';

export const be = (n, k) => { const b = Buffer.alloc(k); k === 8 ? b.writeBigInt64BE(BigInt(n)) : k === 4 ? b.writeInt32BE(n | 0) : k === 2 ? b.writeInt16BE(n << 16 >> 16) : b.writeUInt8(n & 255); return b; };
export const cat = (...a) => Buffer.concat(a.map(x => typeof x === 'string' ? Buffer.from(x, 'latin1') : Buffer.from(x)));
const packs = (row) => { const o = []; let i = 0; while (i < row.length) { let n = 1; while (i + n < row.length && n < 128 && row[i + n] === row[i]) n++; if (n > 1) { o.push(257 - n, row[i]); i += n; } else { o.push(0, row[i++]); } } return Buffer.from(o); };
// 1 本の画素の列を、決めた深さと圧縮で書く。v(x, y) は 0〜1
export function plane(w, h, depth, comp, v, big) {
  const rows = []; for (let y = 0; y < h; y++) { const b = Buffer.alloc(w * depth / 8); for (let x = 0; x < w; x++) { const t = v(x, y); if (depth === 8) b[x] = Math.round(t * 255); else if (depth === 16) b.writeUInt16BE(Math.round(t * 65535), x * 2); else b.writeFloatBE(t, x * 4); } rows.push(b); }
  if (comp === 0) return cat(be(0, 2), ...rows);
  if (comp === 1) { const p = rows.map(packs); return cat(be(1, 2), ...p.map(r => be(r.length, big ? 4 : 2)), ...p); }
  if (comp === 3) for (const b of rows) { if (depth === 8) for (let x = w - 1; x > 0; x--) b[x] = b[x] - b[x - 1]; else if (depth === 16) for (let x = w - 1; x > 0; x--) b.writeUInt16BE((b.readUInt16BE(x * 2) - b.readUInt16BE(x * 2 - 2)) & 65535, x * 2); else { const t = Buffer.alloc(b.length); for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) t[x + w * k] = b[x * 4 + k]; for (let i = b.length - 1; i > 0; i--) b[i] = t[i] - t[i - 1]; b[0] = t[0]; } }
  return cat(be(comp, 2), zlib.deflateSync(cat(...rows)));
}
export function make({ mode = 3, depth = 8, comp = 1, big = false, w = 7, h = 5, val, names = ['Layer 1'], extra = [] }) {
  const n = { 1: 1, 3: 3, 4: 4, 9: 3, 8: 1 }[mode] || 1, S = big ? 8 : 4, recs = [], data = [];
  for (const [i, nm] of names.entries()) {
    const ch = [-1, ...Array.from({ length: n }, (_, k) => k)].map(id => [id, plane(w, h, depth, comp, id < 0 ? () => 1 : (x, y) => val(id, x, y), big)]), L = Buffer.from(nm, 'latin1'), pad = Buffer.alloc((4 - (L.length + 1) % 4) % 4);
    const uni = cat(be(nm.length + 1, 4), ...[...nm].map(c => be(c.charCodeAt(0), 2)), be(0, 2)), blocks = [['luni', Buffer.concat([uni, Buffer.alloc((4 - uni.length % 4) % 4)])], ...(extra[i] || [])], ex = cat(be(0, 4), be(0, 4), be(L.length, 1), L, pad, ...blocks.flatMap(([k, d]) => ['8BIM', k, be(d.length, 4), d]));
    recs.push(cat(be(0, 4), be(0, 4), be(h, 4), be(w, 4), be(ch.length, 2), ...ch.flatMap(([id, d]) => [be(id, 2), be(d.length, S)]), '8BIM', 'norm', be(255, 1), be(0, 1), be(8, 1), be(0, 1), be(ex.length, 4), ex)); data.push(...ch.map(c => c[1]));
  }
  let info = cat(be(names.length, 2), ...recs, ...data); if (info.length % 2) info = cat(info, be(0, 1)); const deep = depth > 8, key = depth === 16 ? 'Lr16' : 'Lr32';
  const all = deep ? cat(be(0, S), be(0, 4), '8BIM', key, be(info.length, S), info) : cat(be(info.length, S), info, be(0, 4));
  const merged = plane(w, h * n, depth, 0, (x, y) => val(Math.floor(y / h), x, y % h), big);
  return new Uint8Array(cat('8BPS', be(big ? 2 : 1, 2), Buffer.alloc(6), be(n, 2), be(h, 4), be(w, 4), be(depth, 2), be(mode, 2), be(0, 4), be(0, 4), be(all.length, S), all, merged));
}
export const val = (c, x, y) => (x * 20 + y * 7 + c * 40) / 255;
