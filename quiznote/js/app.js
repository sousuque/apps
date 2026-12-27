/* 画面。計算は core.js、保存は store.js。
   問題は書き換えずに作り直す（db に新しいものを入れる）。変更はすべて change() を通し、取り消せるようにする。 */
import * as C from './core.js';
import { store, ls } from './store.js';

const $ = s => document.querySelector(s);
const app = $('#app'), memo = $('#memo'), board = $('#board'), edit = $('#edit'), list = $('#list');
const num = n => n.toLocaleString('ja-JP');
const day = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return [d.getFullYear(), p(d.getMonth() + 1), p(d.getDate())]; };
const today = () => day(Date.now()).join('-');
const wide = matchMedia('(min-width:1024px)'), small = matchMedia('(max-width:720px)'), touch = matchMedia('(pointer:coarse)');

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false));
  return el;
}
const SIGN = { more: '⋮', back: '←', next: '→', up: '↑', down: '↓', x: '✕', link: '↗', trash: '🗑' };
const icon = n => h('span', { 'aria-hidden': 'true' }, SIGN[n]);
const btn = (label, onclick, cls = 'btn', more) => h('button', { type: 'button', class: cls, onclick, ...more }, label);
const press = (el, on) => el.setAttribute('aria-pressed', !!on);
const composing = e => e.isComposing || e.keyCode === 229;
const grow = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + el.offsetHeight - el.clientHeight + 'px'; };

/* ---------- 問題と、取り消し ---------- */
let db = new Map();
let sync = null, syncItems = null; // 端末どうしの同期（下の「同期」）
let base = null; // 検索の言葉によらないもの（並べ替えた全問、重複、分野）。問題が変わったら作り直す
const live = () => [...db.values()].filter(q => !q.deleted);
const past = [], future = [];

/* items: { id, patch }（直す）、{ made: 問題 }（足す） */
function change(items, { group, keep } = {}) {
  const now = Date.now(), rec = [], out = [];
  for (const it of items) {
    if (it.made) { rec.push({ id: it.made.id, made: it.made }); out.push(add(it.made)); continue; }
    const old = db.get(it.id);
    if (!old) continue;
    const after = { ...it.patch, updated: it.patch.updated ?? Math.max(now, old.updated + 1) };
    const before = Object.fromEntries(Object.keys(after).map(k => [k, old[k]]));
    rec.push({ id: it.id, before, after });
    out.push(lay(it.id, after));
  }
  if (!rec.length) return;
  const top = past.at(-1);
  if (group && top?.group === group && !future.length) {
    const t = top.rec[0], r = rec[0];
    t.before = { ...r.before, ...t.before }; t.after = { ...t.after, ...r.after };
  } else { past.push({ rec, group, keep }); if (past.length > 100) past.shift(); }
  future.length = 0;
  store.save(out, out.length > 20 ? 0 : 300);
  refresh();
}
const changed = id => { base = null; dirty.add(id); syncItems = null; sync?.poke(); };
const lay = (id, patch) => { db.set(id, { ...db.get(id), ...patch }); changed(id); return { id, patch }; };
const add = q => { db.set(q.id, q); changed(q.id); return { id: q.id, patch: q, made: true }; };
const drop = id => { db.delete(id); made.delete(id); changed(id); return { id, gone: true }; };

function step(from, to, back) {
  const e = from.pop();
  if (!e) return;
  const out = [];
  for (const r of e.rec) {
    if (r.made) out.push(back ? drop(r.id) : add(r.made));
    else if (db.has(r.id)) {
      const p = back ? r.before : r.after, old = db.get(r.id);
      /* 取り消しも新しい変更として残す。読み込みの取り消しだけは、日時も元に戻す（同じファイルをもう一度読めるように） */
      out.push(lay(r.id, e.keep ? p : { ...p, updated: Math.max(Date.now(), old.updated + 1) }));
    }
  }
  e.group = null;
  to.push(e);
  store.save(out, 0);
  if (view.open && (!db.has(view.open) || db.get(view.open).deleted)) closeEdit();
  refresh();
}
const undo = () => step(past, future, true), redo = () => step(future, past, false);

/* ---------- 重複の印 ----------
   答えが同じものは毎回まとめて出す。似た問題文は、手すきの時間に少しずつ調べる */
const dirty = new Set(), near = new Map();
let idle = 0;
const later = globalThis.requestIdleCallback ?? (f => setTimeout(() => { const t = performance.now(); f({ timeRemaining: () => 12 - (performance.now() - t) }); }, 60));
let typed = -1e9; // 最後にキーを押した時刻。打っている間は、裏の計算をしない
addEventListener('keydown', () => { typed = performance.now(); }, true);
addEventListener('input', () => { typed = performance.now(); }, true);
function watchDup() {
  if (idle || !dirty.size && !scan) return;
  const rest = 500 - (performance.now() - typed);
  idle = rest > 0 ? setTimeout(() => { idle = 0; watchDup(); }, rest) : later(findNear, { timeout: 2000 });
}
let scan = null; // 全問を調べている途中のもの
const pair = (a, b) => { for (const [x, y] of [[a, b], [b, a]]) (near.get(x) ?? near.set(x, new Set()).get(x)).add(y); };
function findNear(t) {
  idle = 0;
  let hit = false;
  if (!scan && dirty.size > 50) { dirty.clear(); near.clear(); hit = true; scan = C.scanText(live()); }
  do {
    if (scan) { // 途中で変わった問題は dirty に入るので、このあとで調べ直す
      const { value, done } = scan.next();
      if (done) scan = null; else for (const o of value.near) { pair(value.q.id, o.id); hit = true; }
      continue;
    }
    const id = dirty.values().next().value;
    if (id === undefined) break;
    dirty.delete(id);
    for (const o of near.get(id) ?? []) { near.get(o)?.delete(id); hit = true; }
    near.delete(id);
    const q = db.get(id);
    if (!q || q.deleted) continue;
    for (const o of db.values()) if (o.id !== id && !o.deleted && C.compare(q, o)?.kind === 'text') { pair(id, o.id); hit = true; }
  } while (t.timeRemaining() > 3);
  if (hit) { redraw = true; base = null; }
  if (redraw && !drag && !pressing && (!dirty.size && !scan || performance.now() - drawn > 700)) { redraw = false; if (!view.open) renderList(); }
  watchDup();
}
let redraw = false, drawn = 0, pressing = false;
/* 押している間は、裏の計算での描き直しを待つ */
addEventListener('pointerdown', () => { pressing = true; }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(() => { pressing = false; if (redraw && !drag && !view.open) { redraw = false; renderList(); } }), true);
const dupIds = all => { const s = C.sameAnswerIds(all); for (const [id, o] of near) if (o.size) s.add(id); return s; };

/* ---------- 一覧 ---------- */
const view = { q: '', genre: '', levels: new Set(), dup: false, hide: new Set(), tab: 'all', open: null, order: [], sort: ls.get('sort') === 'created' ? 'created' : 'updated' };
const PAGE = 50, limit = {};
const conds = () => (view.genre ? 1 : 0) + (view.levels.size ? 1 : 0) + (view.dup ? 1 : 0);
const reset = () => { for (const k in limit) delete limit[k]; for (const c of board.querySelectorAll('.cards')) c.scrollTop = 0; };

function hits() {
  if (base?.sort !== view.sort) { const all = live().sort(C.sorter(view.sort)); base = { sort: view.sort, all, dup: dupIds(all), used: C.genreList(all).used }; }
  const { all, dup, used } = base, f = { terms: C.terms(view.q), genre: view.genre, levels: view.levels, dup: view.dup && dup };
  return { all, dup, used, hit: all.filter(q => C.match(q, f)) };
}
const lanes = () => (wide.matches ? C.STAGES : [view.tab]);
const inLane = (hit, k) => (k === 'all' ? hit : hit.filter(q => q.stage === k));

/* first: 見える分だけを先に出し、残りは手が止まってから足す（検索で 1 文字打つたびに、すべてを並べ直さない） */
let rest = 0;
function fit(qs) {
  const w = (wide.matches ? board.clientWidth / 4 : board.clientWidth) - 80; // 15px の文字が 1 行に入る幅
  let y = 0, i = 0;
  for (; i < qs.length && y < board.clientHeight; i++) y += 40 + 25 * Math.min(3, Math.ceil((qs[i].question || qs[i].memo).length * 15 / w)) + (qs[i].answer ? 66 : 0);
  return i + 1;
}
function renderList(first) {
  drawn = performance.now();
  clearTimeout(rest);
  if (first) rest = setTimeout(() => { if (!view.open) renderList(); }, 150);
  const { all, dup, used, hit } = hits(), keep = document.activeElement?.closest?.('.card')?.dataset.id, onMore = document.activeElement?.closest?.('.card .ib');
  const cut = view.q.trim() || conds();
  $('#count').textContent = !all.length ? '' : (cut ? `${num(all.length)}問中${num(hit.length)}問` : `${num(all.length)}問`) + (view.dup && (scan || dirty.size > 50) ? '（調べています…）' : '');
  $('#clear').hidden = !conds();
  $('#more').textContent = conds() ? '絞り込み ' + conds() : '絞り込み';
  renderConds(used);
  $('#tabs').replaceChildren(...['all', ...C.STAGES].map(k => h('button', { type: 'button', class: 'buzzer', role: 'tab', 'data-tab': k, 'aria-selected': String(view.tab === k), tabindex: view.tab === k ? 0 : -1, 'aria-controls': 'board' },
    k === 'all' ? 'すべて' : C.STAGE_NAME[k], h('small', null, num(inLane(hit, k).length)))));

  const ks = lanes();
  if (board.dataset.ks !== ks.join()) { board.dataset.ks = ks.join(); board.replaceChildren(...ks.map(column)); }
  board.classList.toggle('wide', wide.matches);
  board.style.setProperty('--cols', ks.map(k => (view.hide.has(k) ? '48px' : 'minmax(0,1fr)')).join(' '));
  for (const [i, k] of ks.entries()) {
    const col = board.children[i], cards = col.querySelector('.cards'), mine = inLane(hit, k), shut = wide.matches && view.hide.has(k);
    col.classList.toggle('shut', shut);
    const hd = col.querySelector('.chd');
    hd.lastChild.textContent = num(mine.length);
    hd.setAttribute('aria-expanded', String(!shut));
    cards.hidden = shut;
    if (shut) { cards.replaceChildren(); continue; }
    const n = limit[k] ?? PAGE;
    place(cards, mine.length ? mine.slice(0, first ? Math.min(n, fit(mine)) : n).map(q => card(q, dup.has(q.id), k === 'all')) : [empty(all, cut, k)]);
  }
  view.order = ks.filter(k => !(wide.matches && view.hide.has(k))).flatMap(k => inLane(hit, k)).map(q => q.id);
  if (keep) { const c = board.querySelector(`.card[data-id="${keep}"]`); c?.querySelector(onMore ? '.ib' : '.go').focus({ preventScroll: true }); }
}
/* 並びの違うところだけを動かす。同じものを置き直すと、押している途中のクリックが消える */
function place(ul, els) {
  const want = new Set(els);
  for (const c of [...ul.children]) if (!want.has(c)) c.remove();
  els.forEach((e, i) => { if (ul.children[i] !== e) ul.insertBefore(e, ul.children[i] ?? null); });
}
const column = k => h('section', { class: 'col', 'data-stage': k, 'aria-label': C.STAGE_NAME[k] ?? 'すべて' },
  h('button', { type: 'button', class: 'buzzer chd', title: 'この段階を隠す・表示する', onclick() { view.hide.has(k) ? view.hide.delete(k) : view.hide.add(k); renderList(); } }, C.STAGE_NAME[k] ?? 'すべて', h('small')),
  h('ul', { class: 'cards', onscroll(e) { const c = e.target; if (c.scrollTop + c.clientHeight > c.scrollHeight - 400 && c.childElementCount >= (limit[k] ?? PAGE)) { limit[k] = (limit[k] ?? PAGE) + PAGE; renderList(); } } }));
function empty(all, cut, k) {
  if (!all.length && (k === 'seed' || k === 'all')) return h('li', { class: 'none' }, '思いついたことを入力欄に書いて Enter を押すと、「種」として保存します。メモはこのブラウザの中に置き、「同期」を入れない限り、外へは送りません。');
  return h('li', { class: 'none' }, cut ? ['見つかりません ', btn('検索と絞り込みを外す', clearAll, 'link')] : 'まだありません');
}
/* 変わっていないカードは使い回す。検索で 1 文字打つたびに作り直すと、問題が多いときに遅れる */
const made = new Map();
function card(q, dup, withStage) {
  const c = made.get(q.id);
  if (c?.q === q && c.dup === dup && c.withStage === withStage) return c.el;
  const el = makeCard(q, dup, withStage);
  made.set(q.id, { q, dup, withStage, el });
  return el;
}
function makeCard(q, dup, withStage) {
  const miss = C.missing(q), state = C.sentState(q), sent = [];
  if (withStage) sent.push([C.STAGE_NAME[q.stage], ' ' + q.stage]);
  if (q.genre) sent.push([q.genre]);
  if (q.level) sent.push(['難易度 ' + q.level]);
  return h('li', { class: 'card', 'data-id': q.id },
    h('button', { type: 'button', class: 'go', onclick: () => openEdit(q.id) },
      h('span', { class: 'tx' }, (q.question.trim() || q.memo.trim() || q.answer || '（空の問題）').slice(0, 300)),
      q.answer && h('span', { class: 'pill' }, q.answer)),
    h('div', { class: 'mt' }, sent.map(([s, k = '']) => h('span', { class: 'badge' + k }, s)),
      miss.length > 0 && btn('不足 ' + miss.length, () => toast('足りないもの：' + miss.join('、')), 'badge', { title: '足りないもの：' + miss.join('、') }),
      state && h('span', { class: 'badge' + (state === 'changed' ? ' checked' : ''), title: state === 'changed' ? 'quizstudio へ送ったあとに直しました' : 'quizstudio へ送りました' }, state === 'changed' ? '変更あり' : '送信済み'),
      dup && h('span', { class: 'badge dup', title: '答えが同じか、よく似た問題があります' }, '重複')),
    h('button', { type: 'button', class: 'ib sm', 'aria-label': '段階と削除', title: '段階と削除', 'aria-haspopup': 'true', onclick: e => openMenu(e.currentTarget, cardMenu(q.id)) }, icon('more')));
}
const cardMenu = id => [
  ...C.STAGES.map(s => ({ label: C.STAGE_NAME[s], checked: db.get(id).stage === s, run: () => move(id, s) })),
  null, { label: 'quizstudio へ送る', disabled: !C.canSend(db.get(id)), run: () => send([db.get(id)]) }, null, { label: '削除', run: () => remove(id) },
];

function renderConds(used) {
  const sel = $('#genre'), sig = used.join('\n');
  if (sel.dataset.sig !== sig) {
    sel.dataset.sig = sig;
    sel.replaceChildren(h('option', { value: '' }, '分野: すべて'), ...used.map(x => h('option', { value: x }, x)), h('option', { value: C.NO_GENRE }, '分野: なし'));
  }
  if (view.genre && view.genre !== C.NO_GENRE && !used.includes(view.genre)) view.genre = '';
  sel.value = view.genre;
  for (const b of $('#levels').children) press(b, view.levels.has(+b.dataset.v));
  press($('#dup'), view.dup);
}
$('#levels').append(...[1, 2, 3, 4, 5, 0].map(v => btn(v || 'なし', () => { view.levels.has(v) ? view.levels.delete(v) : view.levels.add(v); reset(); renderList(); }, 'chip', { 'data-v': v, 'aria-pressed': 'false' })));
$('#genre').onchange = e => { view.genre = e.target.value; reset(); renderList(); };
$('#dup').onclick = () => { view.dup = !view.dup; reset(); renderList(); };
$('#q').oninput = e => { view.q = e.target.value; reset(); renderList(true); };
const clearConds = () => { view.genre = ''; view.levels.clear(); view.dup = false; };
const clearAll = () => { clearConds(); view.q = $('#q').value = ''; reset(); renderList(); };
$('#clear').onclick = () => { clearConds(); reset(); renderList(); $('#q').focus(); };
$('#more').onclick = e => e.currentTarget.setAttribute('aria-expanded', String($('#cond').classList.toggle('open')));
const setTab = k => { view.tab = k; delete limit[k]; renderList(); board.querySelector('.cards').scrollTop = 0; $('#tabs [aria-selected=true]').scrollIntoView({ block: 'nearest', inline: 'center' }); };
$('#tabs').onclick = e => { const k = e.target.closest('[data-tab]')?.dataset.tab; if (k) setTab(k); };
$('#tabs').onkeydown = e => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!d) return;
  const ks = ['all', ...C.STAGES];
  setTab(ks[(ks.indexOf(view.tab) + d + ks.length) % ks.length]);
  $('#tabs [aria-selected=true]').focus();
};
wide.addEventListener('change', () => { if (!view.open) renderList(); });

function move(id, stage) {
  const q = db.get(id);
  if (!q || q.stage === stage) return;
  change([{ id, patch: { stage } }]);
  const miss = C.missing(db.get(id)), name = C.STAGE_NAME[stage];
  if (miss.length) toast(`${name}に移しました（足りないもの：${miss.join('、')}）`);
  else if (!view.open && !wide.matches && view.tab !== 'all') toast(name + 'に移しました');
}
/* quizstudio へ送る。送った印は中身の変更ではないので、更新日時を進めず、取り消しの対象にもしない */
function send(qs) {
  qs = qs.filter(C.canSend);
  if (!qs.length) return;
  try { localStorage.setItem(C.STUDIO_KEY, C.putStudio(localStorage.getItem(C.STUDIO_KEY), qs)); } catch (e) {
    toast(`quizstudio へ送れませんでした（${e.name === 'QuotaExceededError' ? 'ブラウザの保存領域が足りません' : e.message}）`, { err: true });
    return;
  }
  const at = Date.now();
  store.save(qs.map(q => lay(q.id, { sent: { at, key: C.stamp(q) }, updated: q.updated })), 0);
  refresh();
  toast(`${num(qs.length)}問を quizstudio へ送りました`, { act: 'quizstudio を開く', run: () => window.open('../quizstudio/#quiznote', 'quizstudio') });
}
function sendDialog() {
  const { all, hit } = hits(), done = all.filter(q => q.stage === 'done'), sets = { fresh: done.filter(q => C.sentState(q) !== 'sent'), done, hit };
  let range = sets.fresh.some(C.canSend) ? 'fresh' : done.some(C.canSend) ? 'done' : 'hit';
  const hint = h('p', { class: 'hint' }), n = k => sets[k].filter(C.canSend).length, go = btn('送る', () => { d.close(); send(sets[range]); }, 'btn pri');
  const draw = () => {
    const skip = sets[range].length - n(range);
    go.disabled = !n(range);
    hint.textContent = `${num(n(range))}問を、quizstudio の「quiznote から」に入れます。quizstudio のほかの一覧には、そこで移すまで入りません。前に送った問題は、新しい内容に替わります。` + (skip ? `問題文か答えのない${num(skip)}問は送りません。` : '');
  };
  const d = dialog('quizstudio へ送る', null, h('div', null, h('div', { class: 'field' }, h('span', null, '送る問題'),
    chips([['fresh', `完成で、まだのもの（${num(n('fresh'))}問）`, !n('fresh')], ['done', `完成すべて（${num(n('done'))}問）`, !n('done')], ['hit', `今の絞り込み（${num(n('hit'))}問）`, !n('hit')]], () => range, v => { range = v; draw(); })), hint),
  [btn('キャンセル', () => d.close()), go]);
  draw();
}
function remove(id) {
  if (view.open === id) closeEdit();
  change([{ id, patch: { deleted: Date.now() } }]);
  toast('ごみ箱に移しました', { act: '取り消し', run: undo });
}

/* ---------- ドラッグで段階を移す（マウスとペン。指はメニューから） ---------- */
let drag = null;
board.addEventListener('pointerdown', e => {
  const el = e.target.closest('.card');
  if (!el || e.button || e.pointerType === 'touch' || e.target.closest('.ib,.badge') || !wide.matches) return;
  const r = el.getBoundingClientRect(), start = { x: e.clientX, y: e.clientY };
  let ghost = null, over = null;
  const at = ev => document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.col');
  const onMove = ev => {
    if (!ghost) {
      if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) return;
      ghost = el.cloneNode(true); ghost.classList.add('ghost'); ghost.setAttribute('aria-hidden', 'true');
      ghost.style.width = r.width + 'px';
      document.body.append(ghost); document.body.classList.add('drag');
      drag = el.dataset.id;
    }
    ghost.style.left = r.left + ev.clientX - start.x + 'px'; ghost.style.top = r.top + ev.clientY - start.y + 'px';
    const c = at(ev);
    if (c !== over) { over?.classList.remove('over'); over = c; over?.classList.add('over'); }
  };
  const end = ev => {
    removeEventListener('pointermove', onMove); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); removeEventListener('keydown', esc, true);
    if (!ghost) return;
    ghost.remove(); over?.classList.remove('over'); document.body.classList.remove('drag'); drag = null;
    if (ev?.type === 'pointerup') {
      addEventListener('click', stop, true); setTimeout(() => removeEventListener('click', stop, true)); // 離したときのクリックで開かないように
      if (over) move(el.dataset.id, over.dataset.stage);
    }
    if (redraw) { redraw = false; renderList(); }
  };
  const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
  const esc = ev => { if (ev.key === 'Escape') { stop(ev); end(); addEventListener('click', stop, { capture: true, once: true }); addEventListener('pointerup', () => setTimeout(() => removeEventListener('click', stop, true)), { once: true }); } };
  addEventListener('pointermove', onMove); addEventListener('pointerup', end); addEventListener('pointercancel', end); addEventListener('keydown', esc, true);
});

/* ---------- すばやい記録 ---------- */
function capture() {
  const s = memo.value.replace(/\r\n?/g, '\n').trim();
  if (!s) return;
  const q = C.fresh(s);
  memo.value = ''; grow(memo);
  change([{ made: q }]); // ここで pending に残るので、下書きを消してよい
  ls.del('draft');
  store.flush();
  navigator.storage?.persist?.().catch(() => { });
  if (view.open || !view.order.slice(0, PAGE).includes(q.id)) toast('種に保存しました');
  else (board.querySelector(`[data-id="${q.id}"]`)?.closest('.cards') ?? {}).scrollTop = 0;
}
let shift = false;
memo.addEventListener('keydown', e => {
  shift = e.shiftKey;
  if (e.key === 'Enter' && !shift && !composing(e)) { e.preventDefault(); capture(); }
});
/* Android の文字盤では、Enter が keydown で分からないことがある */
memo.addEventListener('beforeinput', e => { if (/^insert(LineBreak|Paragraph)$/.test(e.inputType) && !shift && !e.isComposing) { e.preventDefault(); capture(); } });
memo.addEventListener('input', () => { ls.set('draft', memo.value); grow(memo); });
$('#cap').onsubmit = e => { e.preventDefault(); capture(); memo.focus(); };

/* ---------- 編集 ---------- */
let ed = null, serial = 0;
edit.addEventListener('focusin', () => serial++);

function openEdit(id, { push = true, focus = true } = {}) {
  const q = db.get(id);
  if (!q || q.deleted) { closeEdit(); return; }
  stopBuzz();
  if (!view.open) { if (!view.order.includes(id)) view.order = [id, ...view.order]; if (push) { history.pushState({ in: true }, '', '#q=' + id); } } else if (push) history.replaceState(history.state, '', '#q=' + id);
  view.open = id;
  list.hidden = true; edit.hidden = false; app.classList.add('editing');
  buildEdit();
  refresh();
  if (focus) (touch.matches ? edit.querySelector('.back') : ed.els.question).focus({ preventScroll: true }); // 指の画面では、読むだけで文字盤が出ないように
}
/* 一覧に戻る。開いたときに履歴を足していれば、それを戻す（スマホの「戻る」と同じ動きになる） */
function closeEdit() {
  if (!view.open) return;
  if (history.state?.in) { history.back(); leave(); } else { history.replaceState(null, '', location.pathname + location.search); leave(); }
}
function leave() {
  if (!view.open) return;
  const id = view.open;
  stopBuzz();
  view.open = null; ed = null;
  edit.replaceChildren(); edit.hidden = true; list.hidden = false; app.classList.remove('editing');
  store.flush();
  renderList(); title();
  const c = board.querySelector(`.card[data-id="${id}"]`);
  if (c) { c.scrollIntoView({ block: 'nearest' }); c.querySelector('.go').focus({ preventScroll: true }); } else if (!small.matches) memo.focus();
}
const route = () => { const id = /^#q=([\w-]+)$/.exec(location.hash)?.[1]; if (id && id !== view.open) openEdit(id, { push: false }); else if (!id) leave(); };
addEventListener('popstate', route);
const goTo = d => { const i = view.order.indexOf(view.open), id = view.order.slice(d > 0 ? i + 1 : 0, d > 0 ? undefined : i).filter(x => db.has(x) && !db.get(x).deleted).at(d > 0 ? 0 : -1); if (id) openEdit(id, { focus: false }); };
const cur = () => db.get(view.open);
const set = (patch, field) => change([{ id: view.open, patch }], { group: view.open + field + serial });

function buildEdit() {
  const q = cur(), els = {};
  ed = { els, dupOpen: false };
  const area = (k, label, cls, max, extra) => {
    const t = els[k] = h('textarea', { class: 'ta ' + cls, rows: 1, maxlength: max, 'aria-label': label, value: q[k] });
    t.addEventListener('input', () => { grow(t); onText(k, t.value); });
    return h('div', null, h('div', { class: 'lab' }, h('span', null, label), extra), t);
  };
  const line = (k, label, max, more) => {
    const t = els[k] = h('input', { class: 'tf', maxlength: max, value: q[k], autocomplete: 'off', spellcheck: 'false', ...more });
    t.addEventListener('input', () => onText(k, t.value.trim()));
    return h('label', { class: 'fl' }, h('span', null, label), t);
  };
  els.pos = h('span'); els.prev = btn(icon('up'), () => goTo(-1), 'ib sm', { 'aria-label': '前の問題', title: '前の問題（Alt+↑）' }); els.next = btn(icon('down'), () => goTo(1), 'ib sm', { 'aria-label': '次の問題', title: '次の問題（Alt+↓）' });
  els.stage = h('div', { class: 'chips', role: 'group', 'aria-label': '段階' }, C.STAGES.map(s => btn(C.STAGE_NAME[s], () => move(view.open, s), 'buzzer', { 'data-v': s })));
  els.stat = h('div', { class: 'stat' });
  els.qbox = h('div', null, area('question', '問題文', 'q', C.MAX.question), els.stat);
  els.buzz = h('div', { hidden: true });
  els.dups = h('div', { class: 'dups', hidden: true });
  els.level = h('div', { class: 'chips', role: 'group', 'aria-label': '難易度' }, [1, 2, 3, 4, 5, null].map(v => btn(v ?? 'なし', () => set({ level: v }, 'level'), 'chip', { 'data-v': v ?? '', title: { 1: '易しい', 5: '難しい' }[v] })));
  els.altsChecked = h('input', { type: 'checkbox', onchange: e => set({ altsChecked: e.target.checked }, 'altsChecked') });
  els.alts = h('ul', { class: 'rows' }); els.sources = h('ul', { class: 'rows' });
  els.lead = h('div', { class: 'lead' });
  els.genres = h('datalist', { id: 'genres' });
  edit.replaceChildren(
    h('div', { class: 'ehd' },
      h('button', { type: 'button', class: 'btn sm back', onclick: closeEdit, title: '一覧に戻る（Esc）' }, icon('back'), '一覧'),
      h('span', { class: 'pos' }, els.prev, els.next, els.pos), els.stage, h('span', { class: 'sp' }),
      btn(icon('trash'), () => remove(view.open), 'ib del', { 'aria-label': '削除', title: '削除（ごみ箱に移す）' })),
    h('div', { class: 'ebody' },
      h('div', { class: 'side' },
        area('memo', '最初のメモ', '', C.MAX.question, btn('問題文に写す', copyMemo, 'link')),
        els.qbox, els.buzz, els.dups),
      h('div', { class: 'side' },
        h('div', { class: 'two' }, line('answer', '答え', C.MAX.answer), line('yomi', '読み', C.MAX.answer)),
        h('div', null, h('div', { class: 'lab' }, h('span', null, '別解'), btn('＋ 別解を足す', () => addRow(altRow, els.alts, ''), 'link')), els.alts,
          h('label', { class: 'chk' }, els.altsChecked, '別解を確認した（ない場合も）')),
        h('div', { class: 'two' }, line('genre', '分野', C.MAX.genre, { list: 'genres' }), h('div', { class: 'fl' }, h('span', null, '難易度'), els.level)),
        h('div', null, h('div', { class: 'lab' }, h('span', null, '出典'), btn('＋ 出典を足す', () => addRow(srcRow, els.sources, { title: '', url: '', checked: '' }), 'link')), els.sources),
        area('explanation', '解説', '', C.MAX.explanation), els.lead, els.genres)));
  edit.querySelectorAll('.side').forEach(s => { s.scrollTop = 0; });
  edit.scrollTop = 0;
  rows(true);
  for (const k of ['memo', 'question', 'explanation']) grow(els[k]);
  dupsNow();
}
function onText(k, v) {
  const q = cur();
  if (!q || q[k] === v) return;
  const p = { [k]: v };
  if (k === 'question') p.point = C.movePoint(q.point, q.question, v);
  if (k === 'answer' && q.altsChecked) p.altsChecked = false; // 答えが変われば、別解も確かめ直しになる
  set(p, k);
  if (k !== 'explanation') dupsSoon();
}
function copyMemo() {
  const q = cur(), v = q.question.trim() ? q.question.replace(/\s+$/, '') + '\n' + q.memo : q.memo;
  if (!q.memo.trim()) return;
  serial++; set({ question: v }, 'copy'); dupsSoon();
  ed.els.question.focus();
}

/* 別解と出典の行 */
const readRows = {
  alts: () => [...ed.els.alts.querySelectorAll('input')].map(i => i.value.trim()).filter(Boolean),
  sources: () => [...ed.els.sources.children].map(li => { const [t, u, d] = li.querySelectorAll('input'); return { title: t.value.trim(), url: u.value.trim(), checked: C.isDay(d.value) ? d.value : '' }; }).filter(s => s.title || s.url || s.checked),
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const saveRows = k => { const v = readRows[k](); if (!same(v, cur()[k])) { set({ [k]: v }, k); if (k === 'alts') dupsSoon(); } };
function rows(force) {
  const q = cur();
  for (const [k, make, none] of [['alts', altRow, ''], ['sources', srcRow, { title: '', url: '', checked: '' }]]) {
    const ul = ed.els[k];
    if (!force && same(readRows[k](), q[k])) continue;
    ul.replaceChildren(...(q[k].length ? q[k] : [none]).map(v => make(v)));
  }
}
function addRow(make, ul, v) {
  const max = ul === ed.els.alts ? C.MAX.alts : C.MAX.sources, last = ul.lastElementChild?.querySelector('input');
  if (last && !last.value && ![...ul.lastElementChild.querySelectorAll('input')].some(i => i.value)) { last.focus(); return; }
  if (ul.children.length >= max) { toast(`${max}件までです`); return; }
  ul.append(make(v)); ul.lastElementChild.querySelector('input').focus();
}
const dropRow = (li, k) => { const ul = li.parentNode, n = li.nextElementSibling ?? li.previousElementSibling; serial++; li.remove(); saveRows(k); if (!ul.children.length) rows(true); (n ?? ul.firstElementChild)?.querySelector('input').focus(); };
const altRow = v => {
  const li = h('li', null, h('input', { class: 'tf', value: v, maxlength: C.MAX.answer, 'aria-label': '別解', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'next', oninput: () => saveRows('alts'),
    onkeydown(e) { if (e.key !== 'Enter' || composing(e)) return; e.preventDefault(); const n = li.nextElementSibling; n ? n.querySelector('input').focus() : addRow(altRow, ed.els.alts, ''); } }),
  btn(icon('x'), () => dropRow(li, 'alts'), 'ib sm del', { 'aria-label': 'この別解を外す', title: '外す' }));
  return li;
};
const srcRow = s => {
  const save = () => { saveRows('sources'); link.hidden = !C.isLink(url.value.trim()); if (!link.hidden) link.href = url.value.trim(); };
  const url = h('input', { class: 'tf u', value: s.url, maxlength: 2000, inputmode: 'url', placeholder: 'URL', 'aria-label': '出典の URL', autocomplete: 'off', spellcheck: 'false', oninput: save });
  const date = h('input', { class: 'tf d', type: 'date', value: s.checked, max: '9999-12-31', 'aria-label': '確認日', title: '確認日', oninput: save });
  const link = h('a', { class: 'ib sm', target: '_blank', rel: 'noopener noreferrer', 'aria-label': '出典を開く', title: '出典を開く' }, icon('link'));
  link.hidden = !C.isLink(s.url); if (!link.hidden) link.href = s.url;
  const li = h('li', { class: 'src' },
    h('input', { class: 'tf t', value: s.title, maxlength: 200, placeholder: '題名（本・ページ・番組など）', 'aria-label': '出典の題名', autocomplete: 'off', oninput: save }),
    url, link, date, btn('今日', () => { date.value = today(); save(); }, 'btn sm', { title: '確認日を今日にする' }),
    btn(icon('x'), () => dropRow(li, 'sources'), 'ib sm del', { 'aria-label': 'この出典を外す', title: '外す' }));
  return li;
};

/* 値から決まるところを描き直す。打っている欄には触れない */
function renderEdit() {
  const q = cur(), { els } = ed;
  if (!q) return;
  for (const k of ['memo', 'question', 'explanation', 'answer', 'yomi', 'genre']) {
    const el = els[k];
    if (el !== document.activeElement && el.value !== q[k] || el === document.activeElement && el.value.trim() !== q[k].trim()) { el.value = q[k]; if (el.tagName === 'TEXTAREA') grow(el); }
  }
  rows();
  els.altsChecked.checked = q.altsChecked;
  for (const b of els.stage.children) press(b, b.dataset.v === q.stage);
  for (const b of els.level.children) press(b, b.dataset.v === String(q.level ?? ''));
  const i = view.order.indexOf(q.id);
  els.pos.textContent = `${num(i + 1)} / ${num(view.order.length)}`;
  els.prev.disabled = i <= 0; els.next.disabled = i >= view.order.length - 1;
  const g = C.genreList(live()).all;
  if (els.genres.dataset.sig !== g.join('\n')) { els.genres.dataset.sig = g.join('\n'); els.genres.replaceChildren(...g.map(v => h('option', { value: v }))); }
  const n = C.countChars(q.question);
  els.stat.replaceChildren(h('span', null, `${num(n)}字・約${C.readTime(q.question, speed()).toFixed(1)}秒`),
    ...(q.point ? [h('span', null, '印は ', q.question.slice(0, q.point).split('\n').at(-1).slice(-8), h('b', { class: 'pt' }, '／'), ' ', ptText(q))] : []),
    btn('🎯 早押しを確認', openBuzz, 'btn sm', n ? null : { disabled: true, title: '先に問題文を書いてください' }));
  const next = C.nextStage(q.stage), now = C.missing(q), more = next ? C.missing(q, next) : [];
  els.lead.classList.toggle('ok', !more.length && !now.length);
  els.lead.replaceChildren(...[
    now.length > 0 && h('p', null, `「${C.STAGE_NAME[q.stage]}」に足りないもの：${now.join('、')}`),
    next && more.length > 0 && more.length !== now.length && h('p', null, `次の「${C.STAGE_NAME[next]}」に足りないもの：${more.filter(m => !now.includes(m)).join('、')}`),
    next && !more.length && h('p', null, `「${C.STAGE_NAME[next]}」に必要なものがそろいました`),
    next && !more.length && btn(C.STAGE_NAME[next] + 'へ進める', () => move(view.open, next), 'btn sm pri'),
    !next && !now.length && h('p', null, '必要なものがそろっています'),
    C.canSend(q) && h('div', { class: 'to' }, h('span', null, { '': 'quizstudio へ、まだ送っていません', sent: `quizstudio へ送りました（${day(q.sent?.at).join('.')}）`, changed: 'quizstudio へ送ったあとに直しました' }[C.sentState(q)]),
      btn(C.sentState(q) === 'sent' ? '↗ もう一度送る' : '↗ quizstudio へ送る', () => send([cur()]), 'btn sm')),
  ].filter(Boolean));
  title();
}
const ptText = (q, end = q.point) => {
  const s = C.schedule(q.question, speed()), c = s.findLast(x => x.end <= end), all = s.at(-1);
  return c ? `${num(c.n)}字・約${(c.at / 1000).toFixed(1)}秒（全体の ${Math.round(c.n / all.n * 100)}%）` : '';
};

/* 似た問題 */
let dupTimer = 0;
const dupsSoon = () => { clearTimeout(dupTimer); dupTimer = setTimeout(dupsNow, 400); };
const DUP = { same: '同じ問題かもしれません', answer: '答えが同じです', text: '問題文が似ています' };
function dupsNow() {
  if (!ed) return;
  const found = C.findDup(cur(), [...db.values()]), box = ed.els.dups;
  box.hidden = !found.length;
  if (!found.length) { box.replaceChildren(); return; }
  const acc = h('div', { class: 'acc' + (ed.dupOpen ? ' open' : '') });
  const head = h('button', { type: 'button', class: 'grp', 'aria-expanded': String(ed.dupOpen), onclick() { ed.dupOpen = !ed.dupOpen; acc.classList.toggle('open', ed.dupOpen); head.setAttribute('aria-expanded', String(ed.dupOpen)); } },
    h('span', null, `似た問題 ${num(found.length)}件`), h('small', null, DUP[found[0].kind]), h('i', { class: 'ic', 'aria-hidden': 'true' }));
  acc.append(h('h3', null, head), h('div', { class: 'pn' }, h('div', null, h('ul', { class: 'dl' }, found.slice(0, 20).map(({ q, kind }) => h('li', null,
    h('button', { type: 'button', onclick: () => openEdit(q.id) }, h('small', null, `${DUP[kind]}・${C.STAGE_NAME[q.stage]}`), (q.question.trim() || q.memo).slice(0, 200), q.answer && h('small', null, '答え：' + q.answer))))))));
  const had = box.contains(document.activeElement);
  box.replaceChildren(acc);
  if (had) head.focus();
}

/* ---------- 早押しの確認 ---------- */
const speed = () => { const v = +(ls.get('speed') ?? C.SPEED.def); return v >= C.SPEED.min && v <= C.SPEED.max ? v : C.SPEED.def; };
let bz = null; // { state: ready 全文 / play / stop / end, i: 出した文字の数, plan }
function openBuzz() {
  const q = cur();
  if (!C.countChars(q.question)) return;
  const { els } = ed, plan = C.schedule(q.question, speed());
  const text = h('div', { class: 'bt', onclick(e) { const i = e.target.dataset.i; if (i !== undefined && bz.state !== 'play') mark(plan[i].end); } });
  const spans = plan.map((c, i) => h('span', { 'data-i': i }, c.ch));
  const range = h('input', { type: 'range', id: 'speed', min: C.SPEED.min, max: C.SPEED.max, step: C.SPEED.step, value: speed(), oninput(e) { ls.set('speed', e.target.value); if (bz.state === 'play') pause('stop'); bz.plan = C.schedule(cur().question, speed()); drawBuzz(); renderEdit(); } });
  bz = { state: 'ready', i: plan.length, plan, spans, text, range, raf: 0, t0: 0 };
  Object.assign(bz, {
    info: h('div', { class: 'stat', role: 'status' }), ms: h('span'),
    go: btn('', toggleBuzz, 'circle', { title: '始める・止める（Space）' }), mk: btn('ここに印を付ける', () => mark(bz.plan[bz.i - 1]?.end), 'btn sm pri', { title: '印を付ける（Enter）' }),
    top: btn('↺ 初めから', () => { bz.i = 0; play(); }, 'btn sm'),
    l: btn(icon('back'), () => nudge(-1), 'ib', { 'aria-label': '印を1字前へ', title: '印を1字前へ（←）' }), r: btn(icon('next'), () => nudge(1), 'ib', { 'aria-label': '印を1字後ろへ', title: '印を1字後ろへ（→）' }),
    off: btn('印を外す', () => { serial++; set({ point: null }, 'point'); drawBuzz(); }, 'btn sm'),
  });
  bz.box = h('div', { class: 'buzz', tabindex: -1, role: 'group', 'aria-label': '早押しの確認' },
    h('div', { class: 'speed' }, h('label', { for: 'speed' }, '表示スピード（1文字ごとの間隔: ', bz.ms, '）'), range, h('div', null, h('span', null, '速い'), h('span', null, '遅い'))),
    text, bz.info, bz.go,
    h('div', { class: 'row' }, bz.mk, bz.l, bz.r, bz.top, bz.off, btn('✕ 閉じる', () => { stopBuzz(); ed.els.question.focus(); }, 'btn sm', { title: '閉じる（Esc）' })),
    h('p', { class: 'hint' }, '問題文の文字を押しても、その直後に印が付きます。'),
    h('div', { class: 'keys' }, h('p', null, '⌨ ショートカットキー'), h('ul', null, [['スペース', '始める・止める・続ける'], ['Enter', '止めたところに印を付ける'], ['← →', '印を1字動かす']].map(([k, t]) => h('li', null, h('kbd', null, k), t)))));
  bz.box.addEventListener('click', e => { if (e.detail && e.target !== range) bz?.box.focus({ preventScroll: true }); }); // 押したボタンが Space で二度押しにならないように
  els.qbox.hidden = true; els.buzz.hidden = false; els.buzz.replaceChildren(bz.box);
  drawBuzz();
  bz.box.focus({ preventScroll: true });
  bz.box.scrollIntoView({ block: 'start' });
}
function stopBuzz() {
  if (!bz) return;
  cancelAnimationFrame(bz.raf); bz = null;
  if (ed) { ed.els.buzz.hidden = true; ed.els.buzz.replaceChildren(); ed.els.qbox.hidden = false; grow(ed.els.question); }
}
function play() {
  if (bz.i >= bz.plan.length) bz.i = 0;
  bz.state = 'play';
  bz.t0 = performance.now() - (bz.plan[bz.i - 1]?.at ?? 0);
  cancelAnimationFrame(bz.raf);
  const tick = () => {
    if (!bz) return;
    const t = performance.now() - bz.t0, from = bz.i;
    while (bz.i < bz.plan.length && bz.plan[bz.i].at <= t) bz.i++;
    if (bz.i >= bz.plan.length) { pause('end'); return; }
    if (bz.i !== from) drawBuzz();
    bz.raf = requestAnimationFrame(tick);
  };
  drawBuzz();
  bz.raf = requestAnimationFrame(tick);
}
const pause = s => { cancelAnimationFrame(bz.raf); bz.state = s; drawBuzz(); };
const toggleBuzz = () => (bz.state === 'play' ? pause('stop') : play());
function mark(end) { const q = cur(), p = C.snap(q.question, end); if (!p) return; serial++; set({ point: p }, 'point'); drawBuzz(); }
function nudge(n) { const q = cur(), p = C.stepPoint(q.question, q.point ?? (bz.state === 'stop' ? bz.plan[bz.i - 1]?.end : null) ?? null, n); if (p) mark(p); }
function drawBuzz() {
  const q = cur(), { state, i, plan, spans } = bz, p = q.point;
  spans.forEach((s, k) => s.classList.toggle('off', k >= i));
  const at = p ? plan.findIndex(c => c.end === p) : -1, pt = at >= 0 && (at < i || state !== 'play') ? h('b', { class: 'pt' }, '／') : null;
  bz.text.replaceChildren(...(pt ? [...spans.slice(0, at + 1), pt, ...spans.slice(at + 1)] : spans));
  bz.info.textContent = state === 'ready' || state === 'end' ? (p ? '印は ' + ptText(q) : '答えが決まるところで止めて、印を付けます') : i ? 'ここまで ' + ptText(q, plan[i - 1].end) : '';
  bz.info.setAttribute('aria-live', state === 'play' ? 'off' : 'polite');
  const [sign, word] = { ready: ['▶', '始める'], play: ['●', '止める'], stop: ['▶', '続ける'], end: ['↺', 'もう一度'] }[state];
  if (bz.go.dataset.v !== state) { bz.go.dataset.v = state; bz.go.replaceChildren(h('b', { 'aria-hidden': 'true' }, sign), word); }
  bz.mk.disabled = state !== 'stop' || !i; bz.top.disabled = state === 'ready'; bz.off.hidden = !p;
  bz.l.disabled = bz.r.disabled = state === 'play' || (!p && state !== 'stop');
  bz.ms.textContent = speed() + 'ms';
}
document.addEventListener('visibilitychange', () => { if (document.hidden && bz?.state === 'play') pause('stop'); });

/* ---------- メニュー ---------- */
let menu = null;
function openMenu(at, items) {
  closeMenu(true);
  const el = h('div', { class: 'menu', role: 'menu' }, items.map(m => m === null ? h('div', { class: 'msep', role: 'separator' })
    : h('button', { type: 'button', class: 'mi', role: m.checked !== undefined ? 'menuitemradio' : 'menuitem', 'aria-checked': m.checked?.toString(), disabled: m.disabled || !m.run, onclick: () => { closeMenu(); at.focus({ preventScroll: true }); m.run(); } }, m.label, m.key && h('kbd', null, m.key))));
  document.body.append(el);
  const r = at.getBoundingClientRect(), b = el.getBoundingClientRect();
  el.style.left = Math.max(8, Math.min(r.left + b.width > innerWidth - 8 ? r.right - b.width : r.left, innerWidth - b.width - 8)) + 'px';
  el.style.top = Math.max(8, r.bottom + b.height > innerHeight - 8 && r.top > b.height ? r.top - b.height : Math.min(r.bottom, innerHeight - b.height - 8)) + 'px';
  at.setAttribute('aria-expanded', 'true');
  menu = { el, at };
  el.querySelector('.mi:not(:disabled)')?.focus();
  el.onkeydown = e => {
    const all = [...el.querySelectorAll('.mi:not(:disabled)')], i = all.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus(); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); all.at(e.key === 'Home' ? 0 : -1)?.focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeMenu(); at.focus(); }
  };
}
function closeMenu(now) {
  if (!menu) return;
  const { el, at } = menu;
  menu = null; at.setAttribute('aria-expanded', 'false');
  if (now) { el.remove(); return; }
  el.classList.add('out'); setTimeout(() => el.remove(), 180);
}
addEventListener('pointerdown', e => { if (menu && !menu.el.contains(e.target) && !menu.at.contains(e.target)) closeMenu(); }, true);
addEventListener('resize', () => closeMenu(true));

const mac = /Mac|iPhone|iPad/.test(navigator.platform), key = s => (mac ? s.replace('Ctrl+Shift+', '⌘⇧').replace('Ctrl+', '⌘') : s);
const setSort = s => { view.sort = s; ls.set('sort', s); reset(); if (!view.open) renderList(); };
const pickFile = () => $('#file').click();
function mainMenu() {
  const n = [...db.values()].filter(q => q.deleted).length, last = +ls.get('exported');
  return [
    { label: '取り消し', key: key('Ctrl+Z'), disabled: !past.length, run: undo }, { label: 'やり直し', key: key('Ctrl+Shift+Z'), disabled: !future.length, run: redo }, null,
    ...(small.matches ? [{ label: '読み込む…', run: pickFile }, { label: '書き出す…', run: exportDialog }, { label: 'quizstudio へ送る…', run: sendDialog }] : []),
    { label: '同期…', run: syncDialog }, { label: '控えを書き出す（JSON）', key: key('Ctrl+S'), run: backup }, { label: '最後の書き出し：' + (last ? day(last).join('.') : 'なし') }, { label: `ごみ箱（${num(n)}）…`, run: trashDialog }, null,
    { label: '更新の新しい順', checked: view.sort === 'updated', run: () => setSort('updated') }, { label: '作成の新しい順', checked: view.sort === 'created', run: () => setSort('created') },
    ...(touch.matches ? [] : [null, { label: 'キーの一覧…', key: '?', run: keysDialog }])];
}
$('#menuAll').onclick = e => (menu ? closeMenu() : openMenu(e.currentTarget, mainMenu()));
$('#import').onclick = pickFile;
$('#send').onclick = sendDialog;
$('#brand').onclick = () => (view.open ? closeEdit() : clearAll());
$('#export').onclick = () => exportDialog();

/* ---------- 知らせる ---------- */
function toast(text, { err, act, run, stay } = {}) {
  const el = h('div', { class: 'toast' + (err ? ' err' : '') }, text, act && btn(act, () => { el.remove(); run(); }, 'link'));
  const box = $('#toasts');
  while (box.children.length > 2) box.firstChild.remove();
  box.append(el);
  if (!stay) setTimeout(() => el.remove(), err || act ? 6000 : 2600);
}
const STATE = { saving: '保存中…', saved: '保存済み', failed: '保存されません' };
let warned = false;
store.on((s, e) => {
  const el = $('#state');
  el.textContent = STATE[s]; el.classList.toggle('err', s === 'failed');
  if (s === 'failed' && !warned) { warned = true; console.warn(e); toast('このブラウザには保存できません（JSON で書き出してください）', { err: true }); }
  if (s === 'saved') warned = false;
}, from => { // ほかのタブでの変更
  for (const { id, patch, made, gone } of from) {
    if (gone) drop(id); else if (made && !db.has(id)) add(patch); else if (db.has(id)) lay(id, patch);
  }
  if (view.open && (!db.has(view.open) || db.get(view.open).deleted)) { closeEdit(); toast('この問題は、別のタブで削除されました'); }
  refresh();
  if (ed) dupsSoon();
});

/* ---------- ダイアログ ---------- */
function dialog(name, note, body, acts, cls) {
  const d = h('dialog', { class: cls, 'aria-labelledby': 'dlgT' }, h('h2', { id: 'dlgT' }, name, note && h('small', null, note)), body, h('div', { class: 'acts' }, acts));
  d.addEventListener('close', () => d.remove());
  d.addEventListener('pointerdown', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
  document.body.append(d); d.showModal();
  return d;
}
const chips = (opts, get, pick) => { const el = h('div', { class: 'chips' }, opts.map(([v, label, off]) => btn(label, () => { pick(v); draw(); }, 'chip', { 'data-v': v, disabled: off }))); const draw = () => { for (const b of el.children) press(b, b.dataset.v === get()); }; draw(); return el; };

function save(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type })), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
}
function backup() {
  if (!db.size) { toast('書き出す問題がありません'); return; }
  const name = `quiznote-${today()}.json`;
  save(name, C.toJSON([...db.values()].sort(C.sorter('created'))), 'application/json');
  ls.set('exported', Date.now());
  toast(`${num(live().length)}問を書き出しました：${name}`);
}
function exportDialog() {
  const { all, hit } = hits();
  if (!db.size) { toast('書き出す問題がありません'); return; }
  let fmt = 'json', range = hit.length < all.length && hit.length ? 'hit' : 'all';
  const hint = h('p', { class: 'hint' }), box = h('div', { class: 'field' }, h('span', null, '範囲'), chips([['all', `すべて（${num(all.length)}問）`], ['hit', `今の絞り込み（${num(hit.length)}問）`, !hit.length || hit.length === all.length]], () => range, v => { range = v; draw(); }));
  const draw = () => {
    box.hidden = fmt === 'json';
    hint.textContent = fmt === 'json' ? `${num(all.length)}問${db.size > all.length ? `と、ごみ箱の ${num(db.size - all.length)}問` : ''}を、控えとして書き出します。ほかの端末で読み込むと、そこの問題と1つにまとまります。`
      : `${num(range === 'all' ? all.length : hit.length)}問を、表計算ソフトで開ける形で書き出します。ごみ箱の問題は含みません。`;
  };
  const d = dialog('書き出し', null, h('div', null, h('div', { class: 'field' }, h('span', null, '形式'), chips([['json', 'JSON'], ['csv', 'CSV']], () => fmt, v => { fmt = v; draw(); })), box, hint), [
    btn('キャンセル', () => d.close()),
    btn('書き出す', () => {
      d.close();
      if (fmt === 'json') { backup(); return; }
      const out = range === 'all' ? all : hit, name = `quiznote-${today()}.csv`;
      if (!out.length) { toast('書き出す問題がありません'); return; }
      save(name, C.toCSV(out), 'text/csv;charset=utf-8');
      toast(`${num(out.length)}問を書き出しました：${name}`);
    }, 'btn pri')]);
  draw();
}
async function importFiles(files) {
  files = [...files];
  if (!files.length) return;
  const items = [];
  let bad = 0;
  for (const f of files) {
    try {
      if (f.size > 20 * 1024 * 1024) throw new Error('20MB を超えています');
      const text = C.decode(await f.arrayBuffer()), r = /\.json$/i.test(f.name) || /^\uFEFF?\s*\{/.test(text) ? C.fromJSON(text) : C.fromCSV(text);
      items.push(...r.items); bad += r.bad;
    } catch (e) { toast(`${f.name} を読み込めませんでした（${e.message}）`, { err: true }); if (files.length === 1) return; }
  }
  const plan = C.planImport(items, db), gone = plan.add.filter(q => q.deleted).length, n = plan.add.length + plan.update.length;
  const tail = bad ? `${num(bad)}件は読み込めませんでした（問題文も答えもメモもない）` : '';
  if (!n) { toast(tail || (plan.skip ? `新しい問題はありませんでした（${num(plan.skip)}問は、もうあります）` : '問題が見つかりませんでした')); return; }
  const row = (k, v) => v > 0 && [h('dt', null, k), h('dd', null, num(v) + '問')];
  const d = dialog('読み込み', files.length > 1 ? `${files.length}個のファイル` : files[0].name, h('div', null,
    h('dl', { class: 'kv' }, row('足す', plan.add.length - gone), row('ごみ箱に足す', gone), row('新しくする', plan.update.length), row('変わらない', plan.skip), row('読めない', bad)),
    h('p', { class: 'hint' }, '今ある問題は消えません。取り消しで元に戻せます。')), [
    btn('キャンセル', () => d.close()),
    btn('読み込む', () => {
      d.close();
      change([...plan.add.map(made => ({ made })), ...plan.update], { keep: true });
      if (ed) dupsSoon();
      toast(`${num(n)}問を読み込みました`, { act: '取り消し', run: undo });
    }, 'btn pri')]);
}
$('#file').onchange = e => { importFiles(e.target.files); e.target.value = ''; };

function trashDialog() {
  const ul = h('ul', { class: 'trash' }), all = btn('すべて完全に削除する…', () => purge([...db.values()].filter(q => q.deleted)), 'btn del');
  const draw = () => {
    const qs = [...db.values()].filter(q => q.deleted).sort((a, b) => b.deleted - a.deleted);
    all.hidden = !qs.length;
    ul.replaceChildren(...qs.map(q => h('li', null, h('div', null, (q.question.trim() || q.memo || q.answer).slice(0, 120)), h('div', { class: 'row' },
      h('small', null, `${/-x\w+$/.test(q.id) ? '同期で重なったもの・' : ''}あと ${Math.max(0, Math.ceil((q.deleted + C.TRASH_LIFE - Date.now()) / 864e5))}日で消えます`),
      h('span', { class: 'row' }, btn('戻す', () => { change([{ id: q.id, patch: { deleted: null } }]); draw(); }, 'link'), btn('完全に削除する…', () => purge([q]), 'link del'))))),
    ...(qs.length ? [] : [h('li', null, h('small', null, 'ごみ箱は空です'))]));
  };
  const purge = qs => {
    const name = qs.length > 1 ? `ごみ箱の ${num(qs.length)}問` : `「${(qs[0].question.trim() || qs[0].memo || qs[0].answer).slice(0, 40)}」`;
    const no = btn('キャンセル', () => c.close()), c = dialog('完全に削除', null, h('p', null, `${name}を削除します。この操作は元に戻せません。書き出したファイルは消えません。`), [no,
      btn('削除する', () => { store.save(qs.map(q => drop(q.id)), 0); c.close(); draw(); refresh(); }, 'btn warn')], 'confirm');
    no.focus();
  };
  const d = dialog('ごみ箱', null, ul, [all, btn('閉じる', () => d.close())]);
  draw();
}
function keysDialog() {
  const sec = (name, rs) => [h('tr', null, h('th', { colspan: 2 }, name)), ...rs.map(([k, v]) => h('tr', null, h('td', null, k), h('td', null, h('span', null, v))))];
  const d = dialog('キーの一覧', null, h('table', { class: 'kt' }, h('tbody', null,
    sec('どこでも', [['入力欄へ', 'N'], ['検索へ', '/'], ['取り消し／やり直し', key('Ctrl+Z') + ' ／ ' + key('Ctrl+Shift+Z')], ['読み込む', key('Ctrl+O')], ['控えを書き出す（JSON）', key('Ctrl+S')], ['手前から 1 つずつ閉じる', 'Esc']]),
    sec('入力欄', [['種として保存', 'Enter'], ['改行', 'Shift+Enter']]),
    sec('編集', [['前／次の問題', 'Alt+↑ ／ Alt+↓']]),
    sec('早押しの確認', [['始める・止める・続ける', 'Space'], ['ここに印を付ける', 'Enter'], ['印を1字動かす', '← ／ →']]))), [btn('閉じる', () => d.close())]);
}

/* ファイルは画面のどこに落としても受け取る */
let over = 0;
const isFile = e => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', e => { if (isFile(e)) { over++; $('#dropov').hidden = false; } });
addEventListener('dragleave', e => { if (isFile(e) && --over <= 0) { over = 0; $('#dropov').hidden = true; } });
addEventListener('dragover', e => { if (isFile(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!isFile(e)) return; e.preventDefault(); over = 0; $('#dropov').hidden = true; if (!document.querySelector('dialog')) importFiles(e.dataTransfer.files); });

/* ---------- キー ---------- */
addEventListener('keydown', e => {
  if (composing(e) || menu || document.querySelector('dialog[open]')) return;
  const t = e.target, typing = t.matches?.('textarea,select,input:not([type=checkbox],[type=range])'), k = e.key.toLowerCase(), hit = f => { e.preventDefault(); f(); };
  if (e.ctrlKey || e.metaKey) {
    if (e.altKey) return;
    if (k === 's') hit(() => { store.flush(); backup(); });
    else if (k === 'o') hit(pickFile);
    else if (k === 'z' && !typing) hit(e.shiftKey ? redo : undo);
    else if (k === 'y' && !typing) hit(redo);
    return;
  }
  if (e.altKey) { if (view.open && (k === 'arrowup' || k === 'arrowdown')) hit(() => goTo(k === 'arrowup' ? -1 : 1)); return; }
  if (k === 'escape') {
    if (bz) hit(() => { stopBuzz(); ed.els.question.focus(); });
    else if (typing) hit(() => { t.blur(); if (view.open) edit.querySelector('.back').focus(); });
    else if (view.open) hit(closeEdit);
    return;
  }
  if (typing) return;
  if (bz && !t.closest?.('.hd,.ehd')) {
    const onBtn = t.closest?.('button'), range = t.type === 'range';
    if (k === ' ' && !onBtn) return hit(toggleBuzz);
    if (k === 'enter' && !onBtn && !range) return hit(() => { if (bz.state === 'stop') mark(bz.plan[bz.i - 1]?.end); });
    if ((k === 'arrowleft' || k === 'arrowright') && !range) return hit(() => { if (!bz.l.disabled) nudge(k === 'arrowleft' ? -1 : 1); });
  }
  if (k === 'n') hit(() => { if (small.matches && view.open) closeEdit(); memo.focus(); });
  else if (k === '/') hit(() => { if (view.open) closeEdit(); $('#q').focus(); });
  else if (k === '?') hit(keysDialog);
});

/* ---------- 同期（../quizsync.js。決まりは SYNC.md） ----------
   同期を入れた人だけが読み込む。入れていなければ、通信は起きない */
const SYNC = { busy: '同期中…', done: '同期済み', offline: 'オフライン', error: '同期できません', denied: '同期できません', out: '同期にログインしてください' };
let Q = null, me = null, syncAt = ['busy', 0], watching = false, drawSync = () => { }, late = 0;
function syncState(s, n = 0) {
  syncAt = [s, n];
  const el = $('#sync');
  el.hidden = !ls.get('sync');
  el.textContent = SYNC[s] + (n && s !== 'done' ? `（${num(n)}件は未送信）` : '');
  el.classList.toggle('err', s === 'error' || s === 'denied' || s === 'out');
  if (s === 'denied') { ls.del('sync'); el.hidden = true; stopSync(); Q.logout(); toast('このアカウントでは同期できません', { err: true }); }
  drawSync();
}
const stopSync = () => { sync?.stop(); sync = null; };
/* 届いたものは続けて来るので、描き直しはまとめる */
const refreshSoon = () => { late ||= setTimeout(() => { late = 0; if (view.open && (!db.has(view.open) || db.get(view.open).deleted)) { closeEdit(); toast('この問題は、ほかの端末で削除されました'); } refresh(); if (ed) dupsSoon(); }, 50); };
const forSync = ({ sent, ...q }) => (sent ? { ...q, sent } : q);
const syncApp = {
  kind: 'notes',
  items: () => syncItems ??= new Map([...db.values()].map(q => [q.id, { data: forSync(q), changed: q.updated }])),
  apply(id, data) {
    if (id === view.open && performance.now() - typed < 1e4) return false; // 書いている最中は待つ
    if (!data) { if (db.has(id)) store.save([drop(id)]); refreshSoon(); return; }
    const q = { ...(C.clean({ ...data, id }) ?? { ...C.fresh(''), ...data, id }), sent: data.sent ?? null };
    store.save([db.has(id) ? lay(id, q) : add(q)]);
    refreshSoon();
  },
  /* 負けたほうの写し。名前を中身から作るので、2 台で同じ写しができても 1 つになる */
  lose(id, data) {
    const now = Date.now(), copy = { ...data, id: `${id.replace(/-x\w+$/, '')}-x${Q.hash(syncApp.core(data))}`.slice(-64), sent: null, deleted: now, updated: now };
    if (db.has(copy.id)) return;
    store.save([add(copy)]);
    refreshSoon();
    toast('ほかの端末でも直していた問題があります。替わった前の内容は、ごみ箱に残しました', { act: 'ごみ箱を開く', run: trashDialog });
  },
  ask: n => new Promise(res => {
    let yes = false;
    const no = btn('消さずに戻す', () => d.close()), d = dialog('同期の確認', null, h('p', null, `この端末から${num(n)}問がなくなっています。ほかの端末からも消しますか？ 心当たりがなければ、戻してください。`), [no, btn('ほかの端末からも消す', () => { yes = true; d.close(); }, 'btn warn')], 'confirm');
    d.addEventListener('close', () => res(yes));
    no.focus();
  }),
  state: syncState,
  trash: d => !!d.deleted,
  core: ({ sent, updated, created, ...d }) => d,
};
/* 読み込みに失敗したものを、ブラウザが覚えて試し直さないことがあるので、つながることを確かめてから読む */
async function loadSync() {
  if (!Q) { await fetch('../quizsync.js', { cache: 'no-cache' }); Q = await import('../../quizsync.js'); }
  await Q.connect();
  if (watching) return;
  watching = true;
  await Q.onUser(u => {
    me = u;
    if (u && ls.get('sync')) { if (sync) stopSync(); sync = Q.start(u.uid, syncApp); } else { stopSync(); if (ls.get('sync')) syncState('out'); }
    drawSync();
  });
}
function wakeSync() {
  if (!ls.get('sync')) return;
  if (!watching) syncState(navigator.onLine ? 'busy' : 'offline');
  loadSync().catch(e => { console.warn('同期', e); syncState(navigator.onLine ? 'error' : 'offline'); });
}
addEventListener('online', () => { if (!watching) wakeSync(); });
function syncDialog() {
  let err = '', ready = false, leaving = false;
  const text = h('p'), hint = h('p', { class: 'hint' });
  /* quizstudio でログインしてあれば、ログインし直さずに始める */
  const start = btn('この端末で同期する', () => { ls.set('sync', '1'); stopSync(); syncState('busy'); sync = Q.start(me.uid, syncApp); draw(); }, 'btn pri');
  const go = btn('Google でログイン', async () => {
    err = ''; go.disabled = true;
    ls.set('sync', '1');
    try { await Q.login(); syncState('busy'); } catch (e) {
      ls.del('sync'); syncState('busy');
      if (!/popup-closed|cancelled/.test(e.code)) { console.warn(e); err = `ログインできませんでした（${e.code === 'auth/popup-blocked' ? '別の窓を開くのを、ブラウザが止めました' : e.code ?? e.message}）`; }
    }
    draw();
  }, 'btn pri');
  /* 止めるのは quiznote だけ。ログアウトは、同じログインを使う quizstudio の同期も止まるので確かめる */
  const halt = () => { ls.del('sync'); stopSync(); syncState('busy'); };
  const off = btn('同期を止める', () => { halt(); draw(); }), out = btn('ログアウト…', () => { leaving = true; draw(); back.focus(); }), keep = btn('控えを書き出す', backup);
  const back = btn('戻る', () => { leaving = false; draw(); }), yes = btn('ログアウトする', async () => { halt(); leaving = false; await Q.logout(); draw(); }, 'btn warn');
  const shut = btn('閉じる', () => d.close()), d = dialog('同期', null, h('div', null, text, hint), [back, yes, keep, out, off, start, go, shut]);
  const draw = () => {
    const want = !!ls.get('sync'), on = !!(me && want);
    text.textContent = leaving ? 'ログアウトすると、このブラウザでは quizstudio の同期も止まります。' : on ? `${me.email} で同期しています：${$('#sync').textContent}` : me ? `${me.email} でログインしています。この端末の quiznote も、ほかの端末とそろえられます。` : 'Google でログインすると、ほかの端末と問題をそろえます。';
    hint.textContent = leaving ? 'quiznote だけを止めるなら、「同期を止める」を使ってください。この端末の問題は、どちらも残ります。' : err || (on ? '止めても、この端末の問題は残ります。片方で消した問題は、もう片方でも消えます。' : `この端末の${num(db.size)}問（ごみ箱も）を、Google のサーバー（Firebase）の、あなただけが読める場所に置きます。ほかの端末の問題と合わせるだけで、消しません。先に控えを書き出しておくと安心です。`);
    hint.style.marginTop = '10px';
    back.hidden = yes.hidden = !leaving; shut.hidden = leaving;
    keep.hidden = on || leaving; out.hidden = !on || leaving; off.hidden = !want || leaving;
    start.hidden = !me || want || leaving; go.hidden = !!me || leaving; go.disabled = !ready;
  };
  drawSync = draw;
  d.addEventListener('close', () => { drawSync = () => { }; });
  $('#sync').hidden = !ls.get('sync');
  draw();
  loadSync().then(() => { ready = true; draw(); }, e => { console.warn(e); err = '同期の準備ができませんでした（通信を確認してください）'; draw(); });
}
$('#sync').onclick = syncDialog;

/* ---------- 描き直し ---------- */
function refresh() {
  if (view.open) { if (bz && bz.text.textContent.replace('／', '') !== cur().question) stopBuzz(); renderEdit(); if (bz) drawBuzz(); } else renderList();
  watchDup();
}
function title() { const q = view.open && cur(); document.title = q ? `${(q.answer || q.question || q.memo).trim().split('\n')[0].slice(0, 30) || '問題'} — quiznote` : 'quiznote'; }

/* iPhone の文字盤は画面を縮めずに重なるので、見えている高さに合わせる */
const vv = window.visualViewport;
if (vv && touch.matches) {
  const fit = () => { const k = innerHeight - vv.height > 80 && vv.scale < 1.05; document.documentElement.style.setProperty('--vh', k ? vv.height + 'px' : '100dvh'); app.style.transform = k && vv.offsetTop ? `translateY(${vv.offsetTop}px)` : ''; };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}
/* 閉じるとき・隠れるとき。途中のものは pending にもあるので、書き終わらなくても次に開いたときに戻る */
addEventListener('pagehide', () => store.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) store.flush(); });
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });

/* ---------- 起動 ---------- */
ls.del('theme'); // 配色を選べた前の版の設定
memo.value = ls.get('draft') ?? '';
memo.addEventListener('focus', () => { memo.selectionStart = memo.value.length; }, { once: true });
if (!location.hash) memo.focus();
/* 読み込みを待つ間に打って保存した種は、読み込んだものに重ねる */
const loaded = await store.load();
for (const q of loaded) if (!db.has(q.id)) add(q);
grow(memo);
if (!$('#state').textContent) $('#state').textContent = STATE.saved;
renderList(); title();
if (location.hash) { route(); if (!view.open) { history.replaceState(null, '', location.pathname); memo.focus(); } }
watchDup();
document.documentElement.dataset.ready = '1';
wakeSync();
/* 書体は、画面を出すのを待たせないように後から読む。通信がなければ端末の書体のまま */
document.head.append(h('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Yusei+Magic&display=swap' }));

/* ---------- 通信がないときの用意（sw.js） ---------- */
if ('serviceWorker' in navigator && isSecureContext) {
  const had = !!navigator.serviceWorker.controller;
  let told = false, asked = false;
  const tell = w => { if (told || !had) return; told = true; toast('新しい版があります', { stay: true, act: '切り替える', run: () => { asked = true; w.postMessage('go'); } }); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) store.flush().finally(() => location.reload()); }); // 押したタブだけを開き直す。ほかのタブで書いている途中のものを動かさない
  navigator.serviceWorker.register('sw.js').then(r => {
    if (r.waiting) tell(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') tell(w); }); });
  }).catch(e => console.warn('通信がないときの用意ができませんでした', e));
}
