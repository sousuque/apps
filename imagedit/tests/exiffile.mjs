// テスト用の JPEG に付ける、撮影情報（APP1）を作る。並びは実物の PENTAX K-1 Mark II と K-5 に合わせ、レンズは標準の EXIF に書かず、メーカーノートの 0x3f に番号だけを書く
const SZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 };
const num = (v, n, le) => { const a = Array.from({ length: n }, (_, i) => Math.floor(v / 256 ** i) % 256); return le ? a : a.reverse(); };
const data = ([, t, v], le) => (typeof v === 'string' ? [...new TextEncoder().encode(v), 0] : v.flatMap(x => (t === 5 ? [...num(x[0], 4, le), ...num(x[1], 4, le)] : num(x, SZ[t], le))));
// 番号・型・値の並びから、start に置く IFD を作る。値の場所は base から数える
function ifd(list, start, le, base = 0) {
  list = [...list].sort((a, b) => a[0] - b[0]); const head = [...num(list.length, 2, le)], tail = [], at = start + 2 + list.length * 12 + 4;
  for (const e of list) { const d = data(e, le), n = d.length / SZ[e[1]]; head.push(...num(e[0], 2, le), ...num(e[1], 2, le), ...num(n, 4, le)); if (d.length <= 4) head.push(...d, ...Array(4 - d.length).fill(0)); else { head.push(...num(at + tail.length - base, 4, le)); tail.push(...d); if (tail.length & 1) tail.push(0); } }
  return [...head, 0, 0, 0, 0, ...tail];
}
export function exifApp1({ make, model, lens, lensId, date = '2026:12:20 10:00:00', edited, exposure, fnumber, iso, iso2, focal, gps, note = 'AOC', le = false }) {
  const x = []; if (exposure) x.push([0x829a, 5, [exposure]]); if (fnumber) x.push([0x829d, 5, [fnumber]]); if (iso) x.push([0x8827, 3, [iso]]); if (iso2) x.push([0x8831, 4, [iso2]]); if (date) x.push([0x9003, 2, date]); if (focal) x.push([0x920a, 5, [focal]]); if (lens) x.push([0xa434, 2, lens]);
  if (lensId) { const pre = note === 'AOC' ? [0x41, 0x4f, 0x43, 0, 0x4d, 0x4d] : [...'PENTAX '].map(c => c.charCodeAt(0)).concat(0, 0x4d, 0x4d); x.push([0x927c, 7, [...pre, ...ifd([[1, 3, [0]], [0x3f, 1, [...lensId, 0, 0]]], pre.length, false), ...Array(40).fill(0)]]); }
  const i0 = [[0x8769, 4, [0]]]; if (make) i0.push([0x10f, 2, make]); if (model) i0.push([0x110, 2, model]); if (edited) i0.push([0x132, 2, edited]); if (gps) i0.push([0x8825, 4, [0]]);
  const len = ifd(i0, 8, le).length, xs = ifd(x, 8 + len, le); i0[0][2] = [8 + len]; if (gps) i0.at(-1)[2] = [8 + len + xs.length];
  const g = gps ? ifd([[1, 2, 'N'], [2, 5, [[35, 1], [41, 1], [22, 1]]], [3, 2, 'E'], [4, 5, [[139, 1], [41, 1], [30, 1]]]], 8 + len + xs.length, le) : [];
  const t = [...(le ? [0x49, 0x49, 42, 0] : [0x4d, 0x4d, 0, 42]), ...num(8, 4, le), ...ifd(i0, 8, le), ...xs, ...g];
  return [0xff, 0xe1, ...num(t.length + 8, 2, false), 0x45, 0x78, 0x69, 0x66, 0, 0, ...t];
}
export const K1 = { make: 'RICOH IMAGING COMPANY, LTD.', model: 'PENTAX K-1 Mark II', lensId: [8, 61], note: 'PENTAX', exposure: [1, 6], fnumber: [80, 10], iso: 1600, focal: [7300, 100], date: '2026:12:18 21:58:26', gps: true };
export const K5 = { make: 'PENTAX', model: 'PENTAX K-5', lensId: [4, 252], exposure: [1, 1600], fnumber: [45, 10], iso: 160, focal: [4000, 100], date: '2024:09:10 16:42:53' };
