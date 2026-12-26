import { clean, count, goal, kind, finish, quietSide, carry, report, KIND, UNITS, IGNORES, graphemes } from './core.js';
import { mem, load, save, wipe, hold } from './store.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => { const { data, ...p } = props, e = Object.assign(document.createElement(tag), p); Object.assign(e.dataset, data); e.append(...kids); return e; };
const num = n => n.toLocaleString('ja'), MAC = /Mac|iPhone|iPad/.test(navigator.platform), chord = s => MAC ? s.replace('Ctrl+', '⌘').replace('Shift+', '⇧').replace('Alt+', '⌥') : s;
const ta = { a: $('#ta'), b: $('#tb') }, SIDE = { a: '左', b: '右' };

/* ---------- 状態 ---------- */
/* 文章と選んだもの。履歴と中身を共有するので、書き換えずに新しいものと入れ替える */
let D = { a: '', b: '', ch: [], q: 'auto' }, name = '';
let V = 'input', layout = mem.get('layout', innerWidth <= 720 ? 'uni' : 'side') === 'uni' ? 'uni' : 'side';
let unit = mem.get('unit', 'char'), ignore = mem.get('ignore', {}), target = mem.get('goal', {});
if (!UNITS.includes(unit)) unit = 'char';
ignore = Object.fromEntries(IGNORES.map(k => [k, !!ignore?.[k]]));
target = { lo: target?.lo > 0 ? target.lo : 0, hi: target?.hi > 0 ? target.hi : 0, solid: !!target?.solid };
let R = null, cur = -1; // R は比べた結果 { a, b, segs, chg, picks }。文章や比べ方を変えると、次の結果が届くまで null

/* ---------- 知らせる ---------- */
function toast(text, { err, act, run, stay } = {}) {
  const t = el('div', { className: 'toast' + (err ? ' err' : '') }, text);
  if (act) t.append(el('button', { type: 'button', textContent: act, onclick: () => { t.remove(); run(); } }));
  $('#toasts').append(t); while ($$('.toast').length > 3) $('.toast').remove();
  if (!stay) setTimeout(() => t.remove(), err ? 6000 : act ? 5000 : 2600);
}

/* ---------- 別の処理（Worker） ---------- */
/* 新しい頼みが来たら、動いている古い頼みは止める */
function helper() {
  let w, busy = null, id = 0;
  const stop = () => { w?.terminate(); w = null; busy = null; };
  return { stop() { if (busy) stop(); }, ask: msg => new Promise((res, rej) => {
    if (busy) stop();
    if (!w) {
      w = new Worker('js/worker.js', { type: 'module' });
      w.onmessage = ({ data }) => { if (data.id !== busy?.id) return; const b = busy; busy = null; data.error ? b.rej(new Error(data.error)) : b.res(data.out); };
      w.onerror = e => { const b = busy; stop(); b?.rej(new Error(e.message || '読み込めません')); };
    }
    busy = { id: ++id, res, rej }; w.postMessage({ ...msg, id });
  }) };
}
const differ = helper(), counter = helper();

/* ---------- 比べる ---------- */
let timer = 0, busyT = 0, waiting = [];
function recompute(delay = 0) {
  clearTimeout(timer); differ.stop(); R = null;
  if (!D.a || !D.b) { cur = -1; settle(); return paint(); }
  clearTimeout(busyT); busyT = setTimeout(() => { if (!R && D.a && D.b) $('#busy').hidden = V === 'input'; }, 400);
  timer = setTimeout(async () => {
    const { a, b } = D;
    try {
      const segs = await differ.ask({ a, b, opts: { unit, ignore } });
      R = { a, b, segs, chg: segs.filter(s => s.t === 'chg'), quiet: segs.filter(s => s.t === 'quiet').length, picks: [] };
      repick(); if (cur >= R.chg.length) cur = R.chg.length - 1; if (cur < 0 && R.chg.length) cur = 0;
    } catch (e) { console.warn(e); toast('違いを調べられませんでした（ページを読み込み直してください）', { err: true }); }
    settle(); paint();
  }, delay);
  bar();
}
const settle = () => { clearTimeout(busyT); $('#busy').hidden = true; waiting.splice(0).forEach(f => f()); };
/* 比べ終わるのを待つ。書き出すときなどに使う */
const settled = () => R || !D.a || !D.b ? Promise.resolve() : new Promise(r => waiting.push(r));
const where = s => `${s.a0}:${s.a1}:${s.b0}:${s.b1}`;
function repick() { const m = new Map(D.ch.map(c => [where(c), c.v])); R.picks = R.chg.map(s => m.get(where(s)) ?? null); }
const result = () => R ? finish(R.a, R.b, R.segs, R.picks, D.q) : D.a || D.b;

/* ---------- 履歴 ---------- */
let hist = [D], at = 0, lastKey = '', lastT = 0;
/* key が同じで間が空いていなければ、1 つの操作にまとめる（続けて打った文字など） */
function commit(next, key = '') {
  const t = Date.now();
  if (key && key === lastKey && t - lastT < 1000 && at === hist.length - 1 && at) hist[at] = next; else { hist.splice(++at, hist.length, next); if (hist.length > 300) { hist.shift(); at--; } }
  lastKey = key; lastT = t; use(next);
}
function step(by) { if (!hist[at + by]) return; at += by; lastKey = ''; use(hist[at], true); }
function use(next, back) {
  const old = D, moved = ['a', 'b'].filter(k => old[k] !== next[k]); D = next;
  for (const k of moved) if (ta[k].value !== D[k]) {
    ta[k].value = D[k];
    if (back) { let s = 0; const m = Math.min(old[k].length, D[k].length); while (s < m && old[k].at(-1 - s) === D[k].at(-1 - s)) s++; const i = D[k].length - s; ta[k].setSelectionRange(i, i); }
  }
  if (moved.length) { recompute(lastKey ? 200 : 0); recount(); } else if (R) { repick(); marks(); }
  later();
}
function setText(side, text, key) {
  if (text === D[side]) return;
  if (!key) cur = -1; // 貼り付けや読み込みのあとは、最初の違いから
  commit({ ...D, [side]: text, ch: carry(D.ch, side, D[side], text) }, key && key + side);
}

/* ---------- 文字数 ---------- */
let C = { a: count(''), b: count(''), c: null }, sel = null;
async function recount() {
  const texts = [D.a, D.b];
  try { const [a, b] = await counter.ask({ texts }); if (texts[0] === D.a && texts[1] === D.b) { C = { ...C, a, b }; stats(); } } catch (e) { console.warn(e); }
}
function stats() {
  const one = D.a && !D.b ? 'a' : D.b && !D.a ? 'b' : ''; if (one && V === 'input') $('#stats').dataset.one = one; else delete $('#stats').dataset.one;
  for (const box of $$('.st')) {
    const k = box.dataset.of; box.hidden = (V === 'done') !== (k === 'c'); if (box.hidden) continue;
    const s = sel?.of === k ? sel.n : null, c = s ?? C[k]; if (!c) { box.replaceChildren(); continue; }
    const g = goal(target.solid ? c.solid : c.all, target.lo, target.hi);
    const word = { none: '目標を決める', short: `下限まで あと ${num(g.by)} 字`, over: `上限を ${num(g.by)} 字超過`, ok: target.hi ? `目標の範囲内（上限まで ${num(g.by)} 字）` : `目標の範囲内（下限より ${num(g.by)} 字多い）` }[g.st];
    const kids = [el('h2', { textContent: s ? '選択範囲' : { a: '左：元の文章', b: '右：直した文章', c: '仕上がり' }[k], className: s ? 'sel' : '' }), el('strong', {}, num(c.all), el('small', { textContent: '字' })), el('span', { textContent: `空白を除く ${num(c.solid)}` }),
      el('span', { className: 'more', textContent: `段落 ${num(c.paras)}` }), el('span', { className: 'more', textContent: `文 ${num(c.sents)}` }), el('button', { type: 'button', className: 'link more', title: '数え方', textContent: `原稿用紙 ${num(c.pages)} 枚（${num(c.rows)} 行）`, onclick: () => $('#how').showModal() })];
    if (!s) kids.push(el('button', { type: 'button', className: 'link gl', title: '目標の文字数', textContent: word, data: { st: g.st }, onclick: askGoal }));
    /* 押したボタンのフォーカスを、作り直しても残す */
    const i = [...box.children].indexOf(document.activeElement); box.replaceChildren(...kids); if (i >= 0) box.children[i]?.focus();
  }
}
/* 選んだ範囲。画面の印（記号）は CSS で出しているので、文字には入らない */
function selected() {
  const e = document.activeElement;
  if (V === 'input') { for (const k of ['a', 'b']) if (e === ta[k] && e.selectionEnd > e.selectionStart) return { of: k, text: e.value.slice(e.selectionStart, e.selectionEnd) }; return null; }
  const s = getSelection(), box = V === 'done' ? $('#done') : $('#diff');
  if (!s.rangeCount || s.isCollapsed || !box.contains(s.anchorNode) || !box.contains(s.focusNode)) return null;
  const r = s.getRangeAt(0), k = V === 'done' ? 'c' : V === 'side' ? $('#diff').dataset.sel || 'a' : 'a';
  if (V !== 'side') return { of: k, text: r.cloneContents().textContent };
  let text = '';
  const walk = document.createTreeWalker(r.commonAncestorContainer, NodeFilter.SHOW_TEXT); if (r.commonAncestorContainer.nodeType === 3) return { of: k, text: r.toString() };
  for (let n; n = walk.nextNode();) if (r.intersectsNode(n) && n.parentElement.closest('[data-c]')?.dataset.c === k) text += n.data.slice(n === r.startContainer ? r.startOffset : 0, n === r.endContainer ? r.endOffset : undefined);
  return { of: k, text };
}
let selT = 0;
const onSel = () => { clearTimeout(selT); selT = setTimeout(() => { const s = selected(), had = sel; sel = s?.text ? { of: s.of, n: count(s.text) } : null; if (sel || had) stats(); }, 120); };
document.addEventListener('selectionchange', onSel);
for (const k of ['a', 'b']) for (const t of ['select', 'keyup', 'mouseup', 'blur']) ta[k].addEventListener(t, onSel);

/* ---------- 描く ---------- */
const WS = { ' ': 's', '\u3000': 'z', '\t': 't', '\n': 'n' };
/* 文章は必ず文字のまま入れる（textContent と append だけを使う） */
const text = (s, show) => show ? s.split(/([ \u3000\t\n])/).filter(Boolean).map(x => WS[x] ? el('span', { className: 'ws', data: { w: WS[x] } }, x) : x) : [s];
let nodes = [], drawnQ = '';
function draw() {
  const box = $('#diff'); nodes = []; drawnQ = R ? quietSide(R.picks, D.q) : '';
  box.className = `tx ${V}${unit === 'line' ? ' lines' : ''}`; delete box.dataset.sel;
  if (!R) {
    if (!D.a || !D.b) box.replaceChildren(el('p', { className: 'empty', textContent: D.a || D.b ? 'もう片方の文章を入れると、違いを示します' : '「入力」で、2つの文章を入れてください' })); else box.replaceChildren();
    return;
  }
  const side = V === 'side', out = document.createDocumentFragment(); let row, L, M, i = 0;
  const open = () => { L = el('div', { data: { c: 'a' } }); M = side ? el('div', { data: { c: 'b' } }) : L; row = el('div', { className: 'r' }, L); if (side) row.append(M); out.append(row); };
  open();
  for (const s of R.segs) {
    const x = R.a.slice(s.a0, s.a1), y = R.b.slice(s.b0, s.b1);
    if (s.t === 'eq') { const p = x.split('\n'); p.forEach((t, k) => { const end = k < p.length - 1; if (end) t += '\n'; if (t) { L.append(t); if (side) M.append(t); } if (end) open(); }); continue; }
    if (s.t === 'quiet') { const q = t => el('span', { className: 'q', title: '無視した違い' }, t); if (side) { if (x) L.append(q(x)); if (y) M.append(q(y)); } else L.append(q(quietSide(R.picks, D.q) === 'b' ? y : x)); continue; }
    const k = kind(s), n = i++, set = [];
    const put = (to, tag, t, v) => { const e = el(tag, { className: `m ${t ? k : 'gap'}`, data: { i: n, v } }, ...text(t, true)); to.append(e); set.push(e); };
    if (x || side) put(L, x ? 'del' : 'span', x, 'a');
    if (y || side) put(M, y ? 'ins' : 'span', y, 'b');
    nodes.push(set);
  }
  if (!row.textContent && out.childNodes.length > 1 && !row.querySelector('.m')) row.remove();
  box.replaceChildren(out);
}
/* 選んだものと現在地だけを塗り替える */
function marks(go) {
  if (V === 'uni' && R?.quiet && drawnQ !== quietSide(R.picks, D.q)) draw(); // 無視した違いの、どちらを見せるかが変わった
  if (V === 'done') { const t = result(); if ($('#done').textContent !== t) $('#done').textContent = t; C.c = count(t); stats(); }
  if (R) nodes.forEach((set, i) => { const p = R.picks[i]; for (const e of set) { e.classList.toggle('on', p === e.dataset.v); e.classList.toggle('off', !!p && p !== e.dataset.v); e.classList.toggle('cur', i === cur); } });
  if (go && nodes[cur]) nodes[cur][0].scrollIntoView({ block: 'center' });
  bar();
}
function paint(go) {
  document.documentElement.dataset.view = V;
  $('#input').hidden = V !== 'input'; $('#diff').hidden = V !== 'side' && V !== 'uni'; $('#done').hidden = V !== 'done';
  for (const b of $$('[data-view]')) b.ariaPressed = b.dataset.view === V;
  for (const b of $$('[data-unit]')) b.ariaPressed = b.dataset.unit === unit;
  for (const b of $$('[data-ig]')) b.ariaPressed = ignore[b.dataset.ig];
  if (V === 'side' || V === 'uni') draw(); else nodes = [];
  marks(go); stats();
}
const short = s => { const g = graphemes(s), t = g.length > 41 ? s.slice(0, g[40]) + '…' : s; return t.replace(/\n/g, '↵').replace(/\u3000/g, '□').replace(/ /g, '·'); };
function bar() {
  const n = R?.chg.length ?? 0, left = R ? R.picks.filter(p => !p).length : 0, view = V === 'side' || V === 'uni', s = R?.chg[cur], both = D.a && D.b;
  $('.nav').hidden = $('.pick').hidden = $('.all').hidden = !view || !both; $('#see').hidden = V !== 'input'; $('#see').disabled = !both; $('#copy').hidden = $('#refill').hidden = V !== 'done'; $('#refill').disabled = !both;
  for (const b of ['#prev', '#next', '#pa', '#pb']) $(b).disabled = !n;
  $('#alla').disabled = $('#allb').disabled = !n && !R?.quiet;
  $('#pos').textContent = n ? `${cur + 1} / ${n}` : '';
  $('#pa').ariaPressed = !!s && R.picks[cur] === 'a'; $('#pb').ariaPressed = !!s && R.picks[cur] === 'b';
  $('#quiet').hidden = !R?.quiet; if (R?.quiet) { $('#qn').textContent = `無視した違い ${num(R.quiet)}`; const q = quietSide(R.picks, D.q); $('#qa').ariaPressed = q === 'a'; $('#qb').ariaPressed = q === 'b'; }
  const now = $('#now'), kinds = { add: 0, del: 0, mod: 0 }; R?.chg.forEach(c => kinds[kind(c)]++);
  const sum = n ? `違い ${num(n)} か所（${Object.keys(kinds).filter(k => kinds[k]).map(k => `${KIND[k].join(' ')} ${num(kinds[k])}`).join('、')}）` : R ? (R.quiet ? `違いはありません（無視した違い ${num(R.quiet)} か所）` : '2つの文章は同じです') : !both ? '' : '比べています…';
  const kids = [];
  if (view && s) {
    const k = kind(s), x = R.a.slice(s.a0, s.a1), y = R.b.slice(s.b0, s.b1);
    kids.push(el('b', { className: k, textContent: KIND[k].join(' ') }), x && y ? `${short(x)} → ${short(y)}` : short(x || y), el('small', { textContent: `　${sum}　${left ? `未選択 ${num(left)}（左のまま）` : 'すべて選びました'}` }));
  } else kids.push(V === 'done' && n ? (left ? `未選択の違いが ${num(left)} か所あります（左のまま）` : 'すべての違いを選びました') : sum);
  const t = kids.map(k => k.textContent ?? k).join(''); if (now.textContent !== t) now.replaceChildren(...kids);
  document.title = (name ? name + ' — ' : '') + 'Differ';
}

/* ---------- 操作 ---------- */
function view(v) {
  if (v === V) return; V = v; sel = null;
  if (v === 'side' || v === 'uni') { layout = v; mem.set('layout', v); }
  mem.set('view', v); paint(v === 'side' || v === 'uni');
  if (v !== 'input') (v === 'done' ? $('#done') : $('#diff')).focus({ preventScroll: true });
}
function move(by) { if (!R?.chg.length) return; if (V !== 'side' && V !== 'uni') return; cur = (cur + by + R.chg.length) % R.chg.length; marks(true); }
function choose(v) {
  const s = R?.chg[cur]; if (!s || V === 'input' || V === 'done') return;
  const was = R.picks[cur], ch = D.ch.filter(c => where(c) !== where(s)); if (v === was) { if (!v) return; v = null; }
  commit({ ...D, ch: v ? [...ch, { a0: s.a0, a1: s.a1, b0: s.b0, b1: s.b1, v }] : ch });
}
function chooseAll(v) {
  if (!R) return; const mine = new Set(R.chg.map(where));
  commit({ ...D, q: v, ch: [...D.ch.filter(c => !mine.has(where(c))), ...R.chg.map(s => ({ a0: s.a0, a1: s.a1, b0: s.b0, b1: s.b1, v }))] });
}
async function option(fn) {
  const had = R?.picks.filter(Boolean).length ?? 0; fn(); mem.set('unit', unit); mem.set('ignore', ignore); recompute(); paint(); await settled();
  if (had && R && R.picks.filter(Boolean).length < had) toast('比べ方を変えたので、選んだものの一部が外れました（戻すと元に戻ります）');
}
const swap = () => { commit({ a: D.b, b: D.a, q: D.q === 'auto' ? 'auto' : D.q === 'a' ? 'b' : 'a', ch: D.ch.map(c => ({ a0: c.b0, a1: c.b1, b0: c.a0, b1: c.a1, v: c.v === 'a' ? 'b' : 'a' })) }); };
const fresh = () => { if (!D.a && !D.b) return; commit({ a: '', b: '', ch: [], q: 'auto' }); name = $('#name').value = ''; view('input'); ta.a.focus(); toast('新しく始めました', { act: '取り消し', run: () => step(-1) }); };
async function refill() { await settled(); if (!R) return; commit({ ...D, a: result(), ch: [], q: 'auto' }); toast('仕上がりを左の文章にしました', { act: '取り消し', run: () => step(-1) }); }

/* ---------- 読み込む・書き出す ---------- */
async function read(file, side) {
  if (!/\.(txt|md|markdown)$/i.test(file.name) && !/^text\/(plain|markdown)$/.test(file.type)) return toast(`「${file.name}」は読み込めません（TXT か Markdown を選んでください）`, { err: true });
  if (file.size > 4e6) return toast(`「${file.name}」は大きすぎます（4 MB まで）`, { err: true });
  try {
    const d = new Uint8Array(await file.arrayBuffer()); let s;
    if (d[0] === 0xff && d[1] === 0xfe) s = new TextDecoder('utf-16le').decode(d); else if (d[0] === 0xfe && d[1] === 0xff) s = new TextDecoder('utf-16be').decode(d);
    else try { s = new TextDecoder('utf-8', { fatal: true }).decode(d); } catch { s = new TextDecoder('shift_jis', { fatal: true }).decode(d); }
    s = clean(s); setText(side, s);
    if (!name) { name = $('#name').value = file.name.replace(/\.[^.]+$/, '').slice(0, 80); later(); bar(); }
    toast(`「${file.name}」を${SIDE[side]}に読み込みました`);
  } catch (e) { console.warn(e); toast(`「${file.name}」を読み込めませんでした（文字の種類が分かりません）`, { err: true }); }
}
let into = 'a';
const pickFile = side => { into = side; $('#file').value = ''; $('#file').click(); };
$('#file').addEventListener('change', e => { const f = e.target.files[0]; if (f) read(f, into); });
function give(textOut, ext, type, tail = '') {
  const a = el('a', { download: (name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'differ') + tail + ext, href: URL.createObjectURL(new Blob([textOut], { type: type + ';charset=utf-8' })) });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function out(what) {
  await settled(); const t = result(); if (!t) return toast('先に文章を入れてください');
  const left = R?.picks.filter(p => !p).length;
  if (what === 'html') {
    if (!R) return toast('先に2つの文章を入れてください');
    const ig = $$('[data-ig]').filter(b => ignore[b.dataset.ig]).map(b => b.textContent);
    return give(report({ title: name || '無題', a: R.a, b: R.b, segs: R.segs, picks: R.picks, q: D.q, date: new Date().toLocaleString('ja'), how: `比べる単位：${$(`[data-unit=${unit}]`).textContent}　無視する違い：${ig.join('、') || 'なし'}` }), '.html', 'text/html', '-違い');
  }
  if (what === 'copy') { try { await navigator.clipboard.writeText(t); toast('仕上げた文章をコピーしました'); } catch { toast('コピーできませんでした（ブラウザの許可を確認してください）', { err: true }); } return; }
  give(t, '.' + what, what === 'md' ? 'text/markdown' : 'text/plain');
  if (left) toast(`書き出しました（未選択の ${num(left)} か所は左のまま）`);
}

/* ---------- 保存 ---------- */
let keep = mem.get('keep', true) !== false, mine = false, saveT = 0, dirty = false;
const state = (t, err) => { $('#state').textContent = t; $('#state').classList.toggle('err', !!err); };
function later() { dirty = true; if (!keep) return state('残しません'); if (!mine) return state('保存されません', true); state('保存中…'); clearTimeout(saveT); saveT = setTimeout(flush, 500); }
async function flush() {
  clearTimeout(saveT); if (!keep || !mine || !dirty) return; dirty = false;
  try { await save({ v: 1, a: D.a, b: D.b, ch: D.ch, q: D.q, name, at: Date.now() }); if (!dirty && keep) state('保存済み'); } catch (e) { console.warn(e); dirty = true; state('保存されません', true); }
}
async function setKeep(v) {
  keep = v; mem.set('keep', v); clearTimeout(saveT);
  if (v) { later(); return toast('文章をこの端末に残す：オン'); }
  try { if (mine) await wipe(); state('残しません'); toast(mine ? '残していた文章を端末から削除しました' : '文章をこの端末に残す：オフ'); } catch { toast('端末に残した文章を削除できませんでした', { err: true }); }
}
addEventListener('visibilitychange', () => { if (document.hidden) flush(); }); addEventListener('pagehide', flush);

/* ---------- メニュー ---------- */
const MENUS = {
  file: () => [['左に読み込む…', 'Ctrl+O', () => pickFile('a')], ['右に読み込む…', '', () => pickFile('b')], '-', ['目標の文字数…', '', askGoal], '-', ['文章をこの端末に残す', '', () => setKeep(!keep), { on: keep }], '-', ['新しく始める', '', fresh, { off: !D.a && !D.b }]],
  edit: () => [['取り消し', 'Ctrl+Z', () => step(-1), { off: !at }], ['やり直し', 'Ctrl+Shift+Z', () => step(1), { off: at >= hist.length - 1 }], '-', ['左右を入れ替える', '', swap, { off: !D.a && !D.b }], ['すべて左を採る', '', () => chooseAll('a'), { off: !R }], ['すべて右を採る', '', () => chooseAll('b'), { off: !R }]],
  help: () => [['キーの一覧', '?', () => $('#keys').showModal()], ['数え方', '', () => $('#how').showModal()], '-', [$('#theme').textContent, '', nextTheme]],
  export: () => [['仕上げた文章（TXT）', 'Ctrl+S', () => out('txt')], ['仕上げた文章（Markdown）', '', () => out('md')], ['違いの一覧（HTML）', '', () => out('html')], '-', ['仕上げた文章をコピー', '', () => out('copy')]],
};
let menu = null;
function closeMenu(back) { if (!menu) return; menu.by.ariaExpanded = 'false'; menu.box.remove(); if (back) menu.by.focus(); menu = null; }
function openMenu(by, id) {
  const again = menu?.by === by; closeMenu(); if (again) return;
  const box = el('div', { className: 'menu ed', role: 'menu' });
  for (const m of MENUS[id]()) {
    if (m === '-') { box.append(el('div', { className: 'msep', role: 'separator' })); continue; }
    const [label, key, run, o = {}] = m, b = el('button', { type: 'button', className: 'mi', disabled: !!o.off, role: 'on' in o ? 'menuitemcheckbox' : 'menuitem', onclick: () => { closeMenu(true); run(); } }, label);
    if ('on' in o) b.ariaChecked = String(o.on); if (key) b.append(el('kbd', { textContent: chord(key) })); box.append(b);
  }
  document.body.append(box); by.ariaExpanded = 'true'; menu = { by, box };
  const r = by.getBoundingClientRect(); box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + 'px'; box.style.top = r.bottom + 4 + 'px';
  box.querySelector('.mi:enabled')?.focus({ preventScroll: true });
}
const menuBtns = [...$$('.mb').map(b => [b, b.dataset.menu]), [$('#export'), 'export']];
for (const [b, id] of menuBtns) { b.addEventListener('click', () => openMenu(b, id)); b.addEventListener('pointerenter', e => { if (menu && menu.by !== b && e.pointerType === 'mouse') openMenu(b, id); }); }
document.addEventListener('pointerdown', e => { if (menu && !menu.box.contains(e.target) && !menu.by.contains(e.target)) closeMenu(); });
function menuKey(e) {
  const items = [...menu.box.querySelectorAll('.mi:enabled')], i = items.indexOf(document.activeElement), go = d => items[(i + d + items.length) % items.length]?.focus();
  if (e.key === 'Escape') closeMenu(true); else if (e.key === 'ArrowDown') go(1); else if (e.key === 'ArrowUp') go(i < 0 ? 0 : -1); else if (e.key === 'Tab') return closeMenu(true);
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = menuBtns.findIndex(([b]) => b === menu.by), [b, id] = menuBtns[(n + (e.key === 'ArrowRight' ? 1 : -1) + menuBtns.length) % menuBtns.length]; openMenu(b, id); } else return;
  e.preventDefault();
}

/* ---------- 目標・テーマ ---------- */
function askGoal() { $('#lo').value = target.lo || ''; $('#hi').value = target.hi || ''; $('#solid').checked = target.solid; $('#gerr').textContent = ''; $('#goal').showModal(); $('#lo').select(); }
$('#goal form').addEventListener('submit', e => {
  const get = id => { const s = $(id).value.normalize('NFKC').replace(/[\s,字]/g, ''); return !s ? 0 : /^\d{1,7}$/.test(s) ? +s : NaN; }, lo = get('#lo'), hi = get('#hi');
  const err = Number.isNaN(lo) || Number.isNaN(hi) ? '数字を入れてください' : lo && hi && lo > hi ? '上限を下限以上にしてください' : '';
  if (err) { e.preventDefault(); $('#gerr').textContent = err; return; }
  target = { lo, hi, solid: $('#solid').checked }; mem.set('goal', target); stats();
});
for (const d of $$('dialog')) d.addEventListener('click', e => { if (e.target.closest('[data-close]')) return d.close(); if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); });
const THEMES = ['auto', 'light', 'dark'], TNAME = { auto: '自動', light: 'ライト', dark: 'ダーク' }, dark = matchMedia('(prefers-color-scheme: dark)');
let theme = mem.get('theme', 'auto'); if (!THEMES.includes(theme)) theme = 'auto';
function applyTheme() {
  if (theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = theme;
  $('#theme').textContent = 'テーマ：' + TNAME[theme]; $('meta[name=theme-color]').content = theme === 'dark' || (theme === 'auto' && dark.matches) ? '#141619' : '#ecedef';
}
function nextTheme() { theme = THEMES[(THEMES.indexOf(theme) + 1) % 3]; mem.set('theme', theme); applyTheme(); }
dark.addEventListener('change', applyTheme); $('#theme').addEventListener('click', nextTheme);

/* ---------- 入力・押す・キー ---------- */
for (const k of ['a', 'b']) {
  ta[k].addEventListener('input', e => setText(k, ta[k].value, /^(insertText|insertCompositionText|deleteContent)/.test(e.inputType) ? 'type' : ''));
  ta[k].addEventListener('beforeinput', e => { if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); step(e.inputType === 'historyUndo' ? -1 : 1); } });
}
$('#name').addEventListener('input', e => { name = e.target.value.trim(); later(); bar(); });
$('#name').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === 'Escape') && !e.isComposing) e.target.blur(); });
$('#views').addEventListener('click', e => { const v = e.target.dataset.view; if (v) view(v); });
$('#units').addEventListener('click', e => { const u = e.target.dataset.unit; if (u && u !== unit) option(() => unit = u); });
$('#igs').addEventListener('click', e => { const k = e.target.dataset.ig; if (k) option(() => ignore = { ...ignore, [k]: !ignore[k] }); });
$('#diff').addEventListener('pointerdown', e => { if (V === 'side') $('#diff').dataset.sel = e.target.closest('[data-c]')?.dataset.c ?? (e.clientX < innerWidth / 2 ? 'a' : 'b'); });
$('#diff').addEventListener('click', e => { const m = e.target.closest('.m'); if (m && getSelection().isCollapsed) { cur = +m.dataset.i; marks(); } });
const on = (id, f) => $(id).addEventListener('click', f);
on('#prev', () => move(-1)); on('#next', () => move(1)); on('#pa', () => choose('a')); on('#pb', () => choose('b')); on('#alla', () => chooseAll('a')); on('#allb', () => chooseAll('b'));
on('#qa', () => commit({ ...D, q: 'a' })); on('#qb', () => commit({ ...D, q: 'b' }));
on('#see', () => view(layout)); on('#more', () => { const o = $('#stats').toggleAttribute('data-open'); $('#more').ariaExpanded = o; $('#more').textContent = o ? '数を減らす' : '段落・文・原稿用紙も見る'; }); on('#copy', () => out('copy')); on('#refill', refill);

document.addEventListener('keydown', e => {
  if (e.isComposing || e.keyCode === 229) return;
  if (menu) return menuKey(e);
  if ($('dialog[open]')) return;
  const mod = MAC ? e.metaKey : e.ctrlKey, k = e.key.toLowerCase(), typing = e.target.closest('input,textarea,select');
  const go = f => { e.preventDefault(); f(); };
  if (mod && !e.altKey) {
    if (e.target.id === 'name' && k !== 's' && k !== 'o') return; // 作品名の欄は、欄の中だけで取り消す
    if (k === 'z') return go(() => step(e.shiftKey ? 1 : -1)); if (k === 'y') return go(() => step(1));
    if (k === 's') return go(() => out('txt')); if (k === 'o') return go(() => pickFile('a'));
    return;
  }
  if (e.altKey && !mod) {
    if (e.key === 'ArrowDown') return go(() => move(1)); if (e.key === 'ArrowUp') return go(() => move(-1));
    const v = ['input', 'side', 'uni', 'done'][+(e.code.match(/^Digit([1-4])$/)?.[1] ?? 0) - 1]; if (v) return go(() => view(v));
    return;
  }
  if (typing || mod || e.altKey) return;
  if (e.key === '?') return go(() => $('#keys').showModal());
  if (V !== 'side' && V !== 'uni' || e.shiftKey) return;
  if (k === 'n') go(() => move(1)); else if (k === 'p') go(() => move(-1)); else if (e.key === 'ArrowLeft') go(() => choose('a')); else if (e.key === 'ArrowRight') go(() => choose('b')); else if (e.key === 'Delete' || e.key === 'Backspace') go(() => choose(null));
});

/* ファイルを落とす。画面の左半分なら左、右半分なら右。2 つなら左と右に 1 つずつ */
const files = e => e.dataTransfer?.types.includes('Files'), half = e => e.clientX < innerWidth / 2 ? 'a' : 'b';
let dropT = 0;
addEventListener('dragover', e => { if (!files(e)) return; e.preventDefault(); $('#dropov').hidden = false; for (const p of $$('#dropov p')) p.classList.toggle('over', p.dataset.side === half(e)); clearTimeout(dropT); dropT = setTimeout(() => $('#dropov').hidden = true, 400); });
addEventListener('drop', async e => { if (!files(e)) return; e.preventDefault(); $('#dropov').hidden = true; const f = [...e.dataTransfer.files], s = half(e); if (f.length > 1) { await read(f[0], 'a'); await read(f[1], 'b'); if (f.length > 2) toast('はじめの 2 つだけを読み込みました'); } else if (f[0]) read(f[0], s); });

/* ---------- 始める ---------- */
applyTheme(); for (const k of $$('#keys td:last-child')) k.textContent = chord(k.textContent.replace(/(Ctrl|Alt)\+/g, m => MAC ? { 'Ctrl+': '⌘', 'Alt+': '⌥' }[m] : m));
paint(); state('');
mine = await hold();
if (!mine) { state(keep ? '保存されません' : '残しません', keep); if (keep) toast('ほかのタブで Differ を開いています。このタブの文章は保存されません', { stay: true, act: '閉じる', run() { } }); }
else if (keep) try {
  const w = await load(), str = x => typeof x === 'string' ? x : '';
  /* 読み込む間に打ち始めていたら、打ったほうを残す */
  if (w && !D.a && !D.b) {
    D = { a: str(w.a), b: str(w.b), ch: Array.isArray(w.ch) ? w.ch : [], q: ['a', 'b'].includes(w.q) ? w.q : 'auto' }; name = $('#name').value = str(w.name); hist = [D]; at = 0;
    ta.a.value = D.a; ta.b.value = D.b;
    const v = mem.get('view', 'input'); if (D.a && D.b && ['side', 'uni', 'done'].includes(v)) V = v;
    recompute(); recount(); paint(); if (D.a || D.b) state('保存済み');
  }
} catch (e) { console.warn(e); mine = false; state('保存されません', true); }
document.documentElement.dataset.ready = '1';

/* 新しい版は裏で用意し、押したときに替える */
if ('serviceWorker' in navigator && isSecureContext) {
  const had = !!navigator.serviceWorker.controller; let told = false, asked = false;
  const tell = w => { if (told || !had) return; told = true; toast('新しい版があります', { stay: true, act: '切り替える', run: () => { asked = true; w.postMessage('go'); } }); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) flush().finally(() => location.reload()); });
  navigator.serviceWorker.register('sw.js').then(r => { if (r.waiting) tell(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') tell(w); }); }); }).catch(e => console.warn('通信がないときの用意ができませんでした', e));
}
