// 文字列と木。DOM を使わない（Node のテストでも同じものを使う）
//   節 { id, k: "n"（かっこの節）か "w"（語）, t: 名前（書式の付いた文字列）, tri: 三角形で省略, c: [子], g: グロス, s, e: 文字列での範囲, ls, le: 名前の範囲 }
//   t の中では、空白はそのまま、角かっこは \[ \] と書く。引用符は、書き出すときに必要なら付ける

const WS = /\s/;
const HEAVY = { "［": "[", "］": "]" };
class Bad extends Error { constructor(o) { super(o.msg); Object.assign(this, o); } }

/** 位置 → 行と文字目（1 から。絵文字なども 1 文字と数える） */
export function lineCol(src, at) {
  const head = src.slice(0, at), nl = head.lastIndexOf("\n");
  return { line: head.split("\n").length, col: [...head.slice(nl + 1)].length + 1 };
}
const where = (src, at) => { const { line, col } = lineCol(src, at); return `${line} 行目の ${col} 文字目`; };
const charAt = (s, i) => String.fromCodePoint(s.codePointAt(i));

/* 1 つの語か名前を読む。{ t, e, tri } を返す。label は、終わりの ^ を三角形の印として読む */
function readToken(src, i, label) {
  let t = "", q = -1; const start = i, open = [];
  const unclosed = () => new Bad({ code: "brace", at: open[0], len: 1, msg: `${where(src, open[0])}の { が閉じていません` });
  for (; i < src.length;) {
    const c = src[i];
    if (c === "\\") {
      const n = src[i + 1];
      if (n === undefined || n === "\n") { t += "\\\\"; i++; continue; }
      if ((n === "i" || n === "b") && src[i + 2] === "{") { t += "\\" + n + "{"; open.push(i + 2); i += 3; continue; }
      const ch = charAt(src, i + 1); t += WS.test(ch) ? " " : "\\" + ch; i += 1 + ch.length; continue;
    }
    if (c === '"') { if (i === start) { q = i; i++; continue; } if (q >= 0) { q = -1; i++; continue; } t += '\\"'; i++; continue; }
    if (c === "\n" || q < 0 && (c === "[" || c === "]" || !open.length && WS.test(c))) {
      if (q >= 0) break;
      if (open.length) throw unclosed();
      break;
    }
    if (c === "[" || c === "]") { t += "\\" + c; i++; continue; }
    if (WS.test(c)) { t += " "; i++; continue; }
    if (c === "_" || c === "^") {
      if (src[i + 1] === "{") { t += c + "{"; open.push(i + 1); i += 2; continue; }
      const n = src[i + 1], end = n === undefined || WS.test(n) || n === "[" || n === "]" || n === '"' && q >= 0;
      if (end) { if (c === "^" && label && q < 0 && !open.length) return { t, e: i + 1, tri: true }; t += "\\" + c; i++; continue; }
      t += c; i++; continue;
    }
    if (open.length) { if (c === "{") open.push(i); else if (c === "}") open.pop(); }
    t += c; i++;
  }
  if (q >= 0) throw new Bad({ code: "quote", at: q, len: 1, msg: `${where(src, q)}の " が閉じていません` });
  if (open.length) throw unclosed();
  return { t, e: i, tri: false };
}

/** 文字列を読む。{ tree } か { error: { code, msg, at, len, marks, need, line, col } } を返す */
export function parse(src) {
  try {
    const stack = []; let root = null, i = 0;
    while (i < src.length) {
      const c = src[i];
      if (WS.test(c)) { i++; continue; }
      if (c === "[") {
        if (!stack.length && root) throw new Bad({ code: "two", at: i, len: 1, msg: `${where(src, i)}から 2 つ目の木が始まっています。1 つの図に書ける木は 1 つです` });
        const n = { k: "n", t: "", tri: false, c: [], s: i, e: 0, ls: i + 1, le: i + 1 };
        if (stack.length) stack.at(-1).c.push(n); else root = n;
        stack.push(n); i++;
        while (i < src.length && WS.test(src[i])) i++;
        if (i < src.length && src[i] !== "[" && src[i] !== "]") { const r = readToken(src, i, true); n.t = r.t; n.tri = r.tri; n.ls = i; n.le = i = r.e; }
        continue;
      }
      if (c === "]") {
        if (!stack.length) throw new Bad({ code: "extra", at: i, len: 1, msg: `${where(src, i)}の ] が余っています。対応する [ がありません` });
        stack.pop().e = ++i; continue;
      }
      if (!stack.length) {
        const f = HEAVY[c]; let e = i; while (e < src.length && !WS.test(src[e]) && src[e] !== "[" && src[e] !== "]") e++;
        throw new Bad({ code: "outside", at: i, len: f ? 1 : e - i, msg: f ? `${where(src, i)}のかっこが全角です。半角の ${f} で書いてください` : root ? `${where(src, i)}の「${src.slice(i, e)}」が木の外にあります。] が多いか、置き場所が違います` : `${where(src, i)}の「${src.slice(i, e)}」の前に [ がありません。[S …] のように [ から始めてください` });
      }
      const r = readToken(src, i, false); stack.at(-1).c.push({ k: "w", t: r.t, tri: false, c: [], s: i, e: r.e, ls: i, le: r.e }); i = r.e;
    }
    if (stack.length) {
      const name = n => "[" + src.slice(n.ls, n.le), list = stack.slice(-3), more = stack.length - list.length;
      throw new Bad({ code: "missing", at: stack.at(-1).s, len: 1, need: stack.length, marks: stack.map(n => n.s), msg: `] が ${stack.length} つ足りません。${list.map(n => `${where(src, n.s)}の ${name(n)}`).join("、")}${more ? ` ほか ${more} つ` : ""} が閉じていません` });
    }
    if (!root) throw new Bad({ code: "empty", at: 0, len: 0, msg: "文字列がありません。[S [NP …] [VP …]] のように書いてください" });
    return { tree: root };
  } catch (e) {
    if (!(e instanceof Bad)) throw e;
    const { code, msg, at, len, need = 0, marks = [at] } = e;
    return { error: { code, msg, at, len, need, marks, ...lineCol(src, at) } };
  }
}

/** 入力欄に書いた名前を、t の形に整える。{ t, tri } */
export function cleanLabel(text, label = true) {
  let s = text.replace(/\s+/g, " ").trim(), tri = false;
  if (label && /(^|[^\\])(\\\\)*\^$/.test(s)) { tri = true; s = s.slice(0, -1).trimEnd(); }
  let t = "", d = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") {
      const n = s[i + 1]; if (n === undefined) { t += "\\\\"; continue; }
      if ((n === "i" || n === "b") && s[i + 2] === "{") { t += "\\" + n + "{"; d++; i += 2; continue; }
      const ch = charAt(s, i + 1); t += "\\" + ch; i += ch.length; continue;
    }
    if (c === "[" || c === "]" || c === '"') { t += "\\" + c; continue; }
    if (c === "_" || c === "^") {
      const n = s[i + 1];
      if (n === "{") { t += c + "{"; d++; i++; continue; }
      if (n === undefined || n === " ") { t += "\\" + c; continue; }
      t += c; continue;
    }
    if (d) { if (c === "{") d++; else if (c === "}") d--; }
    t += c;
  }
  return { t: t + "}".repeat(d), tri };
}

const token = t => t === "" || /\s/.test(t) ? `"${t}"` : t;
const head = n => (n.t === "" && !n.tri && n.c[0]?.k !== "w" ? "" : token(n.t)) + (n.tri ? "^" : "");
/** 木を 1 行の文字列にする */
export function toLine(n) {
  if (n.k === "w") return token(n.t);
  const h = head(n), k = n.c.map(toLine).join(" ");
  return "[" + h + (h && k ? " " : "") + k + "]";
}
/** 木を、字下げした文字列にする */
export function toPretty(n, pad = 0, max = 36) {
  const one = toLine(n);
  if (n.k === "w" || !n.c.some(c => c.k === "n") || one.length <= max && pad > 0 && depth(n) < 3) return one;
  const sp = "\n" + " ".repeat(pad + 2);
  return "[" + head(n) + n.c.map(c => sp + toPretty(c, pad + 2, max)).join("") + "]";
}
export const toText = (n, pretty) => pretty ? toPretty(n) : toLine(n);

/* ---------- 木をたどる ---------- */
export function* walk(n, parent = null, index = 0) { yield { node: n, parent, index }; for (let i = 0; i < n.c.length; i++) yield* walk(n.c[i], n, i); }
export const depth = n => 1 + Math.max(0, ...n.c.map(depth));
export const find = (root, id) => { for (const r of walk(root)) if (r.node.id === id) return r; return null; };
export const has = (n, id) => { for (const r of walk(n)) if (r.node.id === id) return true; return false; };
export const words = root => [...walk(root)].filter(r => r.node.k === "w").map(r => r.node);
/** 位置 at を含む、いちばん内側の節 */
export function nodeAt(root, at) {
  if (at < root.s || at > root.e) return null;
  for (const c of root.c) if (at >= c.s && at <= c.e) return nodeAt(c, at) || c;
  return root;
}
/** 比べるための形（番号と範囲を除く） */
export const shapeOf = n => [n.k, n.t, !!n.tri, n.c.map(shapeOf)];

/** 番号のない節に、新しい番号を付ける。fig.nid が次の番号 */
export function number(fig, root = fig.tree) { fig.nid ||= 1; for (const { node } of walk(root)) if (!node.id) node.id = "n" + fig.nid++; return root; }

/** 書き直した文字列の木に、前の木の番号とグロスを引き継ぐ。矢印や選択が外れないようにするため */
export function carry(old, neu) {
  if (!old) return neu;
  const keys = new Map(), key = n => { let k = keys.get(n); if (k == null) keys.set(n, k = toLine(n)); return k; };
  const taken = new Set(), done = new Set();
  const pair = (o, n) => { if (taken.has(o) || done.has(n)) return false; taken.add(o); done.add(n); n.id = o.id; if (o.g && n.k === "w") n.g = o.g; return true; };
  const whole = (o, n) => { pair(o, n); o.c.forEach((c, i) => whole(c, n.c[i])); };
  const table = root => { const m = new Map(); for (const { node } of walk(root)) if (node.c.length) { const k = key(node); m.set(k, m.has(k) ? null : node); } return m; };
  /* 1 まとまりごと残っている所（移しただけ、上に節を足しただけの所） */
  const A = table(old), B = table(neu);
  (function dig(n) { const k = key(n), o = n.c.length && B.get(k) === n && A.get(k); if (o) whole(o, n); else n.c.forEach(dig); })(neu);
  /* 残りは、上から順に、同じ所にあるものどうしを組にする */
  const kids = (a, b) => {
    const eq = (x, y, f) => !taken.has(x) && !done.has(y) && x.k === y.k && f(x, y), links = [];
    const lcs = (a0, a1, b0, b1, f) => {
      const n = a1 - a0, m = b1 - b0; if (n <= 0 || m <= 0) return [];
      const T = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = eq(a[a0 + i], b[b0 + j], f) ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
      const out = []; let i = 0, j = 0;
      while (i < n && j < m) if (eq(a[a0 + i], b[b0 + j], f)) { out.push([a0 + i++, b0 + j++]); } else if (T[i + 1][j] >= T[i][j + 1]) i++; else j++;
      return out;
    };
    const steps = [(x, y) => key(x) === key(y), (x, y) => x.t === y.t, () => true];
    (function fill(a0, a1, b0, b1, s) {
      if (s === steps.length) return; let p = a0, q = b0;
      for (const [i, j] of [...lcs(a0, a1, b0, b1, steps[s]), [a1, b1]]) { fill(p, i, q, j, s + 1); if (i < a1 && j < b1) links.push([a[i], b[j]]); p = i + 1; q = j + 1; }
    })(0, a.length, 0, b.length, 0);
    for (const [o, n] of links) if (pair(o, n)) kids(o.c, n.c);
  };
  if (!taken.has(old) && !done.has(neu)) pair(old, neu);
  kids(old.c, neu.c);
  /* 親が変わって組にならなかった語を、同じ文字のものが 1 つずつなら結ぶ */
  const left = [...walk(old)].map(r => r.node).filter(n => !taken.has(n)), rest = [...walk(neu)].map(r => r.node).filter(n => !done.has(n));
  for (const n of rest) { const c = left.filter(o => !taken.has(o) && o.k === n.k && o.t === n.t); if (c.length === 1 && rest.filter(x => x.k === n.k && x.t === n.t).length === 1) pair(c[0], n); }
  return neu;
}

/* ---------- 図での編集。どれも root を書き換え、選ぶべき節を返す ---------- */
const node = (t, k = "n", c = []) => ({ k, t, tri: false, c });
export function addChild(root, id, t = "X", at) { const { node: p } = find(root, id), n = node(t); p.k = "n"; delete p.g; p.c.splice(at ?? p.c.length, 0, n); return n; }
export function addSibling(root, id, side = 1, t = "X") { const r = find(root, id); if (!r.parent) return null; const n = node(t); r.parent.c.splice(r.index + (side > 0 ? 1 : 0), 0, n); return n; }
/** 節の上に、新しい親をはさむ。頂点なら、新しい頂点になる。{ root, node } */
export function addParent(root, id, t = "X") { const r = find(root, id), n = node(t, "n", [r.node]); if (!r.parent) return { root: n, node: n }; r.parent.c[r.index] = n; return { root, node: n }; }
export function remove(root, id) { const r = find(root, id); if (!r?.parent) return null; r.parent.c.splice(r.index, 1); return r.parent.c[r.index] || r.parent.c[r.index - 1] || r.parent; }
/** 節だけを外し、子を親につなぐ */
export function lift(root, id) { const r = find(root, id); if (!r.parent && r.node.c.length !== 1 || !r.node.c.length) return null; if (!r.parent) return { root: r.node.c[0], node: r.node.c[0] }; r.parent.c.splice(r.index, 1, ...r.node.c); return { root, node: r.node.c[0] }; }
export const canMove = (root, id, to) => { const r = find(root, id); return !!r?.parent && !has(r.node, to); };
/** 節を、to の at 番目の子にする */
export function move(root, id, to, at) {
  if (!canMove(root, id, to)) return null;
  const r = find(root, id), p = find(root, to).node; r.parent.c.splice(r.index, 1);
  if (p === r.parent && at != null && at > r.index) at--;
  p.k = "n"; delete p.g; p.c.splice(at ?? p.c.length, 0, r.node); return r.node;
}
/** 左右の兄弟と入れ替える */
export function swap(root, id, d) { const r = find(root, id), j = r.index + d; if (!r.parent || j < 0 || j >= r.parent.c.length) return null; const c = r.parent.c;[c[r.index], c[j]] = [c[j], c[r.index]]; return r.node; }

/* ---------- 添え字と痕跡 ---------- */
const INDEX = /(?:_([a-z])|_\{([a-z])\})$/;
export const indexOf = t => { const m = INDEX.exec(t); return m ? m[1] || m[2] : ""; };
export const setIndex = (t, i) => t.replace(INDEX, "") + (i ? "_" + i : "");
/** まだ使っていない添え字（i, j, k, …） */
export function freeIndex(root) { const used = new Set([...walk(root)].map(r => indexOf(r.node.t))); return [..."ijklmnopqrstuvwxyzabcdefgh"].find(c => !used.has(c)) || "i"; }
/** 節を動かし、元の場所に痕跡 t を残す。to に子がなければ、その節と入れ替える。{ moved, trace } */
export function moveWithTrace(root, id, to) {
  if (!canMove(root, id, to)) return null;
  const r = find(root, id), d = find(root, to); if (!d.parent && !d.node.c.length) return null;
  const n = r.node, ix = indexOf(n.t) || freeIndex(root), tr = node("t_" + ix, "w"), base = n.t.replace(INDEX, "");
  r.parent.c[r.index] = n.k === "w" ? tr : node(base, "n", [tr]);
  n.t = setIndex(n.t, ix);
  if (d.node.c.length) d.node.c.unshift(n); else d.parent.c[d.parent.c.indexOf(d.node)] = n;
  return { moved: n, trace: n.k === "w" ? tr : find(root, id) && tr };
}
