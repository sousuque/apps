/* 「入力」：文章の欄と、記号の表。表は 1 つだけ作り、「書き起こし」の画面にも移して使う */
import { $, $$, h, copyText, uid } from './util.js';
import { mem } from './store.js';
import { toast, dialog, cancel, field, chips } from './ui.js';
import { TABLE, PLACES, NONPULMONIC, OTHERS, AFFRICATES, VOWELS, VOWEL_EXTRA, DIACRITICS, SUPRA, TONES, LANGS, TONE_NAMES, upper, find, show, codes, search } from './ipa.js';
import { insert, erase, strip, units, fromXsampa, pinyin } from './text.js';
import * as S from './state.js';

/* ---------- 書き込む欄 ----------
   欄は { el, put(文字, まとめる鍵) }。記号の表は、最後に使った欄に入れる */
let target = null;
export const setTarget = t => { target = t; };
const coarse = matchMedia('(pointer:coarse)');
/* 端末のキーボードを出さずに、表だけで打つ */
let quietKb = mem.get('nokeys', false);
function applyKb() { for (const e of $$('[data-ipa]')) e.inputMode = quietKb && coarse.matches ? 'none' : ''; }

/* 見た目の 1 文字ずつ消す・取り消しをアプリの履歴にそろえる、を欄に付ける */
export function wire(el, put) {
  el.setAttribute('data-ipa', ''); const me = { el, put }; let was = null;
  const set = (r, key) => { el.value = r.text; el.setSelectionRange(r.pos, r.pos); put(r.text, key); };
  el.addEventListener('focus', () => { target = me; });
  el.addEventListener('beforeinput', e => {
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); e.inputType === 'historyUndo' ? S.undo() : S.redo(); return; }
    was = null; const fwd = e.inputType === 'deleteContentForward';
    if (!(fwd || e.inputType === 'deleteContentBackward') || e.isComposing) return;
    const r = erase(el.value, el.selectionStart, el.selectionEnd, fwd);
    if (e.cancelable) { e.preventDefault(); if (r.text !== el.value) set(r, 'type'); } else was = r; // 止められない端末では、消えたあとで合わせる
  });
  el.addEventListener('input', () => { if (was) { const r = was; was = null; return set(r, 'type'); } put(el.value, 'type'); });
  me.set = set; applyKb(); return me;
}
function edit(fn, key) {
  if (!target?.el.isConnected || target.el.disabled) { toast('文字を入れる欄がありません', { err: true }); return; }
  const { el } = target, r = fn(el.value, el.selectionStart, el.selectionEnd); if (r.text !== el.value) target.set(r, key); else el.setSelectionRange(r.pos, r.pos);
  if (!coarse.matches || quietKb) el.focus({ preventScroll: true });
}

/* ---------- 記号を押したとき ---------- */
let mode = mem.get('mode', 'type'), count = mem.get('used', {}), recent = mem.get('recent', []);
if (!count || typeof count !== 'object') count = {}; recent = Array.isArray(recent) ? recent.filter(s => typeof s === 'string') : [];
export async function press(s) {
  const o = find(s); say(o, s);
  count[s] = (count[s] || 0) + 1; recent = [s, ...recent.filter(x => x !== s)].slice(0, 20);
  mem.set('recent', recent); mem.set('used', count); drawUsed();
  if (mode === 'copy') return toast(await copyText(s) ? `「${show(s)}」をコピーしました` : 'コピーできませんでした', {});
  edit((t, a, b) => insert(t, a, b, s));
}
function say(o, s) {
  const c = S.D.custom.find(c => c.s === s), box = $('#about');
  box.replaceChildren(h('b', { class: 'ipa' }, show(s)), h('span', {}, o?.ja || c?.name || '文字'), o?.en ? h('span', { class: 'en' }, o.en) : '', h('span', { class: 'mono' }, codes(s)), o?.xs ? h('span', {}, 'X-SAMPA ', h('span', { class: 'mono' }, o.xs)) : '');
}

/* ---------- 表 ---------- */
const key = (s, name, cls = '') => { const o = find(s), t = name || o?.ja || ''; return h('button', { type: 'button', class: 'key ipa ' + cls, 'data-s': s, title: t || null, 'aria-label': t ? `${show(s)} ${t}` : show(s), tabindex: -1 }, show(s)); };
const keys = (list, cls) => h('div', { class: 'keys ' + (cls || '') }, list.map(o => typeof o === 'string' ? key(o) : key(o.s)));
const named = list => h('div', { class: 'keys named' }, list.map(o => { const b = key(o.s); b.append(h('small', {}, o.ja.replace(/（(補助記号|声調の文字)）$/, ''))); return b; }));
const sec = (g, title, en, ...body) => h('section', { class: 'ps', 'data-g': g }, h('h3', {}, title, h('small', {}, en)), body);

function consonantTable() {
  const head = h('tr', {}, h('td'), PLACES.map(([ja, en]) => h('th', { scope: 'col', title: en }, ja)));
  return h('div', { class: 'tw' }, h('table', { class: 'ct' }, h('thead', {}, head), h('tbody', {}, TABLE.map(r => h('tr', {}, h('th', { scope: 'row', title: r.en }, r.ja), r.cells.map(c => {
    const none = c.syms.every(x => !x), td = h('td', { class: c.off.every(Boolean) ? 'off' : none ? 'no' : '' });
    if (!none) td.append(...c.syms.map((x, i) => x ? key(x.s) : h('i', { class: c.off[i] ? 'off' : '' })));
    return td;
  }))))));
}
/* 母音の図。左が前舌、上が狭母音。対の左は非円唇、右は円唇 */
function vowelChart() {
  const box = h('div', { class: 'vc' }), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), line = (a, b, c, d) => { const l = document.createElementNS(NS, 'line'); Object.entries({ x1: a, y1: b, x2: c, y2: d }).forEach(([k, v]) => l.setAttribute(k, v * 100)); svg.append(l); };
  svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  const X = x => .07 + x * .86, Y = y => .08 + y * .84; line(X(0), Y(0), X(.429), Y(1)); line(X(1), Y(0), X(1), Y(1)); line(X(.5), Y(0), X(.714), Y(1));
  for (const [y, x] of [[0, 0], [1 / 3, .143], [2 / 3, .286], [1, .429]]) line(X(x), Y(y), X(1), Y(y));
  box.append(svg); const at = new Map();
  for (const v of VOWELS) { const k = v.x + ',' + v.y; if (!at.has(k)) at.set(k, h('span', { class: 'vp', css: `left:${X(v.x) * 100}%;top:${Y(v.y) * 100}%` })); at.get(k).append(key(v.s)); }
  box.append(...at.values()); return box;
}
let lang = mem.get('lang', 'de'), caps = false; if (!LANGS.some(l => l.id === lang)) lang = 'de';
function langPanel() {
  const box = h('div', { class: 'lang' });
  const draw = () => {
    const l = LANGS.find(l => l.id === lang), names = TONE_NAMES[l.id];
    box.replaceChildren(h('div', { class: 'row' }, chips('言語', LANGS.map(l => [l.id, l.ja]), () => lang, v => { lang = v; mem.set('lang', v); draw(); }).el, h('button', { class: 'chip', type: 'button', 'aria-pressed': String(caps), onclick: () => { caps = !caps; draw(); } }, '大文字')),
      ...l.rows.map(([t, L]) => h('div', { class: 'lr2' }, h('span', { class: 'ipa' }, caps && t.length === 1 ? upper(t, l.id) : t), h('div', { class: 'keys' }, L.map((s, i) => { const c = caps ? upper(s, l.id) : s; return key(c, names && L.length === names.length ? `${caps ? upper(t, l.id) : t} ${names[i]}` : c); })))),
      l.id === 'zh' ? converter('pinyin', '数字から変える', 'ni3 hao3', pinyin) : ''); roving(box);
  };
  draw(); return box;
}
/* 打った文字を変えて入れる欄（X-SAMPA とピンイン） */
function converter(id, label, ph, fn) {
  const i = h('input', { class: 'tf mono', placeholder: ph, 'aria-label': label, spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off' }), out = h('output', { class: 'ipa cv' }), go = h('button', { class: 'btn sm', type: 'button', disabled: true, onclick: () => { const s = fn(i.value); edit((t, a, b) => ({ text: t.slice(0, a) + s + t.slice(b), pos: a + s.length })); i.value = ''; upd(); i.focus(); } }, '入れる'), upd = () => { out.textContent = fn(i.value); go.disabled = !i.value; };
  i.addEventListener('input', upd); i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && i.value) { e.preventDefault(); e.stopPropagation(); go.click(); } });
  return h('div', { class: 'conv', id: 'cv-' + id }, h('span', { class: 'lb' }, label), i, out, go);
}

/* ---------- よく使う・最近・組み合わせ ---------- */
let editing = false;
function drawUsed() {
  const often = Object.entries(count).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 14).map(x => x[0]), row = (t, L, none) => h('div', { class: 'ur' }, h('span', { class: 'lb' }, t), L.length ? keys(L) : h('span', { class: 'hint' }, none));
  $('#used').replaceChildren(often.length ? row('よく使う', often) : '', row('最近', recent.slice(0, 14), '使った記号が並びます'),
    h('div', { class: 'ur' }, h('span', { class: 'lb' }, '組み合わせ'), h('div', { class: 'keys' }, S.D.custom.map(c => h('span', { class: 'cu' }, key(c.s, c.name), editing && h('button', { type: 'button', class: 'x', 'aria-label': `${c.s} を消す`, onclick: () => S.commit(d => ({ custom: d.custom.filter(x => x.id !== c.id) })) }, '✕'))), h('button', { type: 'button', class: 'link', id: 'addc', onclick: addCustom }, '＋ 作る'), S.D.custom.length > 0 && h('button', { type: 'button', class: 'link', 'aria-pressed': String(editing), onclick: () => { editing = !editing; drawUsed(); } }, editing ? '終わる' : '消す'))));
  roving($('#used'));
}
/* 選んだ文字、なければ手前の 1 文字をもとに作る */
function addCustom() {
  const el = target?.el, v = el?.value || '', a = el?.selectionStart ?? 0, b = el?.selectionEnd ?? 0, u = units(v.slice(0, a)).at(-1), first = b > a ? v.slice(a, b) : u ? v.slice(...u) : '';
  const s = h('input', { class: 'in ipa', maxlength: 50, value: first.trim(), autofocus: true, spellcheck: 'false' }), n = h('input', { class: 'in', maxlength: 50, placeholder: '例：有気の破擦音' }), keep = target, w = wire(s, () => { }); setTarget(w);
  dialog({ title: '組み合わせを作る', body: [field('文字（欄で選んだ文字が入ります。X-SAMPA は下の表で変えられます）', s), field('名前（なくてもよい）', n)], acts: [cancel, { label: '作る', cls: 'pri', run: () => { const c = s.value.trim(); if (!c) { s.focus(); return false; } if (S.D.custom.some(x => x.s === c)) { toast('同じ組み合わせがあります'); return false; } S.commit(d => ({ custom: [...d.custom, { id: uid(), s: c, name: n.value.trim() }] })); } }] }).then(() => { setTarget(keep); applyKb(); });
}

/* ---------- 表の中を矢印キーで動く。Tab で止まるのは、まとまりごとに 1 つ ---------- */
function roving(root) { for (const g of $$('.keys,.ct,.vc', root)) { const k = $$('.key', g); if (k.length && !k.some(b => b.tabIndex === 0)) k[0].tabIndex = 0; } }
function arrow(e) {
  const b = e.target.closest?.('.key'), v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!b || !v || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault(); e.stopPropagation(); const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; let best = null, min = 1e9;
  for (const k of $$('.key', $('#pal'))) { const q = k.getBoundingClientRect(); if (k === b || !q.width) continue; const dx = q.x + q.width / 2 - x, dy = q.y + q.height / 2 - y, along = dx * v[0] + dy * v[1], side = Math.abs(dx * v[1]) + Math.abs(dy * v[0]); if (along < 4) continue; const d = along + side * 3; if (d < min) { min = d; best = k; } }
  if (best) { const g = best.closest('.keys,.ct,.vc'); for (const k of $$('.key', g)) k.tabIndex = -1; best.tabIndex = 0; best.focus(); }
}

/* ---------- 組み立て ---------- */
const GROUPS = [['all', 'すべて'], ['c', '子音'], ['v', '母音'], ['d', '補助記号'], ['t', '超分節・声調'], ['l', '言語別']];
let group = mem.get('group', innerWidth > 1000 ? 'all' : 'c'); if (!GROUPS.some(g => g[0] === group)) group = 'c';
export function initInput() {
  const pal = $('#pal'), ta = $('#text'), q = h('input', { class: 'tf', id: 'find', type: 'search', placeholder: '記号を探す（例：無声両唇破裂音）', 'aria-label': '記号を名前で探す', spellcheck: 'false', autocomplete: 'off' }), res = h('div', { id: 'res', hidden: true });
  const body = h('div', { id: 'pbox' },
    sec('c', '子音（肺臓気流）', 'pulmonic', consonantTable(), h('p', { class: 'hint' }, 'マスの左は無声音、右は有声音。色の付いたマスは、調音できないとされる所です')),
    sec('c', '肺臓気流でない子音', 'non-pulmonic', keys(NONPULMONIC)), sec('c', 'その他の記号', 'other', keys(OTHERS)), sec('c', '破擦音と二重調音', 'affricates', keys(AFFRICATES), h('p', { class: 'hint' }, '2文字を選んで「◌͡」を押すと、線で結びます')),
    sec('v', '母音', 'vowels', vowelChart(), keys(VOWEL_EXTRA), h('p', { class: 'hint' }, '対になる記号は、左が非円唇、右が円唇です')),
    sec('d', '補助記号', 'diacritics', named(DIACRITICS), h('p', { class: 'hint' }, '手前の文字に付きます。もう一度押すと外れます')),
    sec('t', '超分節', 'suprasegmentals', named(SUPRA)), TONES.map(([t, L], i) => sec('t', t, ['level', 'contour', 'steps'][i], named(L))),
    sec('l', '言語別の文字', 'languages', langPanel()));
  const gs = chips('表の種類', GROUPS, () => group, v => { group = v; mem.set('group', v); pal.dataset.g = v; q.value = ''; find1(); });
  const find1 = () => { const v = q.value.trim(), L = v ? search(v) : []; res.hidden = !v; body.hidden = !!v; res.replaceChildren(...L.length ? L.slice(0, 80).map(o => h('div', { class: 'rs' }, key(o.s), h('span', {}, o.ja), h('small', {}, o.en))) : v ? [h('p', { class: 'empty' }, '見つかりません。「有声」「歯茎」「摩擦音」のように、短い言葉でも探せます')] : []); };
  q.addEventListener('input', find1); q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const b = $('.key', res); if (b && q.value.trim()) { press(b.dataset.s); q.focus(); q.select(); } } if (e.key === 'Escape' && q.value) { e.stopPropagation(); q.value = ''; find1(); } });
  const how = chips('押したとき', [['type', '欄に入れる'], ['copy', 'その記号をコピー']], () => mode, v => { mode = v; mem.set('mode', v); });
  const kb = h('button', { class: 'chip touch', type: 'button', id: 'nokb', 'aria-pressed': String(quietKb), onclick: () => { quietKb = !quietKb; mem.set('nokeys', quietKb); kb.setAttribute('aria-pressed', String(quietKb)); applyKb(); } }, '端末のキーボードを出さない');
  pal.dataset.g = group;
  pal.append(h('div', { class: 'ptop' }, h('div', { class: 'about', id: 'about' }, h('span', { class: 'hint' }, '記号を押すと、名前と番号がここに出ます')), q, gs.el, h('div', { class: 'row how' }, h('span', { class: 'lb' }, '押したとき'), how.el, kb), converter('xs', 'X-SAMPA', 't_hSEk', fromXsampa)), h('div', { id: 'used' }), res, body);
  /* 押しても欄の選択が外れないようにする */
  pal.addEventListener('pointerdown', e => { if (e.target.closest('.key')) e.preventDefault(); }); pal.addEventListener('mousedown', e => { if (e.target.closest('.key')) e.preventDefault(); });
  pal.addEventListener('click', e => { const b = e.target.closest('.key'); if (b) press(b.dataset.s); });
  const look = e => { const b = e.target.closest('.key'); if (b && e.pointerType !== 'touch') say(find(b.dataset.s), b.dataset.s); }; pal.addEventListener('pointerover', look); pal.addEventListener('focusin', look); pal.addEventListener('keydown', arrow);
  roving(body);

  const main = wire(ta, (v, k) => S.commit({ text: v }, k && 'text')); target = main; ta.value = S.D.text;
  const use = fn => { target = main; edit(fn, 'type'); }, on = (id, f) => $(id).addEventListener('click', f);
  $('#tools').addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); });
  on('#copy', copyAll); on('#bksp', () => use((t, a, b) => erase(t, a, b))); on('#strip', () => use((t, a) => strip(t, a)));
  on('#clear', () => { if (!ta.value) return; S.commit({ text: '' }); toast('文章を消しました', { act: '元に戻す', run: S.undo }); });
  S.onChange(() => { if (ta.value !== S.D.text) { const a = ta.value, b = S.D.text; let i = 0; while (i < Math.min(a.length, b.length) && a[a.length - 1 - i] === b[b.length - 1 - i]) i++; ta.value = b; ta.setSelectionRange(b.length - i, b.length - i); } sum(); drawUsed(); });
  const sum = () => { const n = units(ta.value).filter(([a, b]) => ta.value.slice(a, b).trim()).length; $('#len').textContent = n ? `${n}文字` : ''; }; sum(); drawUsed();
}
/* 選んだ所があればそこだけ、なければ全体をコピーする */
export async function copyAll() {
  const ta = $('#text'), a = ta.selectionStart, b = ta.selectionEnd, s = b > a ? ta.value.slice(a, b) : ta.value; if (!s) return toast('コピーする文字がありません');
  toast(await copyText(s) ? (b > a ? '選んだ所をコピーしました' : 'すべてコピーしました') : 'コピーできませんでした（文字を選んで Ctrl+C を押してください）');
}
export const focusFind = () => { const q = $('#find'); q.focus(); q.select(); };
