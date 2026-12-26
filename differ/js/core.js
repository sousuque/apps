/* 計算だけを置く。画面にも保存にも触れない（画面・Worker・Node のテストで同じものを使う） */
const GR = new Intl.Segmenter('ja', { granularity: 'grapheme' }), WD = new Intl.Segmenter('ja', { granularity: 'word' });

/* ---------- 文字に分ける ---------- */
/* 必ず 1 つで 1 文字になるものだけの行は、分ける処理を省く。結合文字（U+3099 など）と半角の濁点は入れない */
const PLAIN = /^[\x20-\x7e\u3000-\u3029\u3041-\u3096\u309b-\u30ff\u4e00-\u9fff\uff01-\uff9d]*$/;
/* 見た目の 1 文字ごとの始まりの位置。最後に文章の長さを足す */
export function graphemes(s) {
  const out = [];
  for (let at = 0; at <= s.length;) {
    let e = s.indexOf('\n', at); if (e < 0) e = s.length;
    const line = s.slice(at, e);
    if (PLAIN.test(line)) for (let i = at; i < e; i++) out.push(i); else for (const g of GR.segment(line)) out.push(at + g.index);
    if (e < s.length) out.push(e);
    at = e + 1;
  }
  out.push(s.length);
  return out;
}
/* 読み込んだ文章の改行をそろえる */
export const clean = s => s.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');

/* ---------- 数える ---------- */
export const PER = 20; // 原稿用紙の 1 行の字数と、1 枚の行数
const HIDDEN = /^[\p{Default_Ignorable_Code_Point}\p{Cc}]+$/u, OPEN = '「『（(［[【〈《〔｛{“', CLOSE = '」』）)］]】〉》〕｝}”';
/* 改行と、幅のない見えない文字は、文字として数えない */
export function count(s) {
  const r = { all: 0, solid: 0, paras: 0, sents: 0, rows: 0, pages: 0 };
  const lines = s.split('\n');
  let last = lines.length; while (last && !lines[last - 1]) last--;
  for (let i = 0; i < last; i++) {
    const line = lines[i], g = graphemes(line);
    let n = 0, solid = 0;
    for (let k = 0; k < g.length - 1; k++) {
      const c = line.slice(g[k], g[k + 1]);
      if (c !== '\t' && HIDDEN.test(c)) continue;
      n++; if (!/^\s+$/.test(c)) solid++;
    }
    r.all += n; r.solid += solid;
    r.rows += Math.max(1, Math.ceil(n / PER));
    if (solid) { r.paras++; r.sents += sentences(line); }
  }
  r.pages = Math.ceil(r.rows / PER);
  return r;
}
/* 1 行の中の文の数。かっこの中の「。」では区切らない。終わりの記号がない残りも 1 文 */
function sentences(line) {
  let n = 0, depth = 0, some = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i], next = line[i + 1] ?? '';
    if (OPEN.includes(c)) depth++; else if (CLOSE.includes(c)) depth = Math.max(0, depth - 1);
    const end = '。！？!?｡'.includes(c) || (c === '.' && (!next || /\s/.test(next) || CLOSE.includes(next))) || (c === '．' && !(/[0-9０-９]/.test(line[i - 1] ?? '') && /[0-9０-９]/.test(next)));
    if (end && !depth) { if (some) n++; some = false; } else if (!/\s/.test(c) && !CLOSE.includes(c)) some = true;
  }
  return n + (some ? 1 : 0);
}
/* 目標との過不足。st は none・short・ok・over */
export function goal(n, lo, hi) {
  if (!lo && !hi) return { st: 'none', by: 0 };
  if (hi && n > hi) return { st: 'over', by: n - hi };
  if (lo && n < lo) return { st: 'short', by: lo - n };
  return { st: 'ok', by: hi ? hi - n : n - lo };
}

/* ---------- 比べる ---------- */
export const UNITS = ['char', 'word', 'line'], IGNORES = ['space', 'newline', 'width', 'case'];
/* 全角と半角。①や㍻のような別の字まで同じにしないよう、対になる字だけを直す */
const WIDE = /[\uff01-\uff5e\uff61-\uff9f\uffe0-\uffe6\u3000]+/g;
function keyOf(c, ig) {
  if (c === '\n') return ig.newline ? '' : c;
  if (ig.space && /^\s+$/.test(c)) return '';
  let k = c;
  if (ig.width) k = k.replace(WIDE, x => x.normalize('NFKC'));
  k = k.normalize('NFC'); // 濁点を分けて書いた「が」と、1 字の「が」は、見た目が同じなので違いにしない
  return ig.case ? k.toLowerCase() : k;
}
/* 比べる単位に分ける。s・e は原文での位置、k は比べるための値。無視する空白などは、どの単位にも入れない */
function split(text, unit, ig) {
  const g = graphemes(text), n = g.length - 1, memo = new Map(), T = { s: [], e: [], k: [] };
  const key = i => { const c = text.slice(g[i], g[i + 1]); let k = memo.get(c); if (k === undefined) memo.set(c, k = keyOf(c, ig)); return k; };
  const add = (i, j) => { // i 番目から j 番目の手前まで
    let k = '', s = -1, e = 0;
    for (; i < j; i++) { const x = key(i); if (x) { if (s < 0) s = g[i]; e = g[i + 1]; k += x; } }
    if (k) { T.s.push(s); T.e.push(e); T.k.push(k); }
  };
  if (unit === 'char') for (let i = 0; i < n; i++) add(i, i + 1);
  else if (unit === 'line') {
    let at = 0;
    for (let i = 0; i <= n; i++) if (i === n || text[g[i]] === '\n') { add(at, i); if (i < n) add(i, i + 1); at = i + 1; }
  } else {
    let joined = ''; const from = []; // 全角と半角などをそろえてから区切る。そうしないと、区切る場所が左右で変わる
    for (let i = 0; i < n; i++) { const x = key(i) || text.slice(g[i], g[i + 1]); for (let c = 0; c < x.length; c++) from.push(i); joined += x; }
    from.push(n);
    for (const w of WD.segment(joined)) { const i = from[w.index], j = from[w.index + w.segment.length]; if (i < j && (!w.index || from[w.index - 1] !== i)) add(i, j); else if (i < j) add(i + 1, j); }
  }
  return T;
}

/* Myers の方法。真ん中で 2 つに分けながら調べ、違う所に印を付ける。
   違いが CAP を超えて多い所は、いちばん進んだ所で区切って先へ進む（最短とは限らないが、時間が伸びすぎない） */
const CAP = 500;
function mark(A, B, a0, a1, b0, b1, ca, cb) {
  const todo = [[a0, a1, b0, b1]];
  while (todo.length) {
    [a0, a1, b0, b1] = todo.pop();
    while (a0 < a1 && b0 < b1 && A[a0] === B[b0]) { a0++; b0++; }
    while (a0 < a1 && b0 < b1 && A[a1 - 1] === B[b1 - 1]) { a1--; b1--; }
    if (a0 === a1 || b0 === b1) { ca.fill(1, a0, a1); cb.fill(1, b0, b1); continue; }
    const m = middle(A, B, a0, a1 - a0, b0, b1 - b0);
    if (!m) { ca.fill(1, a0, a1); cb.fill(1, b0, b1); continue; }
    todo.push([a0 + m[0], a1, b0 + m[1], b1], [a0, a0 + m[0], b0, b0 + m[1]]);
  }
}
function middle(A, B, a0, n, b0, m) {
  const max = Math.min(Math.ceil((n + m) / 2), CAP), off = max + 1, len = 2 * max + 3, f = new Int32Array(len).fill(-1), r = new Int32Array(len).fill(-1), delta = n - m, front = delta % 2 !== 0;
  f[off + 1] = r[off + 1] = 0;
  let fs = 0, fe = 0, rs = 0, re = 0;
  for (let d = 0; d < max; d++) {
    for (let k = -d + fs; k <= d - fe; k += 2) {
      const o = off + k; let x = k === -d || (k !== d && f[o - 1] < f[o + 1]) ? f[o + 1] : f[o - 1] + 1, y = x - k;
      while (x < n && y < m && A[a0 + x] === B[b0 + y]) { x++; y++; }
      f[o] = x;
      if (x > n) fe += 2; else if (y > m) fs += 2;
      else if (front) { const q = off + delta - k; if (q >= 0 && q < len && r[q] !== -1 && x >= n - r[q]) return [x, y]; }
    }
    for (let k = -d + rs; k <= d - re; k += 2) {
      const o = off + k; let x = k === -d || (k !== d && r[o - 1] < r[o + 1]) ? r[o + 1] : r[o - 1] + 1, y = x - k;
      while (x < n && y < m && A[a0 + n - x - 1] === B[b0 + m - y - 1]) { x++; y++; }
      r[o] = x;
      if (x > n) re += 2; else if (y > m) rs += 2;
      else if (!front) { const q = off + delta - k; if (q >= 0 && q < len && f[q] !== -1 && f[q] >= n - x) return [f[q], f[q] - (q - off)]; }
    }
  }
  if (max < CAP) return null; // 同じ所が 1 つもない
  let best = 0, at = null;
  for (let k = -max; k <= max; k++) { const x = f[off + k], y = x - k; if (x >= 0 && x <= n && y >= 0 && y <= m && x + y > best && x + y < n + m) { best = x + y; at = [x, y]; } }
  return at;
}

/* 左右の文章を、同じ所（eq）・無視した違い（quiet）・違い（chg）に切り分ける。
   返す列の a をつなぐと必ず左の文章に、b をつなぐと必ず右の文章になる */
export function compare(a, b, { unit = 'char', ignore = {} } = {}) {
  const A = split(a, unit, ignore), B = split(b, unit, ignore), ids = new Map();
  const num = T => Int32Array.from(T.k, k => { let i = ids.get(k); if (i === undefined) ids.set(k, i = ids.size); return i; });
  const ia = num(A), ib = num(B), nl = ids.get('\n') ?? -1, ca = new Uint8Array(ia.length), cb = new Uint8Array(ib.length);
  if (unit === 'line' || nl < 0) mark(ia, ib, 0, ia.length, 0, ib.length, ca, cb); else byLines(ia, ib, nl, ca, cb);

  let list = [];
  for (let i = 0, j = 0; i < ia.length || j < ib.length;) {
    if (!ca[i] && !cb[j] && i < ia.length && j < ib.length) { i++; j++; continue; }
    const c = [i, i, j, j];
    while (ca[i]) i++; while (cb[j]) j++;
    c[1] = i; c[3] = j; list.push(c);
  }
  if (unit !== 'line') list = tidy(list, A.k);
  slide(list, A.k, B.k);
  return segments(a, b, A, B, list);
}
/* まず同じ行を探し、残った所だけを細かく比べる。離れた段落の字どうしが、たまたま結び付くのを防ぐ */
function byLines(ia, ib, nl, ca, cb) {
  const ids = new Map(), lines = T => { const at = [0], id = []; for (let i = 0, s = 0; i < T.length; i++) if (T[i] === nl || i === T.length - 1) { const k = T.subarray(s, i + 1).join(); if (!ids.has(k)) ids.set(k, ids.size); id.push(ids.get(k)); at.push(s = i + 1); } return { at, id: Int32Array.from(id) }; };
  const L = lines(ia), M = lines(ib), la = new Uint8Array(L.id.length), lb = new Uint8Array(M.id.length), blank = ids.get(String(nl)) ?? -1;
  mark(L.id, M.id, 0, la.length, 0, lb.length, la, lb);
  let pa = 0, pb = 0;
  for (let i = 0, j = 0; ;) {
    while (la[i]) i++; while (lb[j]) j++;
    if (i >= la.length || j >= lb.length) break;
    const i0 = i, j0 = j; let real = false;
    while (i < la.length && j < lb.length && !la[i] && !lb[j]) { real ||= L.id[i] !== blank; i++; j++; }
    if (!real) continue; // 空の行だけの一致は、目印にしない
    mark(ia, ib, pa, L.at[i0], pb, M.at[j0], ca, cb);
    pa = L.at[i]; pb = M.at[j];
  }
  mark(ia, ib, pa, ia.length, pb, ib.length, ca, cb);
}
/* 書き直した所にたまたま残った短い一致（「の」など）を、前後の違いとまとめる。
   漢字とカタカナは 1 字の重みを大きく見て、2 字続いていれば（「天気」など）残す。改行はまたがない */
const weigh = K => K.reduce((n, k) => { for (const c of k) n += c === '\n' ? 99 : /[\p{sc=Han}\p{sc=Katakana}]/u.test(c) ? 2.5 : 1; return n; }, 0);
function tidy(list, K) {
  const out = [], size = c => Math.max(c[1] - c[0], c[3] - c[2]);
  for (const c of list) {
    out.push(c);
    while (out.length > 1) {
      const y = out.at(-1), x = out.at(-2), gap = y[0] - x[1], p = size(x), q = size(y);
      if (gap > Math.min(p, q, 4) || Math.max(p, q) < 2 || weigh(K.slice(x[1], y[0])) > Math.min(4, Math.max(p, q))) break;
      out.splice(-2, 2, [x[0], y[1], x[2], y[3]]);
    }
  }
  return out;
}
/* 追加や削除の範囲を、意味の切れ目に合わせてずらす（「。次の文」ではなく「次の文。」を追加と見せる） */
function slide(list, ka, kb) {
  const kind = c => /[\p{sc=Han}々]/u.test(c) ? 1 : /\p{sc=Hiragana}/u.test(c) ? 2 : /[\p{sc=Katakana}ー]/u.test(c) ? 3 : /[\p{L}\p{N}]/u.test(c) ? 4 : 5;
  const edge = (K, i) => { if (!i || i === K.length || K[i - 1] === '\n') return 6; const p = K[i - 1].at(-1), n = K[i][0]; return K[i] === '\n' ? 5 : '。！？!?.．'.includes(p) ? 4 : '、，,」』）) '.includes(p) || /\s/.test(p) ? 3 : '「『（('.includes(n) ? 3 : kind(p) !== kind(n) ? 1 : 0; };
  list.forEach((c, x) => {
    const side = c[0] === c[1] ? 2 : c[2] === c[3] ? 0 : -1; if (side < 0) return;
    const K = side ? kb : ka, s = c[side], e = c[side + 1], lo = x ? list[x - 1][side + 1] + 1 : 0, hi = x + 1 < list.length ? list[x + 1][side] - 1 : K.length;
    let best = edge(K, s) + edge(K, e), by = 0;
    const seek = step => { for (let d = step; Math.abs(d) <= 300 && s + d >= lo && e + d <= hi && (step < 0 ? K[s + d] === K[e + d] : K[s + d - 1] === K[e + d - 1]); d += step) { const v = edge(K, s + d) + edge(K, e + d); if (v > best) { best = v; by = d; } } };
    seek(-1); seek(1);
    for (let i = 0; i < 4; i++) c[i] += by;
  });
}
function segments(a, b, A, B, list) {
  const out = []; let pa = 0, pb = 0, i = 0;
  const push = (t, a1, b1) => {
    if (a1 === pa && b1 === pb) return;
    const l = out.at(-1);
    if (l && l.t === t && t !== 'chg') { l.a1 = a1; l.b1 = b1; } else out.push({ t, a0: pa, a1, b0: pb, b1 });
    pa = a1; pb = b1;
  };
  const same = (a1, b1) => push(a.slice(pa, a1) === b.slice(pb, b1) ? 'eq' : 'quiet', a1, b1);
  for (const c of [...list, null]) {
    for (let j = c ? c[2] - (c[0] - i) : B.s.length - (A.s.length - i), end = c ? c[0] : A.s.length; i < end; i++, j++) { same(A.s[i], B.s[j]); same(A.e[i], B.e[j]); }
    if (!c) break;
    /* 違いのまわりの無視した空白は、違いのほうに入れる。片方だけを採ったときに、語がくっつかないように */
    let a1 = A.s[c[1]] ?? a.length, b1 = B.s[c[3]] ?? b.length;
    const ga = c[0] < c[1] ? A.s[c[0]] : a1, gb = c[2] < c[3] ? B.s[c[2]] : b1; let x = pa, y = pb;
    while (x < ga && y < gb && a[x] === b[y]) { x++; y++; }
    push('eq', x, y);
    const ta = c[0] < c[1] ? A.e[c[1] - 1] : pa, tb = c[2] < c[3] ? B.e[c[3] - 1] : pb, ea = a1, eb = b1;
    while (a1 > ta && b1 > tb && a[a1 - 1] === b[b1 - 1]) { a1--; b1--; }
    push(A.k.slice(c[0], c[1]).join('') === B.k.slice(c[2], c[3]).join('') ? 'quiet' : 'chg', a1, b1);
    push('eq', ea, eb);
    i = c[1];
  }
  same(a.length, b.length);
  return out;
}
export const kind = s => s.a0 === s.a1 ? 'add' : s.b0 === s.b1 ? 'del' : 'mod';

/* ---------- 取り込む ---------- */
/* picks は違いごとの 'a'・'b'・null（まだ選んでいない。左のまま）。
   無視した違いは、auto なら、すべての違いで右を採ったときだけ右に合わせる */
export const quietSide = (picks, q) => q === 'a' || q === 'b' ? q : picks.length && picks.every(p => p === 'b') ? 'b' : 'a';
export function finish(a, b, segs, picks, q = 'auto') {
  const s = quietSide(picks, q); let i = 0, out = '';
  for (const x of segs) out += (x.t === 'eq' ? 'a' : x.t === 'quiet' ? s : picks[i++] ?? 'a') === 'b' ? b.slice(x.b0, x.b1) : a.slice(x.a0, x.a1);
  return out;
}
/* 文章を直したとき、直していない所で選んだものを残す。ch は [{ a0, a1, b0, b1, v }] */
export function carry(ch, side, old, now) {
  if (!ch.length || old === now) return ch;
  const min = Math.min(old.length, now.length); let p = 0, s = 0;
  while (p < min && old[p] === now[p]) p++;
  while (s < min - p && old[old.length - 1 - s] === now[now.length - 1 - s]) s++;
  const x0 = side + '0', x1 = side + '1', by = now.length - old.length;
  return ch.flatMap(c => c[x1] <= p ? [c] : c[x0] >= old.length - s ? [{ ...c, [x0]: c[x0] + by, [x1]: c[x1] + by }] : []);
}

/* ---------- 違いの一覧（HTML） ---------- */
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const KIND = { add: ['＋', '追加'], del: ['−', '削除'], mod: ['⇄', '変更'] };
export function report({ title, a, b, segs, picks, q = 'auto', how = '', date = '' }) {
  const show = s => esc(s).replace(/\n/g, '<i>↵</i>\n').replace(/\u3000/g, '<i>□</i>').replace(/\t/g, '<i>⇥</i>').replace(/ /g, '<i>·</i>');
  const pair = s => { const k = kind(s); return `<span class="${k}"><b>${KIND[k][0]}</b>${s.a1 > s.a0 ? `<del>${show(a.slice(s.a0, s.a1))}</del>` : ''}${s.b1 > s.b0 ? `<ins>${show(b.slice(s.b0, s.b1))}</ins>` : ''}</span>`; };
  const line = (s, at) => { let n = 1; for (let i = s.indexOf('\n'); i >= 0 && i < at; i = s.indexOf('\n', i + 1)) n++; return n; };
  const near = (s, from) => { const g = graphemes(s), n = g.length - 1; return from ? s.slice(0, g[Math.min(n, 14)]) : s.slice(g[Math.max(0, n - 14)]); };
  const n = { add: 0, del: 0, mod: 0 }; let rows = '', body = '', i = 0;
  segs.forEach((s, x) => {
    if (s.t !== 'chg') { body += esc(a.slice(s.a0, s.a1)); return; }
    const k = kind(s), before = a.slice(segs[x - 1]?.a0 ?? 0, s.a0).split('\n').at(-1), after = a.slice(s.a1, segs[x + 1]?.a1 ?? s.a1).split('\n')[0];
    n[k]++; body += pair(s);
    rows += `<tr><td>${++i}</td><td>${KIND[k].join(' ')}</td><td>${line(a, s.a0)}</td><td>${line(b, s.b0)}</td><td class="t">${esc(near(before, false))}${pair(s)}${esc(near(after, true))}</td><td>${{ a: '左', b: '右' }[picks[i - 1]] ?? '未選択'}</td></tr>\n`;
  });
  const C = [count(a), count(b), count(finish(a, b, segs, picks, q))], tr = (h, f) => `<tr><th>${h}</th>${C.map(c => `<td>${f(c).toLocaleString('ja')}</td>`).join('')}</tr>`;
  return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(title)} — 違いの一覧</title>
<style>
:root{color-scheme:light dark}
body{max-width:960px;margin:auto;padding:32px 20px;font:16px/1.9 "Hiragino Sans","BIZ UDPGothic","Yu Gothic",sans-serif;background:light-dark(#fff,#141619);color:light-dark(#16181d,#e4e6e9)}
h1{font-size:22px}h2{margin-top:40px;font-size:16px}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{padding:6px 10px 6px 0;border-bottom:1px solid #8886;text-align:left;vertical-align:baseline;font-weight:400}thead th{font-weight:600}
td{white-space:nowrap}.t{white-space:pre-wrap;overflow-wrap:anywhere;width:100%}
.all{white-space:pre-wrap;overflow-wrap:anywhere}
i{font-style:normal;opacity:.6}b{font-weight:600}
del{text-decoration:line-through 1px}ins{text-decoration:underline 2px;text-underline-offset:4px}del+ins{margin-left:.3em}
.add{color:light-dark(#0b559b,#8cc0f5);background:light-dark(#dcebfa,#1b3148)}.del{color:light-dark(#9a3a08,#f5ac7c);background:light-dark(#fbe6da,#442a1b)}.mod{color:light-dark(#5f3f94,#cdb4f4);background:light-dark(#ece5f7,#33294a)}.mod ins{text-decoration-style:wavy;text-decoration-thickness:1px}
</style></head><body>
<h1>${esc(title)} — 違いの一覧</h1>
<p>${esc(date)}<br>違い ${i} か所（＋ 追加 ${n.add}、− 削除 ${n.del}、⇄ 変更 ${n.mod}）<br>${esc(how)}</p>
<h2>文字数</h2>
<table><thead><tr><th></th><th>左</th><th>右</th><th>仕上がり</th></tr></thead><tbody>${tr('文字数（空白を含む）', c => c.all)}${tr('空白を除く', c => c.solid)}${tr('段落', c => c.paras)}${tr('文', c => c.sents)}${tr('400字詰め原稿用紙（枚）', c => c.pages)}</tbody></table>
<h2>違い</h2>
<table><thead><tr><th>番号</th><th>種類</th><th>左の行</th><th>右の行</th><th>前後の文</th><th>採用</th></tr></thead><tbody>
${rows}</tbody></table>
<h2>全文</h2>
<div class="all">${body}</div>
</body></html>
`;
}
