/* =========================================================
   keep：作品を失わないためのしくみ（atelia・Imagedit・moviedit・Moxion・Melodix・ScoreNoter が使う）
   1 同じ作品を編集できるタブは 1 つだけにする。ほかのタブで開いていたら知らせて、保存してから移す
   2 版の履歴。編集している間の内容を自動で残し、あとから戻せるようにする
   どちらもブラウザの中だけで行う。端末の外へは送らない。
   決まりは、リポジトリ直下の CLAUDE.md の「作品の保護」にある
   ========================================================= */
(() => {
'use strict';
const ok = 'indexedDB' in window && !!window.crypto?.subtle;
if (!ok) { window.AppKeep = { ok: false, away: false }; return; }
const GAP = 5 * 6e4, HOUR = 36e5, DAY = 864e5, LIFE = 30 * DAY; // 版を残す間隔と、名前のない版が消えるまで
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const TAB = uid();
let cfg = null;

/* ---------- 置き場（IndexedDB「apps-keep」） ----------
   vers   版の見出し { id, app, key: アプリ:作品, doc, at: 内容の日時, put: 残した日時, name: 付けた名前, why, title, info, thumb, hash, parts: [ハッシュ], refs: [素材の名前] }
   body   版の中身 { id, data: Blob（JSON を gzip で縮めたもの）, gz, parts: [[名前, ハッシュ]] }
   parts  版どうしで共有する大きなもの（atelia の画像など） { id: ハッシュ, data: Blob } */
let dbp = null;
const open = () => dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('apps-keep', 1);
  r.onupgradeneeded = () => {
    const d = r.result, v = d.createObjectStore('vers', { keyPath: 'id' });
    v.createIndex('key', 'key'); v.createIndex('app', 'app');
    d.createObjectStore('body', { keyPath: 'id' }); d.createObjectStore('parts', { keyPath: 'id' });
  };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); };
  r.onerror = () => rej(r.error);
}).catch(e => { dbp = null; throw e; });
const tx = async (stores, mode, fn) => {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(stores, mode), r = fn(...stores.map(s => t.objectStore(s)));
    t.oncomplete = () => res(r && r.result);
    t.onerror = t.onabort = () => rej(t.error || new Error('保存できませんでした'));
  });
};
const keyOf = doc => cfg.app + ':' + doc;
const listOf = async doc => (await tx(['vers'], 'readonly', s => s.index('key').getAll(keyOf(doc)))).sort((a, b) => b.at - a.at || b.put - a.put);
const mineAll = () => tx(['vers'], 'readonly', s => s.index('app').getAll(cfg.app));
const locks = navigator.locks && window.isSecureContext ? navigator.locks : null;
/* 書き込みと片付けは、ほかのタブとも重ならないように 1 つずつ行う */
let queue = Promise.resolve();
const alone = fn => {
  const run = () => (locks ? locks.request('apps-keep:write', fn).catch(e => { if (e.name === 'SecurityError') return fn(); throw e; }) : fn());
  const p = queue.then(run, run);
  queue = p.catch(() => { });
  return p;
};
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const through = (b, T) => new Response(b.stream().pipeThrough(T)).blob();
const zip = async s => (window.CompressionStream ? { gz: true, data: await through(new Blob([s]), new CompressionStream('gzip')) } : { gz: false, data: new Blob([s]) });

/* 版を消し、どの版からも使われなくなった共有のものも消す */
async function erase(ids) {
  if (!ids.length) return;
  await tx(['vers', 'body'], 'readwrite', (v, b) => { for (const id of ids) { v.delete(id); b.delete(id); } });
  const used = new Set((await tx(['vers'], 'readonly', s => s.getAll())).flatMap(v => v.parts || []));
  const left = (await tx(['parts'], 'readonly', s => s.getAllKeys())).filter(k => !used.has(k));
  if (left.length) await tx(['parts'], 'readwrite', s => { for (const k of left) s.delete(k); });
}
/* 名前のない版を間引く：1 時間以内はすべて、1 日以内は 1 時間に 1 つ、30 日以内は 1 日に 1 つ。新しいほうを残す */
function thin(list, now = Date.now()) {
  const seen = new Set(), out = [];
  for (const v of [...list].sort((a, b) => b.put - a.put)) {
    if (v.name) continue;
    const age = now - v.put;
    if (age < HOUR) continue;
    const k = age < DAY ? 'h' + Math.floor(v.put / HOUR) : 'd' + new Date(v.put).toDateString();
    if (age > LIFE || seen.has(k)) out.push(v.id); else seen.add(k);
  }
  return out;
}
/* 保存領域が足りないとき、名前のない版を古いほうから半分消す */
const shrink = () => alone(async () => {
  if (!cfg) return 0;
  const l = (await mineAll()).filter(v => !v.name).sort((a, b) => a.put - b.put), n = Math.ceil(l.length / 2);
  await erase(l.slice(0, n).map(v => v.id));
  return n;
});
/* 版を 1 つ残す。同じ内容の版があれば増やさず、その版を今の日時にする
   s = { at, title, info, thumb, data: 文字列, parts: { 名前: 文字列 }, refs } */
async function put(doc, s, { name = '', why = '', when } = {}) {
  if (!s) return null;
  const parts = [];
  for (const k in s.parts || {}) parts.push([k, await sha(s.parts[k]), s.parts[k]]);
  const hash = await sha(s.data + '\n' + parts.map(p => p[0] + p[1]).join()), z = await zip(s.data), now = when ?? Date.now();
  const write = () => alone(async () => {
    const list = await listOf(doc), same = list.find(v => v.hash === hash && (name ? v.name === name : true));
    if (same) {
      const v = { ...same, put: Math.max(now, same.put), at: same.name ? same.at : Math.max(s.at || now, same.at) };
      await tx(['vers'], 'readwrite', o => o.put(v));
      return v;
    }
    const v = { id: uid(), app: cfg.app, key: keyOf(doc), doc, at: s.at || now, put: now, name, why, title: s.title || '', info: s.info || '', thumb: s.thumb ?? null, hash, parts: [...new Set(parts.map(p => p[1]))], refs: s.refs || [] };
    const have = new Set(parts.length ? await tx(['parts'], 'readonly', o => o.getAllKeys()) : []);
    await tx(['vers', 'body', 'parts'], 'readwrite', (o, b, q) => {
      o.put(v); b.put({ id: v.id, ...z, parts: parts.map(p => p.slice(0, 2)) });
      for (const [, h, d] of parts) if (!have.has(h)) { have.add(h); q.put({ id: h, data: new Blob([d]) }); }
    });
    await erase(thin([v, ...list]));
    return v;
  });
  try { return await write(); } catch (e) {
    if (e?.name !== 'QuotaExceededError' || !await shrink()) throw e;
    return write();
  }
}
/* 版の中身を読む */
async function read(id) {
  const b = await tx(['body'], 'readonly', s => s.get(id));
  if (!b) throw new Error('版が見つかりません');
  const parts = {};
  for (const [k, h] of b.parts || []) { const p = await tx(['parts'], 'readonly', s => s.get(h)); if (p) parts[k] = await p.data.text(); }
  return { data: await (b.gz ? await through(b.data, new DecompressionStream('gzip')) : b.data).text(), parts };
}
/* 期限の過ぎた版を片付ける */
const sweep = () => alone(async () => { const m = new Map(); for (const v of await mineAll()) m.set(v.key, [...(m.get(v.key) || []), v]); await erase([...m.values()].flatMap(l => thin(l))); });
/* 版が使っている素材。アプリが使われていない素材を消す前に、ここにあるものを除く */
const refs = async () => new Set((cfg ? await mineAll() : []).flatMap(v => v.refs || []));
/* 作品を消したとき、その版も消す */
const drop = doc => alone(async () => { if (cfg) await erase((await listOf(doc)).map(v => v.id)); });

/* ---------- 編集するタブを 1 つにする ----------
   作品ごとの Web Locks を持っているタブだけが保存できる。タブを閉じれば自動で外れる */
const bc = locks && 'BroadcastChannel' in window ? new BroadcastChannel('apps-keep') : null, post = m => bc?.postMessage(m);
const lockOf = doc => 'apps-keep:doc:' + keyOf(doc);
let own = null; // { doc, free: ロックを外す関数, last: 前に版を残した日時 }
let taking = false, dlg = null;
const api = window.AppKeep = { ok, away: false };
/* ロックを取る。取れたら外す関数、取れなければ null */
const grab = (doc, opt) => new Promise(res => {
  if (!bc) return res(() => { });
  let got = false;
  locks.request(lockOf(doc), opt, lock => {
    if (!lock) return res(null);
    got = true;
    return new Promise(free => res(free));
  }).catch(e => {
    if (got) { if (own?.doc === doc && own.free) stolen(); } // ほかのタブに移された
    else res(e.name === 'SecurityError' ? () => { } : null);
  });
});
/* 作品を開いたとき。fresh は、まだ保存していない新しい作品 */
async function enter(doc, { fresh = false } = {}) {
  if (!cfg || own?.doc === doc) return;
  leave();
  const me = own = { doc, free: null, last: Date.now() };
  let free = await grab(doc, { ifAvailable: true });
  if (own !== me) return free?.();
  if (!free) {
    /* 読み込み直した直後は、前のページがまだ持っていることがあるので少し待つ */
    api.away = true;
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 700);
    free = await grab(doc, { signal: ac.signal });
    if (own !== me) return free?.();
    if (!free) return wall('open');
    api.away = false;
  }
  me.free = free;
  if (!fresh) setTimeout(() => first(me), 1200);
}
/* 開いたときの内容（前に編集した最後の状態）を残す */
const first = me => { if (own === me && !api.away) mark(me.doc).catch(e => console.warn(e)); };
function leave() {
  const o = own;
  own = null; api.away = false;
  unwall();
  o?.free?.();
}
/* ほかのタブで開いているか */
async function busy(doc) {
  if (!cfg || !bc || own?.doc === doc && own.free) return false;
  try { return (await locks.query()).held.some(l => l.name === lockOf(doc)); } catch { return false; }
}
bc?.addEventListener('message', async ({ data: m }) => {
  if (!cfg || m?.t !== 'give' || m.app !== cfg.app || own?.doc !== m.doc || !own.free || api.away) return;
  const me = own, tell = t => post({ t, to: m.tab, doc: m.doc });
  tell('ok');
  let done = false;
  try { cfg.stop?.(); done = await cfg.save() !== false; } catch (e) { console.error(e); }
  if (own !== me || api.away) return;
  if (!done) { tell('no'); return; }
  api.away = true;
  wall('moved');
  const f = me.free; me.free = null; f();
});
/* 返事がないまま移されたとき。ここにしかない変更を、版として残す */
async function stolen() {
  const me = own;
  me.free = null; api.away = true;
  try { cfg.stop?.(); } catch { }
  wall('moved');
  try { await put(me.doc, await cfg.snap(me.doc, true), { why: '別のタブに移る前の内容' }); } catch (e) { console.warn(e); }
}
/* このタブで編集する。もう一方のタブに保存してもらってから、読み込み直す */
async function take() {
  const me = own;
  if (!me || taking) return;
  taking = true;
  try {
    wall('wait');
    const ac = new AbortController();
    let no = false, t = setTimeout(() => ac.abort(), 3000);
    const on = ({ data: m }) => { if (m?.to !== TAB || m.doc !== me.doc) return; clearTimeout(t); if (m.t === 'ok') t = setTimeout(() => ac.abort(), 30000); else { no = true; ac.abort(); } };
    bc.addEventListener('message', on);
    post({ t: 'give', app: cfg.app, doc: me.doc, tab: TAB });
    let free = await grab(me.doc, { signal: ac.signal });
    clearTimeout(t); bc.removeEventListener('message', on);
    if (own !== me) return free?.();
    if (no && !free) return wall('fail');
    free ??= await grab(me.doc, { steal: true });
    if (own !== me) return free?.();
    me.free = free; me.last = Date.now();
    let done = false;
    try { done = await cfg.reload(me.doc) !== false; } catch (e) { console.error(e); }
    if (own?.doc !== me.doc) return;
    if (!done) { cfg.toast(L('作品を読み込めませんでした'), true); await cfg.home(); leave(); return; }
    api.away = false;
    unwall();
    setTimeout(() => first(me), 1200);
    cfg.taken?.();
  } finally { taking = false; }
}
/* close の知らせは、裏のタブでは届くのが遅れるので、その場で外す */
function unwall() { const d = dlg; dlg = null; if (d) { d.close(); d.remove(); } }
/* 編集できない間の画面 */
function wall(state) {
  const name = cfg.current()?.name || '';
  const T = {
    open: [L('「{}」は、別のタブで編集しています。', name), L('同じ作品を 2 つのタブで直すと、片方の変更が消えてしまうため、編集できるタブは 1 つだけにしています。このタブに移すと、別のタブの内容を保存してから開きます。')],
    moved: [L('「{}」の編集は、別のタブに移りました。', name), L('ここまでの内容は保存してあります。このタブに戻すと、別のタブの最新の内容を読み込みます。')],
    wait: [L('別のタブの内容を保存して、このタブに移しています…')],
    fail: [L('別のタブの内容を保存できなかったため、移せませんでした。'), L('保存領域が足りない可能性があります。編集していたタブに戻り、作品をファイルに保存してください。')],
  }[state];
  if (!dlg) {
    const d = dlg = sheet(L('別のタブで編集中'), 'akp-wall');
    d.addEventListener('cancel', e => e.preventDefault());
    d.addEventListener('close', () => { if (dlg === d) { dlg = null; if (own && api.away) wall('open'); } });
  }
  dlg.box.replaceChildren(...T.map((s, i) => el('p', i ? { class: 'hint' } : {}, s)), ...(state === 'wait' ? [] : [
    el('div', { class: 'akp-act' }, btn(cfg.homeName || L('起動画面へ戻る'), async () => { await cfg.home(); leave(); }), btn(state === 'fail' ? L('やり直す') : L('このタブで編集する'), take, true))]));
  dlg.querySelector('.btn.pri')?.focus();
}

/* ---------- 版を残す ---------- */
/* アプリに保存してある内容から版を作る */
async function mark(doc, opt) {
  const v = await put(doc, await cfg.snap(doc, false), opt);
  if (own?.doc === doc) own.last = Date.now();
  return v;
}
/* 自動保存ができたあとに呼ぶ。前の版から 5 分たっていれば残す */
let marking = false;
async function saved() {
  const me = own;
  if (!me || api.away || marking || Date.now() - me.last < GAP) return;
  marking = true;
  try { await mark(me.doc); } catch (e) { console.warn(e); me.last = Date.now(); } finally { marking = false; }
}

/* ---------- 部品 ---------- */
/* words は、アプリでの呼び名に置き換えるための [[元の言葉, 呼び名]]（作品 → プロジェクト など） */
const L = (s, ...a) => {
  let i = 0, t = cfg.tr ? cfg.tr(s) : s;
  for (const [x, y] of cfg.words || []) t = t.replaceAll(x, y);
  return t.replace(/\{\}/g, () => a[i++]);
};
const el = (tag, at = {}, ...c) => {
  const e = document.createElement(tag);
  for (const k in at) if (k === 'on') e.addEventListener('click', at.on); else if (at[k] != null) e.setAttribute(k, at[k]);
  e.append(...c.filter(x => x != null));
  return e;
};
const btn = (label, on, pri) => el('button', { type: 'button', class: 'btn' + (pri ? ' pri' : ''), on }, label);
const link = (label, on, del) => el('button', { type: 'button', class: 'link' + (del ? ' del' : ''), on }, label);
const css = `dialog.akp{width:min(600px,calc(100vw - 32px))}dialog.akp.akp-wall{width:min(480px,calc(100vw - 32px))}
dialog.akp h2{font-size:15px;font-weight:500;letter-spacing:.12em;line-height:1.9;margin:0 0 20px}dialog.akp p{font-size:14px;line-height:1.9;margin:0 0 10px}dialog.akp p.hint{font-size:12px;color:var(--mute)}
dialog.akp .akp-act{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:12px;margin-top:28px}
dialog.akp .akp-new{display:flex;gap:16px;align-items:flex-end;margin:18px 0 6px}dialog.akp .akp-new input{flex:1;min-width:0}dialog.akp .akp-new .btn{flex:none;white-space:nowrap}
dialog.akp ul{list-style:none;margin:18px 0 0;padding:0;border-top:1px solid var(--line);max-height:46vh;overflow:auto}
dialog.akp li{display:grid;grid-template-columns:72px 1fr auto;gap:4px 16px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line);font-size:14px;line-height:1.6}
dialog.akp li .akp-th{width:72px;height:48px;background:var(--ph);display:grid;place-items:center;overflow:hidden}dialog.akp li .akp-th>*{width:100%;height:100%;object-fit:contain;display:block}
dialog.akp li b{font-weight:500}dialog.akp li small{display:block;font-size:12px;color:var(--mute);overflow-wrap:anywhere}
dialog.akp li .akp-do{display:flex;flex-wrap:wrap;gap:4px 16px;justify-content:flex-end}dialog.akp li .link{font-size:13px;min-height:28px}
@media(max-width:560px){dialog.akp li{grid-template-columns:72px 1fr}dialog.akp li .akp-do{grid-column:1/-1;justify-content:flex-start}}`;
function sheet(title, cls = '') {
  const d = el('dialog', { class: 'akp ' + cls, 'aria-label': title });
  d.box = el('div');
  d.append(el('h2', {}, title), d.box);
  d.addEventListener('keydown', e => e.stopPropagation());
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
const when = t => { const d = new Date(t), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}.${z(d.getMonth() + 1)}.${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };

/* ---------- 版の履歴の画面 ---------- */
async function show(doc = own?.doc) {
  if (!cfg || !doc || document.querySelector('dialog.akp')) return;
  const here = own?.doc === doc;
  if (here) { try { cfg.stop?.(); await cfg.save(); } catch (e) { console.error(e); } }
  else if (await busy(doc)) { cfg.toast(L('別のタブで編集しています。そのタブで開いてください'), true); return; }
  const d = sheet(L('版の履歴')), urls = [];
  d.addEventListener('close', () => urls.forEach(u => URL.revokeObjectURL(u)));
  const say = (t, err) => { msg.textContent = t; msg.style.color = err ? 'var(--warn)' : ''; }, msg = el('p', { class: 'hint', role: 'status', style: 'margin:10px 0 0' });
  const ul = el('ul'), none = el('p', { class: 'hint' }), nm = el('input', { class: 'in', type: 'text', maxlength: 60, spellcheck: 'false', autocomplete: 'off', placeholder: L('名前（例: 提出前）'), 'aria-label': L('版の名前') });
  const keep = async () => {
    add.disabled = true; say('');
    try { await cfg.save(); if (!await mark(doc, { name: nm.value.trim() || L('名前なし') })) throw new Error('まだ保存されていません'); nm.value = ''; await draw(); say(L('今の内容を版として残しました')); } catch (e) { console.error(e); say(L('版を残せませんでした（ブラウザの保存領域が足りない可能性があります）'), true); }
    add.disabled = false;
  };
  const add = btn(L('今の内容を残す'), keep);
  nm.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); keep(); } });
  const pic = t => {
    const box = el('span', { class: 'akp-th', 'aria-hidden': 'true' });
    const x = t && (cfg.pic ? cfg.pic(t) : t);
    if (x instanceof Element) box.append(x);
    else if (x) { const u = x instanceof Blob ? URL.createObjectURL(x) : x; if (x instanceof Blob) urls.push(u); box.append(el('img', { src: u, alt: '' })); }
    return box;
  };
  const go = async (v, copy) => {
    if (d.busy) return;
    d.busy = true;
    try {
      const b = await read(v.id);
      if (!copy) {
        if (await busy(doc)) { say(L('別のタブで編集しています。そのタブで開いてください'), true); return; }
        try { await mark(doc, { why: '戻す前の内容' }); } catch (e) { console.error(e); say(L('今の内容を版として残せなかったため、戻しませんでした（ブラウザの保存領域が足りない可能性があります）'), true); return; }
      }
      if (await cfg.restore({ doc, title: v.title, ...b }, copy) === false) throw new Error('restore');
      d.close();
      cfg.toast(copy ? L('{} の版を、別の作品として開きました', when(v.at)) : L('{} の版に戻しました', when(v.at)));
    } catch (e) { console.error(e); say(L('この版を開けませんでした'), true); } finally { d.busy = false; }
  };
  const draw = async () => {
    const list = await listOf(doc);
    none.textContent = list.length ? '' : L('まだ版はありません。編集すると、5 分ごとに自動で残ります。');
    none.style.display = list.length ? 'none' : '';
    ul.style.display = list.length ? '' : 'none';
    ul.replaceChildren(...list.map(v => el('li', {}, pic(v.thumb),
      el('div', {}, v.name ? el('b', {}, v.name) : when(v.at), el('small', {}, [v.name ? when(v.at) : v.why ? L(v.why) : '', v.info].filter(Boolean).join(' · '))),
      el('div', { class: 'akp-do' }, link(L('戻す'), () => go(v, false)), link(L('別の作品にする'), () => go(v, true)),
        link(L('消す'), async e => { const li = e.target.closest('li'); if (li.dataset.sure) { await alone(() => erase([v.id])); await draw(); cfg.swept?.(); } else { li.dataset.sure = 1; e.target.textContent = L('本当に消す'); } }, true)))));
  };
  d.box.append(el('p', {}, L('編集している間の内容を、5 分ごとに自動で残しています。版に戻しても、今の内容は版として残ります。')),
    ...(here ? [el('div', { class: 'akp-new' }, nm, add)] : []), none, ul, msg,
    el('p', { class: 'hint', style: 'margin:14px 0 0' }, L('1 時間より前の版は 1 時間ごと、1 日より前の版は 1 日ごとに間引き、30 日で消えます。名前を付けた版は、消すまで残ります。')),
    el('div', { class: 'akp-act' }, btn(L('閉じる'), () => d.close(), true)));
  d.querySelector('.akp-act .btn').focus();
  try { await draw(); } catch (e) { console.error(e); none.textContent = L('版の履歴を読めませんでした'); }
}

/* ---------- 使い始める ----------
   app      アプリの名前
   toast(文, 失敗か), tr(文) → 訳, words: [[元の言葉, アプリでの呼び名]]
   current() → { doc, name } か null
   save()   今の作品を保存しきる。保存できなければ false を返す
   snap(doc, live) → 版にする内容 { at, title, info, thumb, data, parts?, refs? } か null。live が真なら画面にある内容、偽ならアプリに保存してある内容から作る
   reload(doc)  保存してある作品を読み込み直して画面に出す
   restore({ doc, title, data, parts }, copy)  版の内容を開いて保存する。copy が真なら新しい作品にする
   home()   起動画面に戻る（AppKeep.away の間は保存しない）。homeName はそのボタンの名前
   stop()   再生や録音を止める    pic(thumb) → 見本の絵にする要素か URL    swept() 版を消したあと    taken() このタブに移したあと
   アプリの側では、AppKeep.away の間は自動保存をしない */
function init(c) {
  cfg = c;
  document.head.append(el('style', {}, css));
  setTimeout(() => sweep().catch(e => console.warn(e)), 4000);
}
Object.assign(api, { init, enter, leave, saved, busy, show, drop, refs, shrink, put, thin });
})();
