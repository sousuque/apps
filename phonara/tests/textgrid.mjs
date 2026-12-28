/* Praat の決まりで TextGrid を読む（テスト用）。Praat は、引用符の中の文字・数・<> の旗だけを順に拾い、ほかの字は読み飛ばす。
   先頭の種類の行、件数、時刻の並びが合わなければ投げる */
export function readTextGrid(src) {
  const lines = src.split('\n'); if (!/^File type = "ooTextFile"\s*$/.test(lines[0]) || !/^Object class = "TextGrid"\s*$/.test(lines[1])) throw new Error('先頭の 2 行が違う');
  const tok = []; let s = lines.slice(2).join('\n'), i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '"') { let v = ''; for (i++; ; i++) { if (i >= s.length) throw new Error('引用符が閉じていない'); if (s[i] === '"') { if (s[i + 1] === '"') { v += '"'; i++; } else break; } else v += s[i]; } i++; tok.push(v); continue; }
    if (c === '<') { const e = s.indexOf('>', i); tok.push({ flag: s.slice(i + 1, e) }); i = e + 1; continue; }
    if (c === '!') { while (i < s.length && s[i] !== '\n') i++; continue; }
    /* 数は、空白の後ろから始まるものだけ。[1] のような番号や名前の中の数は拾わない */
    if (/[-+\d]/.test(c) && (i === 0 || /\s/.test(s[i - 1]))) { const m = /^[-+]?\d+(\.\d+)?([eE][-+]?\d+)?%?(?=\s|$)/.exec(s.slice(i)); if (!m) throw new Error('数がおかしい ' + s.slice(i, i + 20)); tok.push(+m[0]); i += m[0].length; continue; }
    i++;
  }
  const next = t => { const v = tok.shift(); if (typeof v !== t) throw new Error(`${t} のはずが ${JSON.stringify(v)}`); return v; }, g = { xmin: next('number'), xmax: next('number') }; if (next('object').flag !== 'exists') throw new Error('層がない');
  g.tiers = Array.from({ length: next('number') }, () => { const t = { cls: next('string'), name: next('string'), xmin: next('number'), xmax: next('number') }; if (t.cls !== 'IntervalTier') throw new Error(t.cls); t.intervals = Array.from({ length: next('number') }, () => ({ xmin: next('number'), xmax: next('number'), text: next('string') })); return t; });
  if (tok.length) throw new Error('余りがある'); return g;
}
