/* 記録の計算。まとめる・変化・比べる・書き出しと読み込み。画面にも保存にも触れない。記録の形は SPEC.md の §10.1 */
import { INSTRUMENTS, median, stability } from './engine.js';
import { summary } from './practice.js';

export const VERSION = 1; // 書き出すファイルの版
const z = n => String(n).padStart(2, '0');
export const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}.${z(d.getMonth() + 1)}.${z(d.getDate())}`; };
export const when = t => { const d = new Date(t); return `${dayOf(t)} ${z(d.getHours())}:${z(d.getMinutes())}`; };

/* 記録の代表の値。診断は全体のずれ、ロングトーンは安定度 */
export const score = r => r.kind === 'diag' ? summary(r.notes).all : stability(r.sp, r.sv);
/* 新しい順に渡された記録を、日付ごとにまとめる */
export function days(recs) {
  const out = [];
  for (const r of recs) { const d = dayOf(r.at); if (out.at(-1)?.day !== d) out.push({ day: d, recs: [] }); out.at(-1).recs.push(r); }
  return out;
}
/* 変化。1 日ごとの中央値 v と、その日の 1 回ずつの値 all を、古い順に返す */
export function trend(recs, inst, kind) {
  const L = recs.filter(r => r.inst === inst && r.kind === kind).sort((a, b) => b.at - a.at);
  return days(L).reverse().map(({ day, recs }) => { const all = recs.map(r => ({ r, v: score(r) })).reverse(); return { day, at: new Date(recs[0].at).setHours(12, 0, 0, 0), v: median(all.map(p => p.v)), all }; });
}
/* 2 つの診断を音ごとに並べる。d は a − b */
export function compare(a, b) {
  const A = summary(a.notes), B = summary(b.notes), by = L => new Map(L.map(n => [n.m, n])), x = by(A.list), y = by(B.list), rows = [];
  for (let m = Math.min(a.from, b.from); m <= Math.max(a.to, b.to); m++) if (x.has(m) || y.has(m)) rows.push({ m, a: x.get(m), b: y.get(m) });
  const warn = [];
  if (a.a4 !== b.a4) warn.push(`基準の高さが違います（${a.a4}Hz と ${b.a4}Hz）。ずれは、それぞれの基準からの値です`);
  if (a.mic !== b.mic) warn.push(`マイクが違います（「${a.mic}」と「${b.mic}」）`);
  return { a: A.all, b: B.all, rows, warn };
}

/* ---------- 書き出しと読み込み ---------- */
export const pack = (recs, cfg, at = Date.now()) => JSON.stringify({ app: 'intone', v: VERSION, at, recs, cfg });
export const fileName = (at = Date.now()) => `intone-${dayOf(at).replaceAll('.', '-')}.json`;

const num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi, int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const text = (v, n) => typeof v === 'string' && v.length <= n, line = (a, n) => Array.isArray(a) && a.length === n && a.every(v => v === null || int(v, -5000, 5000));
/* 形を確かめ、知っている項目だけの写しを返す。合わなければ null */
export function check(r) {
  if (!r || typeof r !== 'object' || !text(r.id, 80) || !r.id || !num(r.at, 0, 8e15) || !INSTRUMENTS.some(i => i.id === r.inst) || !int(r.a4, 430, 450) || !text(r.mic, 300)) return null;
  const { id, kind, at, inst, a4, mic } = r, base = { id, kind, at, inst, a4, mic };
  if (kind === 'diag') {
    const { from, to, notes } = r;
    if (!int(from, 0, 127) || !int(to, from, 127) || !Array.isArray(notes) || !notes.length || notes.length > to - from + 1) return null;
    const L = notes.map(n => n && int(n.m, from, to) && [n.c, n.lo, n.hi].every(v => num(v, -200, 200)) && int(n.n, 1, 1e5) ? { m: n.m, c: n.c, lo: n.lo, hi: n.hi, n: n.n } : null);
    return L.every((n, i) => n && (!i || n.m > L[i - 1]?.m)) ? { ...base, from, to, notes: L } : null;
  }
  if (kind === 'long') {
    const { m, dur, mean, sp, sv, drift, tr } = r;
    if (!int(m, 0, 127) || !num(dur, 0, 61) || !num(mean, -200, 200) || !num(sp, 0, 200) || !num(sv, 0, 200) || !num(drift, -500, 500)) return null;
    if (!tr || !num(tr.dt, .01, 1) || !Array.isArray(tr.c) || tr.c.length > 3100 || !line(tr.c, tr.c.length) || !line(tr.l, tr.c.length)) return null;
    return { ...base, m, dur, mean, sp, sv, drift, tr: { dt: tr.dt, c: tr.c, l: tr.l } };
  }
  return null;
}
/* 書き出したファイルを読む。読めないときは、理由を書いた Error を投げる */
export function unpack(str) {
  let f; try { f = JSON.parse(str); } catch { }
  if (f?.app !== 'intone' || !Array.isArray(f.recs) || !Number.isInteger(f.v)) throw new Error('Intone で書き出したファイルを選んでください');
  if (f.v > VERSION) throw new Error('新しい版の Intone で書き出したファイルです。このページを読み込み直してから、もう一度選んでください');
  const seen = new Set(), recs = f.recs.map(check).filter(r => r && !seen.has(r.id) && seen.add(r.id));
  const own = o => o && typeof o === 'object' ? Object.entries(o).filter(([k]) => INSTRUMENTS.some(i => i.id === k)) : [];
  return { recs, bad: f.recs.length - recs.length, cfg: { range: Object.fromEntries(own(f.cfg?.range).filter(([, v]) => Array.isArray(v) && v.length === 2 && v.every(n => int(n, 0, 127)))), notes: Object.fromEntries(own(f.cfg?.notes).filter(([, v]) => int(v, 0, 127))) } };
}
