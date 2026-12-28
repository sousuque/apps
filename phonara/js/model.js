/* 書き起こしの層・確かめ・書き出しの形（DOM は使わない）
   層 1 つは { b: [境目の時刻…], l: [文字…] }。区間はすき間なく並び、l は b より 1 つ多い */
export const TIERS = ['文', '語', '音'], GAP = .005;
export const blank = () => TIERS.map(() => ({ b: [], l: [''] }));
export const edges = (t, dur) => [0, ...t.b, dur];
/* 時刻 x のある区間の番号 */
export const at = (t, x) => { let i = 0; while (i < t.b.length && t.b[i] <= x) i++; return i; };
export function addEdge(t, x, dur) {
  if (x < GAP || x > dur - GAP || t.b.some(b => Math.abs(b - x) < GAP)) return t;
  const i = at(t, x); return { b: [...t.b.slice(0, i), x, ...t.b.slice(i)], l: [...t.l.slice(0, i + 1), '', ...t.l.slice(i + 1)] };
}
/* 境目 i を消し、左右の文字をつなぐ */
export const dropEdge = (t, i) => ({ b: t.b.filter((_, j) => j !== i), l: [...t.l.slice(0, i), t.l[i] + t.l[i + 1], ...t.l.slice(i + 2)] });
export const setLabel = (t, i, s) => ({ b: t.b, l: t.l.map((v, j) => j === i ? s : v) });
/* 境目を動かせる範囲。となりの境目は越えない */
export const room = (t, i, dur) => { const e = edges(t, dur); return [e[i] + GAP, e[i + 2] - GAP]; };
export const moveEdge = (t, i, x) => ({ l: t.l, b: t.b.map((v, j) => j === i ? x : v) });
/* 同じ位置にある境目を、[層, 番号] で集める */
export const same = (tiers, x) => tiers.flatMap((t, k) => t.b.flatMap((b, i) => Math.abs(b - x) < 1e-6 ? [[k, i]] : []));

/* ---------- 読み込んだものの確かめ ---------- */
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = v => typeof v === 'number' && Number.isFinite(v) ? v : NaN, id = v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : null;
function tier(t, dur) {
  if (!Array.isArray(t?.b) || !Array.isArray(t?.l) || t.l.length !== t.b.length + 1) return { b: [], l: [''] };
  let p = 0; for (const x of t.b) { if (!(num(x) > p) || x >= dur) return { b: [], l: [t.l.map(s => str(s, 5000)).join('')] }; p = x; }
  return { b: t.b.map(Number), l: t.l.map(s => str(s, 5000)) };
}
export function check(d) {
  if (!d || typeof d !== 'object' || d.v !== 1) return null;
  const arr = v => Array.isArray(v) ? v : [], recs = arr(d.recs).flatMap(r => { const dur = num(r?.dur), fs = num(r?.fs); return id(r?.id) && dur > 0 && fs >= 1000 && fs <= 768000 ? [{ id: r.id, name: str(r.name, 100) || '無題', at: num(r.at) || 0, dur, fs, note: str(r.note, 300), tiers: TIERS.map((_, i) => tier(r.tiers?.[i], dur)) }] : []; });
  return { v: 1, text: str(d.text, 1e6), recs, custom: arr(d.custom).flatMap(c => str(c?.s, 50) ? [{ id: id(c.id) || 'c' + Math.random().toString(36).slice(2), s: str(c.s, 50), name: str(c.name, 50) }] : []),
    vowels: arr(d.vowels).flatMap(p => num(p?.f1) > 0 && num(p?.f2) > 0 && id(p.id) ? [{ id: p.id, label: str(p.label, 20), rec: str(p.rec, 64), name: str(p.name, 100), ...Object.fromEntries(['t0', 't1', 'f0', 'f1', 'f2', 'f3'].map(k => [k, num(p[k])])) }] : []) };
}

/* ---------- 書き出し ---------- */
const sec = t => String(+t.toFixed(6));
/* Praat の TextGrid（長い形式、UTF-8）。空の区間も書き、「"」は 2 つ重ねる */
export function textgrid(rec) {
  const q = s => '"' + s.replace(/[\r\n]+/g, ' ').replace(/"/g, '""') + '"', L = ['File type = "ooTextFile"', 'Object class = "TextGrid"', '', 'xmin = 0 ', `xmax = ${sec(rec.dur)} `, 'tiers? <exists> ', `size = ${rec.tiers.length} `, 'item []: '];
  rec.tiers.forEach((t, k) => {
    const e = edges(t, rec.dur);
    L.push(`    item [${k + 1}]:`, '        class = "IntervalTier" ', `        name = ${q(TIERS[k])} `, '        xmin = 0 ', `        xmax = ${sec(rec.dur)} `, `        intervals: size = ${t.l.length} `);
    t.l.forEach((s, i) => L.push(`        intervals [${i + 1}]:`, `            xmin = ${sec(e[i])} `, `            xmax = ${sec(e[i + 1])} `, `            text = ${q(s)} `));
  });
  return L.join('\n') + '\n';
}
export function transcript(rec) {
  const L = [`録音：${rec.name}`, `長さ：${rec.dur.toFixed(3)} 秒`];
  rec.tiers.forEach((t, k) => { const e = edges(t, rec.dur); L.push('', `［${TIERS[k]}］`); const rows = t.l.flatMap((s, i) => s ? [`${e[i].toFixed(3)}\t${e[i + 1].toFixed(3)}\t${s.replace(/\s*\n\s*/g, ' ')}`] : []); L.push(...rows.length ? rows : ['（なし）']); });
  return L.join('\r\n') + '\r\n';
}
/* 表計算で開いても式として動かないように、危ない始まりの字には ' を付ける。先頭の印は、Excel に文字の種類を伝えるため */
const cell = v => { if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''; let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const csv = rows => '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
export const fix = (v, n = 1) => Number.isFinite(v) ? +v.toFixed(n) : NaN;

/* ---------- WAV（16 ビット・モノラル） ---------- */
/* 長い録音でも画面が引っかからないように、from と関数ではなく、ループで変える */
export function toInt16(x) { const o = new Int16Array(x.length); for (let i = 0; i < x.length; i++) { const v = x[i]; o[i] = Math.round((v > 1 ? 1 : v < -1 ? -1 : v) * 32767); } return o; }
export function toFloat(p) { const o = new Float32Array(p.length); for (let i = 0; i < p.length; i++) o[i] = p[i] / 32767; return o; }
export function wav(pcm, fs) {
  const b = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(b), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, fs, true); v.setUint32(28, fs * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  new Int16Array(b, 44).set(pcm); return b;
}
/* WAV の標本化周波数。読めなければ 0 */
export function wavRate(buf) { const v = new DataView(buf); if (v.byteLength < 44 || v.getUint32(0) !== 0x52494646 || v.getUint32(8) !== 0x57415645) return 0; for (let p = 12; p + 16 < v.byteLength;) { if (v.getUint32(p) === 0x666d7420) return v.getUint32(p + 12, true); p += 8 + v.getUint32(p + 4, true) + (v.getUint32(p + 4, true) & 1); } return 0; }

/* ---------- 作業用ファイル（.phonara） ----------
   「PHONARA1」＋ 中身（JSON）の長さ 4 バイト ＋ JSON ＋ 録音（recs の順に 16 ビットの列） */
const MAGIC = 'PHONARA1';
export function pack(doc, pcms) {
  const j = new TextEncoder().encode(JSON.stringify({ ...doc, sizes: pcms.map(p => p.length) })), head = new Uint8Array(12); [...MAGIC].forEach((c, i) => head[i] = c.charCodeAt(0)); new DataView(head.buffer).setUint32(8, j.length, true);
  return [head, j, ...pcms];
}
export function unpack(buf) {
  const u = new Uint8Array(buf); if (u.length < 12 || String.fromCharCode(...u.slice(0, 8)) !== MAGIC) return null;
  let raw; const n = new DataView(buf).getUint32(8, true); if (12 + n > u.length) return null; try { raw = JSON.parse(new TextDecoder().decode(u.subarray(12, 12 + n))); } catch { return null; }
  if (!Array.isArray(raw?.recs) || !Array.isArray(raw.sizes) || raw.sizes.length !== raw.recs.length) return null;
  let p = 12 + n; const pcm = new Map(); for (const [i, s] of raw.sizes.entries()) { if (!Number.isInteger(s) || s < 1 || p + s * 2 > u.length) return null; pcm.set(raw.recs[i]?.id, new Int16Array(buf.slice(p, p + s * 2))); p += s * 2; }
  const doc = check(raw); if (!doc) return null; doc.recs = doc.recs.filter(r => pcm.has(r.id) && Math.abs(pcm.get(r.id).length / r.fs - r.dur) < .01); return { doc, pcm };
}
