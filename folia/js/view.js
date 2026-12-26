// 見る：紙面だけを画面いっぱいに出す
import { $, clamp } from "./util.js";
import { S, spreads, slots, layout } from "./state.js";
import { nosLabel, hashOf } from "./geom.js";
import { paint } from "./draw.js";
import { face } from "./faces.js";
import { bestOf } from "./thumbs.js";

let on = false, i = 0, back = null, wait = 0;
/** 画面が縦長なら 1 ページずつ、横長なら見開き */
const single = () => innerHeight > innerWidth && innerWidth <= 900;
const steps = () => single() ? slots().flatMap(s => s.page.span === 2 ? [{ nos: [s.no, s.no + 1], faces: [{ slot: s, dx: 0 }], w: S.book.size.w * 2 }] : [{ nos: [s.no], faces: [{ slot: s, dx: 0 }], w: S.book.size.w }]) : spreads().map(sp => sp.wide ? { nos: sp.nos, faces: [{ slot: sp.wide, dx: 0 }], w: S.book.size.w * 2 } : { nos: sp.nos, faces: [sp.L && { slot: sp.L, dx: 0 }, sp.R && { slot: sp.R, dx: S.book.size.w }].filter(Boolean), w: S.book.size.w * 2 });
export const isOpen = () => on;
export function open(no = 1) { if (!S.book.pages.length) return false; back = document.activeElement; on = true; const L = steps(); i = Math.max(0, L.findIndex(q => q.nos.includes(no))); $("#show").hidden = false; $("#showx").focus(); draw(); return true; }
export function close() { if (!on) return; on = false; $("#show").hidden = true; back?.focus?.(); S.spread = Math.min(S.spread, spreads().length - 1); }
export function go(d) { const L = steps(); i = clamp(i + d, 0, L.length - 1); draw(); }
function draw() {
  if (!on) return; const L = steps(); i = clamp(i, 0, L.length - 1); const q = L[i], c = $("#showc"), dpr = devicePixelRatio || 1, W = innerWidth, H = innerHeight, p = W > 900 ? 56 : 12, z = Math.min((W - p * 2) / q.w, (H - 88) / S.book.size.h), ox = (W - q.w * z) / 2, oy = (H - S.book.size.h * z) / 2; c.width = W * dpr; c.height = H * dpr; const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
  const again = () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0; draw(); }); };
  for (const f of q.faces) { const l = layout(f.slot); if (l.wait.length) setTimeout(again, 120); x.setTransform(z * dpr, 0, 0, z * dpr, (ox + f.dx * z) * dpr, oy * dpr); x.save(); x.beginPath(); x.rect(0, 0, l.W, l.H); x.clip(); paint(x, l.ops, face, ph => { const b = bestOf(hashOf(ph), "m", again); return b && { src: b }; }); x.restore(); }
  const r = S.book.bind === "right"; $("#shown").textContent = `${nosLabel(q.nos)} / ${slots().length ? slots().at(-1).no + slots().at(-1).page.span - 1 : 0}`; $("#showl").disabled = r ? i >= L.length - 1 : i <= 0; $("#showr").disabled = r ? i <= 0 : i >= L.length - 1;
}
const side = d => go(S.book.bind === "right" ? -d : d); // d は、右へなら 1
export function key(e) { const k = e.key; if (k === "Escape" || k === "f" || k === "F") close(); else if (k === "ArrowRight") side(1); else if (k === "ArrowLeft") side(-1); else if (["PageDown", " ", "ArrowDown", "Enter"].includes(k)) go(1); else if (["PageUp", "ArrowUp"].includes(k)) go(-1); else if (k === "Home") go(-1e4); else if (k === "End") go(1e4); else return; e.preventDefault(); }
export function init() {
  $("#showx").addEventListener("click", close); $("#showl").addEventListener("click", () => side(-1)); $("#showr").addEventListener("click", () => side(1)); addEventListener("resize", draw); let x0 = null; const c = $("#showc");
  c.addEventListener("pointerdown", e => { x0 = [e.clientX, e.pointerType]; }); c.addEventListener("pointerup", e => { if (!x0) return; const dx = e.clientX - x0[0]; x0 = null; if (Math.abs(dx) > 40) side(dx < 0 ? 1 : -1); else side(e.clientX > innerWidth / 2 ? 1 : -1); }); let t = 0; c.addEventListener("wheel", e => { const n = Date.now(); if (Math.abs(e.deltaY) > 8 && n - t > 250) { t = n; go(e.deltaY > 0 ? 1 : -1); } }, { passive: true });
}
