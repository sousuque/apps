// 公開された仕様（ISO 32000）のとおりに、確かめるための小さな PDF・AI を組み立てる（atelia の書き出しとは別に書いたもの）
import zlib from 'node:zlib';

const B = x => typeof x === 'string' ? Buffer.from(x, 'latin1') : Buffer.from(x);
export const cat = (...a) => Buffer.concat(a.map(B));
// 中身のあるもの。pack は圧縮の名前
export const PACK = {
  FlateDecode: b => zlib.deflateSync(b),
  ASCIIHexDecode: b => B(b.toString('hex') + '>'),
  ASCII85Decode: b => { let s = ''; for (let i = 0; i < b.length; i += 4) { const n = Math.min(4, b.length - i), v = Buffer.concat([b.subarray(i, i + n), Buffer.alloc(4 - n)]).readUInt32BE(0); if (!v && n === 4) { s += 'z'; continue; } let t = '', q = v; for (let k = 0; k < 5; k++) { t = String.fromCharCode(33 + q % 85) + t; q = Math.floor(q / 85); } s += t.slice(0, n + 1); } return B(s + '~>'); },
  RunLengthDecode: b => { const o = []; for (let i = 0; i < b.length;) { let n = 1; while (i + n < b.length && n < 128 && b[i + n] === b[i]) n++; if (n > 1) { o.push(257 - n, b[i]); i += n; } else { let k = 1; while (i + k < b.length && k < 128 && b[i + k] !== b[i + k - 1]) k++; o.push(k - 1, ...b.subarray(i, i + k)); i += k; } } return Buffer.from([...o, 128]); },
  LZWDecode: b => { // 12 ビットまで伸びる、ふつうの LZW（EarlyChange 1）
    const out = []; let acc = 0, nb = 0, T = new Map(), next = 258, bits = 9, w = ''; const put = c => { acc = acc << bits | c; nb += bits; while (nb >= 8) { out.push(acc >> nb - 8 & 255); nb -= 8; } acc &= (1 << nb) - 1; }, code = s => s.length === 1 ? s.charCodeAt(0) : T.get(s);
    put(256); for (const x of b) { const c = String.fromCharCode(x); if (w === '') { w = c; continue; } if (T.has(w + c)) { w += c; continue; } put(code(w)); T.set(w + c, next++); if (next + 1 > 1 << bits && bits < 12) bits++; if (next >= 4095) { put(256); T = new Map(); next = 258; bits = 9; } w = c; }
    if (w) put(code(w)); put(257); if (nb) out.push(acc << 8 - nb & 255); return Buffer.from(out);
  },
};
/* objs は、文字列（辞書など）か、{ d: 辞書の中身, b: 中身, pack: ['FlateDecode'] }。番号は 1 から。
   kind: table（ふつうの目次）・stream（圧縮した目次と、まとめた obj）・none（目次なし）・bad（目次の場所がでたらめ） */
export function pdf(objs, { kind = 'table', root = 1, trailer = '', head = '%PDF-1.6\n%\xe2\xe3\xcf\xd3\n' } = {}) {
  const parts = [B(head)], at = []; let len = parts[0].length; const push = b => { parts.push(B(b)); len += parts[parts.length - 1].length; };
  const stream = ({ d = '', b, pack = [] }) => { let q = B(b); for (const k of [...pack].reverse()) q = PACK[k](q); return cat(`<<${d}${pack.length ? `/Filter[${pack.map(k => '/' + k).join('')}]` : ''}/Length ${q.length}>>stream\r\n`, q, '\nendstream'); };
  const packed = kind === 'stream' ? objs.map((o, i) => [i + 1, o]).filter(([, o]) => typeof o === 'string') : [];
  objs.forEach((o, i) => { if (kind === 'stream' && typeof o === 'string') return; at[i + 1] = len; push(cat(`${i + 1} 0 obj\n`, typeof o === 'string' ? o : stream(o), '\nendobj\n')); });
  let n = objs.length; const start = v => push(`startxref\n${v}\n%%EOF\n`);
  if (kind === 'stream') {
    const id = ++n; let body = '', idx = ''; packed.forEach(([k, o]) => { idx += `${k} ${body.length} `; body += o + '\n'; }); at[id] = len; push(cat(`${id} 0 obj\n`, stream({ d: `/Type/ObjStm/N ${packed.length}/First ${idx.length}`, b: idx + body, pack: ['FlateDecode'] }), '\nendobj\n'));
    const x = ++n, rows = [[0, 0, 65535]]; at[x] = len; for (let i = 1; i <= x; i++) { const k = packed.findIndex(p => p[0] === i); rows.push(k >= 0 ? [2, id, k] : [1, at[i], 0]); }
    // PNG の予測（1 つ上の行との差）も使う
    const raw = rows.map(([a, b, c]) => Buffer.from([a, b >> 24, b >> 16, b >> 8, b, c >> 8, c])), up = raw.map((r, i) => Buffer.from([2, ...r.map((v, j) => v - (i ? raw[i - 1][j] : 0) & 255)]));
    push(cat(`${x} 0 obj\n`, stream({ d: `/Type/XRef/Size ${x + 1}/W[1 4 2]/Root ${root} 0 R${trailer}/DecodeParms<</Predictor 12/Columns 7>>`, b: cat(...up), pack: ['FlateDecode'] }), '\nendobj\n')); start(at[x]);
  } else if (kind !== 'none') { const x = len; push(`xref\n0 ${n + 1}\n0000000000 65535 f \n${at.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${n + 1}/Root ${root} 0 R${trailer}>>\n`); start(kind === 'bad' ? 77 : x); }
  else push(`trailer\n<</Root ${root} 0 R${trailer}>>\n`);
  return Buffer.concat(parts);
}
/* 1 ページだけの PDF。body は命令、res は Resources の中身、more は 5 番からの obj */
export const page = (body, { w = 200, h = 200, res = '', more = [], pg = '', cat: c = '', pack = [], ...o } = {}) => pdf([`<</Type/Catalog/Pages 2 0 R${c}>>`, '<</Type/Pages/Kids[3 0 R]/Count 1>>', `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Contents 4 0 R/Resources<<${res}>>${pg}>>`, { b: body, pack }, ...more], o);
