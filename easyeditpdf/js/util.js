// 小さな道具：DOM・数値・ファイル

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join("");
export const r2 = v => Math.round(v * 100) / 100;
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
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

const SVGNS = "http://www.w3.org/2000/svg";
export function s(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  e.append(...kids);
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

/**
 * ページの範囲を読む。「1-3, 5」→ [[0,1,2],[4]]。「3-」は最後まで。読めなければ null
 */
export function parseRanges(str, max) {
  const t = str.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[、，；;]/g, ",").replace(/[～〜ー－–—~]/g, "-").replace(/\s/g, "");
  const parts = t.split(",").filter(Boolean);
  if (!parts.length) return null;
  const out = [];
  for (const p of parts) {
    const m = /^(\d+)?(-)?(\d+)?$/.exec(p);
    if (!m || (!m[1] && !m[3])) return null;
    const a = m[1] ? +m[1] : 1, b = m[2] ? (m[3] ? +m[3] : max) : a;
    if (a < 1 || b < 1 || a > max || b > max) return null;
    const g = [];
    if (a <= b) for (let i = a; i <= b; i++) g.push(i - 1); else for (let i = a; i >= b; i--) g.push(i - 1);
    out.push(g);
  }
  return out;
}

export function fmtBytes(n) {
  if (n < 1024) return n + " B";
  if (n < 1048576) return Math.round(n / 1024) + " KB";
  return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + " MB";
}
const p2 = n => String(n).padStart(2, "0");
export function fmtDate(t) {
  const d = new Date(t);
  return `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}
export const DATE_FORMATS = {
  ja: d => `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`,
  slash: d => `${d.getFullYear()}/${p2(d.getMonth() + 1)}/${p2(d.getDate())}`,
  dot: d => `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}`,
  wareki: d => new Intl.DateTimeFormat("ja-JP-u-ca-japanese", { era: "long", year: "numeric", month: "long", day: "numeric" }).format(d),
};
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

/* ---------- ZIP（圧縮なし。PDF と画像はもう圧縮されているため） ---------- */
let CRC;
function crc32(b) {
  if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function makeZip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  for (const f of files) {
    const nm = enc.encode(f.name), crc = crc32(f.data), n = f.data.length;
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x800, true);
    head.setUint16(10, time, true); head.setUint16(12, date, true); head.setUint32(14, crc, true);
    head.setUint32(18, n, true); head.setUint32(22, n, true); head.setUint16(26, nm.length, true);
    parts.push(head.buffer, nm, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
    c.setUint32(20, n, true); c.setUint32(24, n, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    cen.push(c.buffer, nm); off += 30 + nm.length + n;
  }
  const cl = cen.reduce((a, b) => a + b.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, e.buffer], { type: "application/zip" });
}

/* ---------- 画像 ---------- */
/** JPEG から EXIF・XMP・IPTC を外し、向きを返す。ICC と Adobe の印は残す */
export function cleanJpeg(b) {
  const keep = [b.subarray(0, 2)]; let i = 2, ori = 1;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1]; if (m === 0xff) { i++; continue; }
    if (m === 0xda) break;
    const len = b[i + 2] << 8 | b[i + 3], seg = b.subarray(i, i + 2 + len);
    if (m === 0xe1 && String.fromCharCode(...seg.subarray(4, 8)) === "Exif") ori = exifOri(seg.subarray(10)) || ori;
    const drop = (m >= 0xe1 && m <= 0xef && m !== 0xe2 && m !== 0xee) || m === 0xfe;
    if (!drop) keep.push(seg);
    i += 2 + len;
  }
  keep.push(b.subarray(i));
  const out = new Uint8Array(keep.reduce((a, x) => a + x.length, 0)); let o = 0;
  for (const k of keep) { out.set(k, o); o += k.length; }
  return { bytes: out, ori };
}
function exifOri(t) {
  try {
    const d = new DataView(t.buffer, t.byteOffset, t.byteLength), le = d.getUint16(0) === 0x4949, p = d.getUint32(4, le), n = d.getUint16(p, le);
    for (let i = 0; i < n; i++) if (d.getUint16(p + 2 + i * 12, le) === 0x112) return d.getUint16(p + 2 + i * 12 + 8, le);
  } catch { /* 読めない EXIF は無視する */ }
  return 1;
}
export const canvasBlob = (c, type, q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error("画像にできませんでした")), type, q));

/** 画像ファイルを、PDF に入れられる PNG / JPEG にそろえる */
export async function normalizeImage(file) {
  const raw = new Uint8Array(await file.arrayBuffer());
  const jpg = raw[0] === 0xff && raw[1] === 0xd8, png = raw[0] === 0x89 && raw[1] === 0x50;
  if (jpg) {
    const { bytes, ori } = cleanJpeg(raw);
    const bm = await createImageBitmap(new Blob([raw], { type: "image/jpeg" }), { imageOrientation: "from-image" });
    const w = bm.width, hh = bm.height;
    if (ori === 1) { bm.close(); return { bytes, type: "image/jpeg", w, h: hh }; }
    return redraw(bm, "image/jpeg", .93);
  }
  const bm = await createImageBitmap(new Blob([raw], { type: file.type || "image/png" }));
  if (png) { const o = { bytes: cleanPng(raw), type: "image/png", w: bm.width, h: bm.height }; bm.close(); return o; }
  return redraw(bm, "image/png");
}
async function redraw(bm, type, q) {
  const c = h("canvas"); c.width = bm.width; c.height = bm.height; c.getContext("2d").drawImage(bm, 0, 0); bm.close();
  return { bytes: new Uint8Array(await (await canvasBlob(c, type, q)).arrayBuffer()), type, w: c.width, h: c.height };
}
/** PNG の文字情報（作成者・位置など）を外す */
function cleanPng(b) {
  const keep = [b.subarray(0, 8)], d = new DataView(b.buffer, b.byteOffset, b.byteLength); let i = 8;
  while (i + 12 <= b.length) {
    const n = d.getUint32(i), t = String.fromCharCode(...b.subarray(i + 4, i + 8));
    if (!["tEXt", "zTXt", "iTXt", "eXIf", "tIME"].includes(t)) keep.push(b.subarray(i, i + 12 + n));
    i += 12 + n; if (t === "IEND") break;
  }
  const out = new Uint8Array(keep.reduce((a, x) => a + x.length, 0)); let o = 0;
  for (const k of keep) { out.set(k, o); o += k.length; }
  return out;
}
