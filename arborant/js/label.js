// 名前の書式。DOM を使わない
//   { x: 文字 } か { sc: 1（上付き）/ -1（下付き）, c } か { st: "i" / "b", c } の並びにする

const seg = new Intl.Segmenter("ja", { granularity: "grapheme" });
export const graphemes = s => Array.from(seg.segment(s), q => q.segment);
const push = (out, s) => { const l = out.at(-1); if (l && "x" in l) l.x += s; else out.push({ x: s }); };

/** bar が真なら、節の名前の終わり（と添え字の前）の ' をバーの記号 ′ にする */
export function parseLabel(raw, bar = false) {
  let i = 0;
  const group = inner => {
    const out = []; let d = 0;
    while (i < raw.length) {
      const c = raw[i];
      if (inner && c === "}" && !d) { i++; return out; }
      if (c === "\\" && i + 1 < raw.length) {
        const n = raw[i + 1];
        if ((n === "i" || n === "b") && raw[i + 2] === "{") { i += 3; out.push({ st: n, c: group(true) }); continue; }
        if (n === "0") { i += 2; push(out, "∅"); continue; }
        const ch = String.fromCodePoint(raw.codePointAt(i + 1)); i += 1 + ch.length; push(out, ch); continue;
      }
      if ((c === "_" || c === "^") && i + 1 < raw.length && raw[i + 1] !== "_" && raw[i + 1] !== "^") {
        const sc = c === "^" ? 1 : -1; i++;
        if (raw[i] === "{") { i++; out.push({ sc, c: group(true) }); continue; }
        if (raw[i] === "\\" && raw[i + 1] === "0") { i += 2; out.push({ sc, c: [{ x: "∅" }] }); continue; }
        if (raw[i] === "\\" && raw[i + 1]) i++;
        const g = graphemes(raw.slice(i, i + 32))[0]; i += g.length; out.push({ sc, c: [{ x: g }] }); continue;
      }
      if (inner) { if (c === "{") d++; else if (c === "}") d--; }
      if (bar && !inner && c === "'" && /^'+($|[_^])/.test(raw.slice(i))) { let n = 0; while (raw[i] === "'") { n++; i++; } push(out, ["", "′", "″", "‴"][n] || "′".repeat(n)); continue; }
      const ch = String.fromCodePoint(raw.codePointAt(i)); push(out, ch); i += ch.length;
    }
    return out;
  };
  return group(false);
}
export const plain = (raw, bar) => { const f = L => L.map(q => "x" in q ? q.x : f(q.c)).join(""); return f(parseLabel(raw, bar)); };
/** 図の節 n を読む */
export const labelOf = n => parseLabel(n.t, n.k === "n");
export const nameOf = n => plain(n.t, n.k === "n") || "（名前なし）";

/* ---------- 飾りを付け外しする（t の形のまま扱う） ---------- */
const whole = (t, m) => { if (!t.startsWith(`\\${m}{`) || !t.endsWith("}")) return false; let d = 0; for (let i = 0; i < t.length; i++) { if (t[i] === "\\" && !(/[ib]/.test(t[i + 1]) && t[i + 2] === "{")) { i++; continue; } if (t[i] === "{") d++; else if (t[i] === "}" && !--d) return i === t.length - 1; } return false; };
export const hasStyle = (t, m) => whole(t, m) || ["i", "b"].some(o => o !== m && whole(t, o) && whole(t.slice(3, -1), m));
export function toggleStyle(t, m) {
  if (whole(t, m)) return t.slice(3, -1);
  const o = m === "i" ? "b" : "i"; if (whole(t, o) && whole(t.slice(3, -1), m)) return `\\${o}{${t.slice(3, -1).slice(3, -1)}}`;
  return `\\${m}{${t}}`;
}
const BAR = /^(.*?)(['′″]*)((?:[_^](?:\{[^{}]*\}|[^{}]))*)$/s;
export const hasBar = t => !!BAR.exec(t)?.[2];
export function toggleBar(t) { const m = BAR.exec(t); return m ? m[1] + (m[2] ? "" : "'") + m[3] : t + "'"; }
