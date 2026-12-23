"use strict";
/* 小さな関数。ほかのファイルはすべてこれを使う */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const icon = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => { const a = crypto.getRandomValues(new Uint8Array(9)); return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_"); };
const round2 = v => Math.round(v * 100) / 100;
const debounce = (f, ms) => { let t = 0; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const nextFrame = () => new Promise(r => setTimeout(r, 0));
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || "");
const REDUCED = matchMedia("(prefers-reduced-motion:reduce)");
const COARSE = matchMedia("(pointer:coarse)");
const keyLabel = k => IS_MAC ? k.replace(/Ctrl\+/g, "⌘").replace(/Shift\+/g, "⇧").replace(/Alt\+/g, "⌥") : k;

/* 端末に覚える設定。名前は「ideacanvas.項目名」 */
const pref = {
  get(k, d) { try { const v = localStorage.getItem("ideacanvas." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("ideacanvas." + k, JSON.stringify(v)); } catch (e) { /* 覚えられなくても動く */ } }
};

/* お知らせ：ふつう 2.6 秒、失敗 6 秒 */
function toast(msg, err) {
  const t = document.createElement("div");
  t.className = "toast" + (err ? " err" : ""); t.textContent = msg;
  $("#toasts").append(t); setTimeout(() => t.remove(), err ? 6000 : 2600);
}

/* 数値欄の四則計算。全角も受け付ける */
function calc(s) {
  s = String(s).replace(/[０-９．＋－＊／（）]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[,\s]/g, ""); let i = 0;
  const num = () => { if (s[i] === "(") { i++; const v = sum(); if (s[i++] !== ")") throw 0; return v; } if (s[i] === "-") { i++; return -num(); } if (s[i] === "+") { i++; return num(); } const m = /^\d*\.?\d+|^\d+\.?/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return +m[0]; };
  const mul = () => { let v = num(); while (s[i] === "*" || s[i] === "/") { const o = s[i++], w = num(); v = o === "*" ? v * w : v / w; } return v; };
  const sum = () => { let v = mul(); while (s[i] === "+" || s[i] === "-") { const o = s[i++], w = mul(); v = o === "+" ? v + w : v - w; } return v; };
  try { const v = sum(); return i === s.length && isFinite(v) ? v : null; } catch (e) { return null; }
}

/* ---------- 色。作品の色は "#rrggbb"・"#rrggbbaa"・"none" のどれか ---------- */
const isColor = c => c === "none" || /^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(c);
const hex2 = v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0");
const rgbHex = (r, g, b, a = 1) => "#" + hex2(r) + hex2(g) + hex2(b) + (a < 1 ? hex2(a * 255) : "");
function hexRgb(h) {
  if (h === "none") return { r: 255, g: 255, b: 255, a: 0 };
  const n = i => parseInt(h.slice(i, i + 2), 16);
  return { r: n(1), g: n(3), b: n(5), a: h.length > 7 ? n(7) / 255 : 1 };
}
function parseHex(s) {
  s = s.trim().replace(/[Ａ-Ｆａ-ｆ０-９＃]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(s)) s = [...s].map(c => c + c).join("");
  return /^[0-9a-f]{6}([0-9a-f]{2})?$/.test(s) ? "#" + s : null;
}
const rgbText = h => { const c = hexRgb(h); return `rgb(${c.r}, ${c.g}, ${c.b})`; };
const luma = h => { const { r, g, b } = hexRgb(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
function rgbHsv({ r, g, b }) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  let h = 0; if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: mx ? d / mx : 0, v: mx };
}
function hsvRgb({ h, s, v }) {
  const f = n => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); };
  return { r: Math.round(f(5)), g: Math.round(f(3)), b: Math.round(f(1)) };
}

/* ---------- ファイル ---------- */
function download(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const safeName = s => (String(s).replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim().replace(/^\.+/, "") || "無題").slice(0, 80);
const fmtDate = t => { const d = new Date(t), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const fmtSize = b => b < 1e6 ? Math.max(1, Math.round(b / 1e3)) + " KB" : b < 1e9 ? (b / 1e6).toFixed(1) + " MB" : (b / 1e9).toFixed(2) + " GB";
const blobDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
const canvasBlob = (c, type = "image/png", q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error("toBlob")), type, q));
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const a = document.createElement("textarea"); a.value = t; a.style.cssText = "position:fixed;opacity:0"; document.body.append(a); a.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (x) { /* 下で知らせる */ } a.remove(); return ok;
  }
}
