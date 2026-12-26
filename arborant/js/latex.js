// LaTeX（forest）にする。LuaLaTeX と XeLaTeX の両方で組版できる形にする
import { parseLabel, labelOf } from "./label.js";
import { walk } from "./tree.js";

/* 特別な意味を持つ記号と、書体によっては出ない記号 */
const M = { "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", "$": "\\$", "&": "\\&", "#": "\\#", "%": "\\%", "_": "\\_", "^": "\\textasciicircum{}", "~": "\\textasciitilde{}", "'": "\\textquotesingle{}", "`": "\\textasciigrave{}", '"': "\\textquotedbl{}", "<": "\\textless{}", ">": "\\textgreater{}", "|": "\\textbar{}",
  "′": "\\ensuremath{'}", "″": "\\ensuremath{''}", "‴": "\\ensuremath{'''}", "∅": "\\ensuremath{\\varnothing}", "→": "\\ensuremath{\\rightarrow}", "←": "\\ensuremath{\\leftarrow}", "↑": "\\ensuremath{\\uparrow}", "↓": "\\ensuremath{\\downarrow}", "↔": "\\ensuremath{\\leftrightarrow}", "⇒": "\\ensuremath{\\Rightarrow}", "√": "\\ensuremath{\\surd}", "∀": "\\ensuremath{\\forall}", "∃": "\\ensuremath{\\exists}", "λ": "\\ensuremath{\\lambda}", "∈": "\\ensuremath{\\in}", "≠": "\\ensuremath{\\neq}" };
export const texText = s => [...s].map(c => M[c] ?? (/\s/.test(c) ? " " : c)).join("").replace(/-(?=-)/g, "-\\kern0pt{}");
const tex = ast => ast.map(q => "x" in q ? texText(q.x) : q.sc ? `\\text${q.sc > 0 ? "super" : "sub"}script{${tex(q.c)}}` : `\\text${q.st === "i" ? "it" : "bf"}{${tex(q.c)}}`).join("");
export const texLabel = raw => tex(parseLabel(raw)), texNode = n => tex(labelOf(n));
const pt = v => (Math.round(v * 75) / 100) + "pt", hex = c => c.slice(1).toUpperCase();

/** 1 つの図。lay は配置の結果（矢印の深さと、付ける語を決めるのに使う） */
export function forest(fig, lay, { number = "" } = {}) {
  const st = lay.st, names = new Map(), at = new Map(), flat = n => n.c.flatMap(c => c.k === "w" || !c.c.length ? [c] : flat(c));
  /* 図に出る葉。省略した中の語は、三角形の下の 1 つの節にまとまる */
  const rep = new Map(); (function go(n) { if (n.tri) { const L = flat(n); for (const { node } of walk(n)) if (node !== n) rep.set(node.id, L[0]?.id || n.id); return; } n.c.forEach(go); })(fig.tree);
  const leafNear = (id, x) => { const n = [...walk(fig.tree)].find(q => q.node.id === id).node, L = n.c.length ? flat(n) : [n]; const best = L.filter(q => lay.nodes.has(q.id)).sort((a, b) => Math.abs(lay.nodes.get(a.id).cx - x) - Math.abs(lay.nodes.get(b.id).cx - x))[0] || n; return rep.get(best.id) || best.id; };
  const nameFor = id => { if (!names.has(id)) names.set(id, "node" + (names.size + 1)); return names.get(id); };
  for (const a of lay.arrows) { const f = fig.arrows.find(q => q.id === a.id), up = id => { let k = id; while (k && !lay.nodes.has(k)) k = [...walk(fig.tree)].find(q => q.node.id === k)?.parent?.id; return k; }; at.set(a.id, [nameFor(leafNear(up(f.from), a.x1)), nameFor(leafNear(up(f.to), a.x2))]); }
  const opt = (L, id) => { if (names.has(id)) L.push("name=" + names.get(id)); return L.length ? ", " + L.join(", ") : ""; };
  const word = (list, o) => { const s = list.map(texNode).join(" "), g = list.some(n => n.g) ? "\\\\" + `{\\small ${list.map(n => n.g ? texLabel(n.g) : "").filter(Boolean).join(" ")}}` : ""; return `{${s}${g}}` + opt([...o], list[0]?.id); };
  /* 葉を最下段にそろえるときは、途中の段に大きさのない節をはさんで、枝の通り道を空ける（tier は、深い図の XeLaTeX で失敗する） */
  const bottom = st.leaf === "bottom", drop = (s, d) => { for (let k = d; k < lay.deep; k++) s = `[, pass ${s}]`; return s; };
  const out = (n, d, root) => {
    const sp = "\n" + "  ".repeat(d + 2); if (n.k === "w") return (bottom ? q => drop(q, d) : q => q)(`[${word([n], st.leafInk !== st.ink ? ["text=leafink"] : [])}]`);
    const o = root ? ["baseline"] : [], L = n.tri ? flat(n) : null;
    if (n.tri && bottom && d + 1 < lay.deep) o.push("fit=band");
    if (n.t === "" && n.c.length) o.push("pass");
    return (bottom && !n.c.length && !n.tri ? q => drop(q, d) : q => q)( `[{${texNode(n)}}${opt(o, n.id)}${n.tri ? sp + `[${word(L, ["roof", ...(bottom && d + 1 < lay.deep ? [`l=${pt(lay.base[lay.deep] - lay.base[d])}`] : []), ...(st.leafInk !== st.ink ? ["text=leafink"] : [])])}]` : n.c.map(c => sp + out(c, d + 1)).join("")}]`);
  };
  const body = out(fig.tree, 0, true); let s = body.includes(", pass") ? `\\forestset{pass/.style={content={\\strut}, inner xsep=0pt, tikz={\\draw[edgeink, line width=${pt(st.line)}] (.north) -- (.south);}}}%\n` : "";
  const cols = [["ink", st.ink], ["edgeink", st.edge], ["arrowink", st.arrow], ["leafink", st.leafInk]].map(([k, c]) => `\\definecolor{${k}}{HTML}{${hex(c)}}`).join("%\n");
  s += `\\begin{forest}\n  for tree={text=ink, align=center, parent anchor=south, child anchor=north, l sep=2pt, s sep=${pt(st.gapX)}, inner sep=1.5pt, edge={edgeink, line width=${pt(st.line)}}},\n  ${lay.base.slice(1).map((y, i) => `for level=${i + 1}{l=${pt(y - lay.base[i])}}`).join(", ")}${lay.deep ? "," : ""}\n  ${body}\n`;
  for (const a of lay.arrows) { const f = fig.arrows.find(q => q.id === a.id), [p, q] = at.get(a.id); s += `  \\draw[${a.both ? "<->" : "->"}, arrowink, line width=${pt(st.line)}${a.dash ? ", dashed" : ""}] (${p}.south) -- (${p}.south |- 0,${pt(lay.base[0] - a.yb)}) .. controls +(0,-${pt(a.c - a.yb)}) and +(0,-${pt(a.c - a.yb)}) .. ${f.label ? `node[midway, below, font=\\small]{${texLabel(f.label)}} ` : ""}(${q}.south |- 0,${pt(lay.base[0] - a.yb)}) -- (${q}.south);\n`; }
  s += "\\end{forest}%"; const wide = lay.box.w * .75 > 470; if (wide) s = `\\resizebox{${number ? ".9" : ""}\\textwidth}{!}{%\n${s}\n}%`;
  const trans = (fig.trans || "").split("\n").filter(t => t.trim()).map(t => texLabel(t.trim()));
  return `{${cols}%\n\\fontsize{${Math.round(st.size * 75) / 100}}{${Math.round(st.size * 90) / 100}}\\selectfont${st.latin === "sans" ? "\\sffamily" : ""}\n\\noindent${number ? texText(number) + "\\quad%\n" : "%\n"}${s}\n${trans.length ? "\\par\\medskip\\noindent " + trans.join("\\par\\noindent ") + "\n" : ""}\\par}`;
}
/** 文書全体。list = [{ fig, lay, number }] */
export function toLatex(list, { full = true, title = "" } = {}) {
  const st = list[0].lay.st, body = list.map(q => forest(q.fig, q.lay, q)).join("\n\\bigskip\n\n"), J = st.ja === "gothic" ? "HaranoAjiGothic" : "HaranoAjiMincho";
  const need = `\\usepackage{iftex}
\\usepackage{amsmath,amssymb}
\\usepackage{graphicx,xcolor}
\\usepackage[linguistics]{forest}
\\usepackage{fontspec}
% 国際音声記号も出る欧文の書体
\\setmainfont{LibertinusSerif}[Extension=.otf, UprightFont=*-Regular, BoldFont=*-Bold, ItalicFont=*-Italic, BoldItalicFont=*-BoldItalic]
\\setsansfont{LibertinusSans}[Extension=.otf, UprightFont=*-Regular, BoldFont=*-Bold, ItalicFont=*-Italic]
\\ifLuaTeX
  \\usepackage{luatexja-fontspec}
  \\setmainjfont{${J}}[Extension=.otf, UprightFont=*-${"Regular"}, BoldFont=HaranoAjiGothic-Medium, ItalicFont=*-Regular, BoldItalicFont=HaranoAjiGothic-Medium]
  \\setsansjfont{${J}}[Extension=.otf, UprightFont=*-Regular, BoldFont=HaranoAjiGothic-Medium, ItalicFont=*-Regular, BoldItalicFont=HaranoAjiGothic-Medium]
\\else
  \\usepackage{xeCJK}
  \\setCJKmainfont{${J}}[Extension=.otf, UprightFont=*-Regular, BoldFont=HaranoAjiGothic-Medium, ItalicFont=*-Regular, BoldItalicFont=HaranoAjiGothic-Medium]
  \\setCJKsansfont{${J}}[Extension=.otf, UprightFont=*-Regular, BoldFont=HaranoAjiGothic-Medium, ItalicFont=*-Regular, BoldItalicFont=HaranoAjiGothic-Medium]
\\fi`;
  if (!full) return `% 前書き（\\begin{document} の前）に、次が必要です\n${need.split("\n").map(l => (l.startsWith("%") ? "" : "% ") + l).join("\n")}\n\n${body}\n`;
  return `% ${title.replace(/[\r\n]+/g, " ")}\n% Arborant で作成。LuaLaTeX か XeLaTeX で組版してください（pdfLaTeX・upLaTeX では組版できません）\n\\documentclass{article}\n\\usepackage[a4paper,margin=20mm]{geometry}\n${need}\n\\pagestyle{empty}\n\\begin{document}\n${body}\n\\end{document}\n`;
}
