/* 部品：お知らせ・テーマ・メニュー・ダイアログ（形は Arborant の ui.js にそろえた） */
import { $, $$, h, clamp, keyLabel } from './util.js';
import { mem } from './store.js';

export function toast(msg, { err, act, run } = {}) {
  const t = h('div', { class: 'toast' + (err ? ' err' : '') }, msg); if (act) t.append(h('button', { type: 'button', onclick: () => { t.remove(); run(); } }, act));
  $('#toasts').append(t); while ($$('.toast').length > 3) $('.toast').remove(); setTimeout(() => t.remove(), err ? 6000 : act ? 6000 : 2600);
}
const TNAME = { dark: 'ダーク', light: 'ライト', auto: '自動' }; let theme = mem.get('theme', 'dark'), themed = () => { }; if (!TNAME[theme]) theme = 'dark';
export function applyTheme() {
  const r = document.documentElement; if (theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', theme);
  $('#theme').textContent = 'テーマ：' + TNAME[theme]; $('meta[name=theme-color]').content = getComputedStyle(r).getPropertyValue('--bg').trim(); themed();
}
export function nextTheme() { const k = Object.keys(TNAME); theme = k[(k.indexOf(theme) + 1) % 3]; mem.set('theme', theme); applyTheme(); }
export function initTheme(f) { themed = f; $('#theme').addEventListener('click', nextTheme); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); applyTheme(); }
export const isDark = () => theme === 'dark' || theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches;

/* ---------- メニュー。項目は '-' か { label, key, run, off, on } か { head } ---------- */
let OPEN = null;
export const menuOpen = () => !!OPEN;
export function closeMenu() { if (!OPEN) return; const { m, btn } = OPEN; OPEN = null; btn?.setAttribute('aria-expanded', 'false'); m.classList.add('out'); m.inert = true; setTimeout(() => m.remove(), 180); }
export function openMenu(items, btn) {
  closeMenu(); const m = h('div', { class: 'menu', role: 'menu' });
  for (const it of items) {
    if (it === '-') { m.append(h('div', { class: 'msep' })); continue; }
    if (it.head) { m.append(h('div', { class: 'mhead' }, it.head)); continue; }
    m.append(h('button', { type: 'button', class: 'mi', role: 'on' in it ? 'menuitemcheckbox' : 'menuitem', 'aria-checked': 'on' in it ? String(!!it.on) : null, disabled: !!it.off, onclick: () => { closeMenu(); it.run(); } }, h('span', {}, it.label), it.key && h('kbd', {}, keyLabel(it.key))));
  }
  document.body.append(m); const r = btn.getBoundingClientRect(), up = r.top > innerHeight * .6;
  m.style.left = clamp(r.left, 4, Math.max(4, innerWidth - m.offsetWidth - 4)) + 'px'; m.style.top = clamp(up ? r.top - m.offsetHeight - 2 : r.bottom + 2, 4, Math.max(4, innerHeight - m.offsetHeight - 4)) + 'px';
  OPEN = { m, btn }; btn.setAttribute('aria-expanded', 'true');
}
export function menuButton(b, items) {
  b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
  b.addEventListener('click', () => OPEN?.btn === b ? closeMenu() : openMenu(items(), b));
  b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && OPEN?.btn && OPEN.btn !== b && OPEN.btn.parentElement === b.parentElement) openMenu(items(), b); });
}
document.addEventListener('pointerdown', e => { if (OPEN && !OPEN.m.contains(e.target) && !OPEN.btn.contains(e.target)) closeMenu(); }, true);
addEventListener('blur', closeMenu); addEventListener('resize', closeMenu);
document.addEventListener('keydown', e => {
  if (!OPEN || e.isComposing) return; const L = $$('.mi:not(:disabled)', OPEN.m), i = L.indexOf(document.activeElement), eat = () => { e.preventDefault(); e.stopPropagation(); };
  if (e.key === 'ArrowDown') { eat(); (L[i + 1] || L[0])?.focus(); } else if (e.key === 'ArrowUp') { eat(); (L[i - 1] || L.at(-1))?.focus(); } else if (e.key === 'Escape') { eat(); const b = OPEN.btn; closeMenu(); b.focus(); } else if (e.key === 'Tab') closeMenu();
}, true);

/* ---------- ダイアログ。acts: [{ label, cls, value, run }]。run が false を返すと閉じない ---------- */
export function dialog({ title, body, acts = [{ label: '閉じる', value: null }], cls = '', ready }) {
  return new Promise(res => {
    let val = null; const row = h('div', { class: 'acts' }), d = h('dialog', { class: cls, 'aria-label': title }, h('h2', {}, title), h('div', { class: 'dbody' }, body), row), close = v => { val = v; d.close(); };
    for (const a of acts) row.append(h('button', { type: 'button', class: 'btn ' + (a.cls || ''), autofocus: a.focus, onclick: async () => { if (!a.run) return close(a.value ?? null); const r = await a.run(); if (r !== false) close(r === undefined ? a.value ?? true : r); } }, a.label));
    let out = false; d.addEventListener('pointerdown', e => { out = e.target === d; });
    d.addEventListener('click', e => { if (e.target === d && out) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { d.remove(); res(val); });
    d.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input:not([type=checkbox])')) { e.preventDefault(); $('.btn.pri:not(:disabled)', row)?.click(); } });
    document.body.append(d); d.showModal(); ready?.({ el: d, close }); ($('[autofocus]', d) || $('.btn.pri', row))?.focus();
  });
}
export const cancel = { label: 'キャンセル', value: null };
export const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);
/* いくつかの中から 1 つ選ぶチップ。opts: [[値, 名前]] */
export function chips(label, opts, get, set) {
  const bs = opts.map(([v, t, title]) => [v, h('button', { class: 'chip', type: 'button', title, onclick: () => { set(v); refresh(); } }, t)]), refresh = () => bs.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === get())));
  refresh(); return { el: h('div', { class: 'chips', role: 'group', 'aria-label': label }, bs.map(b => b[1])), refresh };
}
let accN = 0;
export function section(key, title, en, kids, open) {
  const on = mem.get('acc', {})[key] ?? open ?? false, id = 'acc' + ++accN, btn = h('button', { class: 'grp', type: 'button', 'aria-expanded': String(on), 'aria-controls': id }, h('span', {}, title), h('small', {}, en), h('i', { class: 'ic', 'aria-hidden': 'true' })), el = h('div', { class: 'acc' + (on ? ' open' : '') }, h('h3', {}, btn), h('div', { class: 'pn', id }, h('div', {}, h('div', { class: 'inner' }, kids))));
  btn.addEventListener('click', () => { const o = btn.getAttribute('aria-expanded') !== 'true'; btn.setAttribute('aria-expanded', String(o)); el.classList.toggle('open', o); mem.set('acc', { ...mem.get('acc', {}), [key]: o }); }); return el;
}
