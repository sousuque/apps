// 小さな道具：DOM・数値・ファイル

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join("");
export const r2 = v => Math.round(v * 100) / 100;
export const isMac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || "");
export const icon = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;

/** 要素を作る。on◯◯ は聞き手、html は中身、ほかは属性 */
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "html") e.innerHTML = v;
    else if (k === "value") e.value = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
}

/** キーの表示。Mac では ⌘⇧Z の形にする */
export function keyLabel(k) {
  if (!k || !isMac) return k || "";
  return k.replace("Ctrl+", "⌘").replace("Shift+", "⇧").replace("Alt+", "⌥");
}

/** 四則計算。全角の数字も受け付ける。読めなければ null */
export function calc(str) {
  const t = String(str).replace(/[０-９．＋－＊／（）]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[,\s]/g, "");
  let i = 0;
  const num = () => {
    if (t[i] === "(") { i++; const v = sum(); if (t[i++] !== ")") throw 0; return v; }
    if (t[i] === "-") { i++; return -num(); }
    const m = /^\d*\.?\d+|^\d+\.?/.exec(t.slice(i)); if (!m) throw 0;
    i += m[0].length; return +m[0];
  };
  const mul = () => { let v = num(); while (t[i] === "*" || t[i] === "/") { const o = t[i++], w = num(); v = o === "*" ? v * w : v / w; } return v; };
  const sum = () => { let v = mul(); while (t[i] === "+" || t[i] === "-") { const o = t[i++], w = mul(); v = o === "+" ? v + w : v - w; } return v; };
  try { const v = sum(); return i === t.length && isFinite(v) ? v : null; } catch { return null; }
}

export function fmtBytes(n) {
  if (n < 1024) return n + " B";
  if (n < 1048576) return Math.round(n / 1024) + " KB";
  if (n < 1073741824) return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + " MB";
  return (n / 1073741824).toFixed(n < 107374182400 ? 1 : 0) + " GB";
}
const p2 = n => String(n).padStart(2, "0");
export function fmtDate(t) {
  const d = new Date(t);
  return `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}
export const safeName = n => (n || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(0, 120) || "無題";

export function download(blob, name) {
  const a = h("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/** ファイルを選ぶ窓を開く */
export function pickFiles(accept, multiple = true) {
  return new Promise(res => {
    const i = h("input", { type: "file", accept, multiple, style: "display:none" });
    i.addEventListener("change", () => { res([...i.files]); i.remove(); });
    i.addEventListener("cancel", () => { res([]); i.remove(); });
    document.body.append(i); i.click();
  });
}

