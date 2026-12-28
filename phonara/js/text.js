/* 文字の組み立て。見た目の 1 文字を単位に、入れる・消す・並べ替える（DOM は使わない） */
import { ALL, isMark } from './ipa.js';

const seg = new Intl.Segmenter('en', { granularity: 'grapheme' });
const TIE = /[\u0361\u035c]/, SPACE = /^\s*$/;
/* 見た目の 1 文字ごとの [始まり, 終わり]。t͡ʃ のように線で結んだ組は 1 文字とみなす */
export function units(text) {
  const out = []; let join = false;
  for (const { segment: s, index } of seg.segment(text)) {
    if (join && !SPACE.test(s)) out.at(-1)[1] = index + s.length; else out.push([index, index + s.length]);
    join = TIE.test(s);
  }
  return out;
}
/* 結合文字を Unicode の決まった順にそろえる。ç だけは IPA の決まりどおり 1 つの文字のまま持つ */
export const order = s => s.normalize('NFD').replace(/c([\u0334-\u0338]*)\u0327/g, 'ç$1');
const clusters = t => [...seg.segment(t)].map(x => x.segment);
export const orderAll = t => clusters(t).map(c => [...c].slice(1).some(isMark) ? order(c) : c).join('');

/* 位置 s〜e に記号 sym を入れる。返すのは { text, pos }
   結合文字は、手前の 1 文字に付ける。もう付いていれば外す。付ける相手がなければ ◌ に付ける */
export function insert(text, s, e, sym) {
  if (!isMark(sym)) return { text: text.slice(0, s) + sym + text.slice(e), pos: s + sym.length };
  if (e > s && TIE.test(sym)) { // 選んだ 2 文字以上を結ぶ
    const c = clusters(text.slice(s, e).replace(/[\u0361\u035c]/g, ''));
    const t = c.map((x, i) => i < c.length - 1 && !SPACE.test(x) && !SPACE.test(c[i + 1]) ? order(x + sym) : x).join('');
    return { text: text.slice(0, s) + t + text.slice(e), pos: s + t.length };
  }
  /* 長い文章でも速いように、手前の 1 文字だけを調べる */
  const at = e > s ? e : s, g = at > 0 ? seg.segment(text).containing(at - 1) : null, last = g && { index: g.index, segment: g.segment };
  if (!last || SPACE.test(last.segment)) return { text: text.slice(0, at) + '◌' + sym + text.slice(at), pos: at + 1 + sym.length };
  const has = last.segment.normalize('NFD').includes(sym);
  const next = has ? order(last.segment.normalize('NFD').replace(sym, '')) : order(last.segment + sym);
  return { text: text.slice(0, last.index) + next + text.slice(last.index + last.segment.length), pos: last.index + next.length };
}
/* 見た目の 1 文字を消す */
export function erase(text, s, e, forward) {
  if (e === s) {
    const u = units(text).find(([a, b]) => forward ? a <= s && b > s : a < s && b >= s);
    if (!u) return { text, pos: s };
    [s, e] = u;
  }
  return { text: text.slice(0, s) + text.slice(e), pos: s };
}
/* 手前の文字の、最後に付いた補助記号だけを外す */
export function strip(text, s) {
  const cp = [...text.slice(0, s)]; let i = cp.length - 1;
  if (i < 0) return { text, pos: s };
  const spacing = c => /[ʰʷʲˠˤⁿˡ˞ːˑʼ]/.test(c);
  if (!isMark(cp[i]) && !spacing(cp[i])) { const d = [...cp[i].normalize('NFD')]; if (d.length < 2 || cp[i] === 'ç') return { text, pos: s }; cp[i] = d.slice(0, -1).join('').normalize('NFC'); }
  else cp.splice(i, 1);
  const head = cp.join(''); return { text: head + text.slice(s), pos: head.length };
}

/* ---------- X-SAMPA ---------- */
const XT = new Map(ALL.filter(o => o.xs && !o.xs.endsWith(')') && o.xs !== ')').map(o => [o.xs, o.s]));
for (const [x, s] of [["v\\", 'ʋ'], ['_=', '\u0329'], ['_~', '\u0303'], ['_j', 'ʲ'], ['_/', '\u030c'], ['_\\', '\u0302'], ['I\\', 'ɪ\u0308'], ['U\\', 'ʊ\u0308'], ['l\\`', 'ɭ\u0306'], ['-', '']]) XT.set(x, s);
const LONG = Math.max(...[...XT.keys()].map(k => k.length));
/* X-SAMPA を IPA に変える。長い組から当てはめ、知らない字はそのまま残す。
   破擦音の線は、よく使われる書き足し「tS)」で入れる */
export function fromXsampa(src) {
  const out = []; let depth = 0;
  for (let i = 0; i < src.length;) {
    let hit = null;
    for (let n = Math.min(LONG, src.length - i); n > 0; n--) if (XT.has(src.slice(i, i + n))) { hit = src.slice(i, i + n); break; }
    if (hit !== null) { out.push(XT.get(hit)); i += hit.length; continue; }
    const c = src[i++];
    if (c === '(') depth++;
    if (c === ')' && !depth) {
      const base = out.map((x, j) => /^[\p{L}ǀ-ǃʘ]/u.test(x) && !/^[ʰʷʲˠˤⁿˡˈˌːˑʼ]/.test(x) ? j : -1).filter(j => j >= 0);
      if (base.length > 1) { out.splice(base.at(-1), 0, '\u0361'); continue; }
    }
    if (c === ')' && depth) depth--;
    out.push(c);
  }
  return orderAll(out.join(''));
}

/* ---------- ピンイン ---------- */
/* ni3 hao3 → nǐ hǎo。v と u: は ü、5 と 0 は軽声 */
export function pinyin(src) {
  const T = ['', '\u0304', '\u0301', '\u030c', '\u0300'];
  return src.replace(/([a-zêüv:]+)([0-5])/giu, (_, syl, n) => {
    const s = syl.replace(/u:/g, 'ü').replace(/U:/g, 'Ü').replace(/v/g, 'ü').replace(/V/g, 'Ü'), t = T[+n % 5] ?? '';
    if (!t) return s;
    let i = s.search(/[aeê]/i); if (i < 0) i = s.search(/ou/i);
    if (i < 0) i = Math.max(...[...'iouüIOUÜ'].map(v => s.lastIndexOf(v)));
    if (i < 0) i = s.search(/[nm]/i);
    return i < 0 ? s : (s.slice(0, i + 1) + t + s.slice(i + 1)).normalize('NFC');
  });
}
