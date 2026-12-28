/* 小さな道具：DOM・数値・ファイル */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join('');
export const MAC = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || '');
export const keyLabel = k => !k || !MAC ? k || '' : k.replace('Ctrl+', '⌘').replace('Shift+', '⇧').replace('Alt+', '⌥');
export const icon = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
/* 要素を作る。on◯◯ は聞き手、icon は絵、css は見た目（CSP のため style 属性は使わない）、ほかは属性。文字はいつも文字のまま入る */
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'icon') e.innerHTML = icon(v); else if (k === 'value') e.value = v; else if (k === 'css') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter(k => k != null && k !== false)); return e;
}
const p2 = n => String(n).padStart(2, '0');
export const fmtDate = t => { const d = new Date(t); return `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
export const fmtDur = s => s >= 60 ? `${Math.floor(s / 60)}:${p2(Math.floor(s % 60))}` : `${s.toFixed(1)}秒`;
export const safeName = n => (n || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 100) || '無題';
export function download(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function pickFiles(accept, multiple = true) {
  return new Promise(res => { const i = h('input', { type: 'file', accept, multiple, hidden: true }); i.addEventListener('change', () => { res([...i.files]); i.remove(); }); i.addEventListener('cancel', () => { res([]); i.remove(); }); document.body.append(i); i.click(); });
}
/* クリップボードに文字を入れる。古い方法も試し、できたかどうかを返す */
export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch { }
  const a = h('textarea', { value: t, css: 'position:fixed;top:0;opacity:0' }), was = document.activeElement; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } a.remove(); was?.focus?.({ preventScroll: true }); return ok;
}
