/* =========================================================
   applink：アプリどうしの受け渡し
   どのアプリも同じドメインにあるので、ブラウザの中だけで渡す。端末の外へは送らない。
   ・渡すもの（書き出した素材・編集の依頼）は IndexedDB「apps-link」に置く
   ・開いているタブへの知らせは BroadcastChannel「apps-link」で送る
   決まりは、リポジトリ直下の CLAUDE.md の「アプリどうしの受け渡し」にある
   ========================================================= */
(() => {
'use strict';
const ok = /^https?:$/.test(location.protocol) && 'indexedDB' in window && 'BroadcastChannel' in window && !!navigator.locks;
/* ScanScore と Glyphia は、CSP をゆるめないために、このファイルを index.html に組み込んで使う（src がない） */
const SRC = document.currentScript.src, ROOT = new URL(SRC ? './' : '../', SRC || location.href).href;
const NAMES = { moviedit: 'moviedit', moxion: 'Moxion', melodix: 'Melodix', atelia: 'atelia', imagedit: 'Imagedit', scorenoter: 'ScoreNoter', scanscore: 'ScanScore', palettia: 'Palettia', folia: 'Folia', printfitpdf: 'PrintFit PDF', easyeditpdf: 'EasyEdit PDF', audios: 'Audios', wavision: 'Wavision', glyphia: 'Glyphia' };
const KEEP = 30 * 864e5; // 受け取られなかったものは 30 日で消す
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const TAB = uid();
const isApp = a => Object.hasOwn(NAMES, a);
const urlOf = (app, q) => ROOT + app + '/' + (q ? '?' + new URLSearchParams(q) : '');
if (!ok) { window.AppLink = { ok: false, NAMES }; return; }

/* ---------- 置き場 ---------- */
let dbp = null;
const open = () => dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('apps-link', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); };
  r.onerror = () => rej(r.error);
}).catch(e => { dbp = null; throw e; });
const tx = async (mode, fn) => {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction('items', mode), r = fn(t.objectStore('items'));
    t.oncomplete = () => res(r && r.result);
    t.onerror = t.onabort = () => rej(t.error || new Error('保存できませんでした'));
  });
};
const put = v => tx('readwrite', s => s.put(v));
const get = id => tx('readonly', s => s.get(id));
const del = id => tx('readwrite', s => s.delete(id));
const all = () => tx('readonly', s => s.getAll());
async function sweep() { for (const x of await all()) if (Date.now() - x.at > KEEP) await del(x.id); }

/* ---------- 開いているタブとのやりとり ---------- */
let cfg = null, seen = Date.now();
const bc = new BroadcastChannel('apps-link'), post = m => bc.postMessage(m);
for (const t of ['focus', 'pointerdown', 'keydown']) addEventListener(t, () => { seen = Date.now(); }, true);
bc.addEventListener('message', ({ data: m }) => {
  if (!cfg || !m) return;
  /* 編集を別のタブに移したタブ（keep.js）は、作品を開いていないものとして返す */
  if (m.t === 'who' && m.app === cfg.app) post({ t: 'me', q: m.q, tab: TAB, app: cfg.app, seen, ...(!window.AppKeep?.away && cfg.current() || { doc: null }), free: window.AppKeep?.away ? [] : cfg.free || [] });
  else if (m.t === 'edit' && m.tab === TAB) begin(m.id);
  else if (m.t === 'mail' && m.to === cfg.app) { if (m.tab === TAB) drain(); cfg.changed?.(); }
});
/* 開いているタブは、閉じるまで自分の名前のロックを持つ。返事を待たなくても数が分かり、閉じれば自動で消える */
const tabLock = app => 'apps-link:tab:' + app + ':';
const stay = app => navigator.locks.request(tabLock(app) + TAB, () => new Promise(() => { })).catch(() => { });
/* そのアプリを開いているタブを集める。裏のタブは返事が遅いので、全部がそろうまで待つ（止まっているタブもあるので 3 秒まで） */
const who = async app => {
  const { held = [] } = await navigator.locks.query();
  const left = new Set(held.filter(l => l.name.startsWith(tabLock(app))).map(l => l.name.slice(tabLock(app).length)));
  left.delete(TAB);
  if (!left.size) return [];
  return new Promise(res => {
    const q = uid(), list = [], end = () => { clearTimeout(t); bc.removeEventListener('message', on); res(list); }, t = setTimeout(end, 3000);
    const on = ({ data: m }) => { if (m && m.t === 'me' && m.q === q) { list.push(m); left.delete(m.tab); if (!left.size) end(); } };
    bc.addEventListener('message', on);
    post({ t: 'who', q, app });
  });
};
/* 切り替えられるタブ（このタブが開いたか、このタブを開いたもの） */
const wins = new Set();
function winOf(tab) {
  for (const w of [window.opener, ...wins]) { try { if (w && !w.closed && w.AppLink?.tab === tab) return w; } catch { } }
  return null;
}
function openApp(app, q) { const w = window.open(urlOf(app, q), '_blank'); if (w) wins.add(w); return w; }

/* ---------- 受け取る側 ---------- */
let queue = Promise.resolve();
const inbox = async () => (await all()).filter(x => x.to === cfg.app).sort((a, b) => a.at - b.at);
const takeOne = id => navigator.locks.request('apps-link:' + id, { ifAvailable: true }, async lock => {
  const it = lock && await get(id);
  if (!it || it.to !== cfg.app) return;
  post({ t: 'took', id: it.id, name: cfg.current()?.name || '' });
  if (await cfg.receive(it) !== false) await del(it.id);
});
/* 届いたものを 1 つずつ受け取る。receive が false を返したら残しておく */
function drain() {
  return queue = queue.then(async () => {
    if (window.AppKeep?.away) return;
    for (const x of await inbox()) if (cfg.canTake(x)) await takeOne(x.id);
    cfg.changed?.();
  }).catch(e => console.error(e));
}
/* 選んだ 1 つを受け取る（起動画面から。作品を開いていなくても受け取れるアプリだけが使う） */
function take(id) { return queue = queue.then(async () => { await takeOne(id); cfg.changed?.(); }).catch(e => console.error(e)); }
/* 元のアプリで開く。戻り値：'open' 新しいタブ / 'tab' 開いているタブ / 'focus' 切り替えた / 'blocked'
   まだ作品がないときは doc を '' にして key（合言葉）を渡す。extra は依頼に付けて渡すもの（映像など） */
async function edit({ app, doc, sub, opts, back, key, extra }) {
  if (!isApp(app) || typeof doc !== 'string' || !doc && !key) return 'bad';
  const id = uid();
  await put({ ...extra, id, kind: 'edit', app, doc, sub, opts, back, key, at: Date.now() });
  const hit = (await who(app)).find(t => doc && t.doc === doc || key && t.key === key);
  if (hit) {
    post({ t: 'edit', tab: hit.tab, id });
    const w = winOf(hit.tab);
    if (w) { w.focus(); return 'focus'; }
    return 'tab';
  }
  return openApp(app, { link: id }) ? 'open' : 'blocked';
}

/* ---------- 送る側 ---------- */
let ses = null, timer = 0, busy = false;
let dest = 'moviedit'; // 送り先のアプリ。文は moviedit 向けに書き、ほかのアプリでは用語を置き換える
const WORDS = {
  moxion: [['moviedit', 'Moxion'], ['素材ビン', '素材'], ['プロジェクト', '作品'], ['the media bin', 'the assets']],
  melodix: [['moviedit', 'Melodix'], ['素材', '楽譜'], ['プロジェクト', '作品']],
  scorenoter: [['moviedit', 'ScoreNoter'], ['素材', '曲'], ['プロジェクト', '楽譜']],
  atelia: [['moviedit', 'atelia'], ['の素材ビンに入りました', 'に入りました'], ['素材ビン', 'アートボード'], ['に曲を入れました', 'の写真を差し替えました'], ['曲が入ります', '差し替わります'], ['素材', '写真'], ['プロジェクト', '作品']],
  folia: [['moviedit', 'Folia'], ['の素材ビンに入りました', 'に入りました'], ['素材ビン', 'ページ'], ['に曲を入れました', 'の写真を差し替えました'], ['曲が入ります', '差し替わります'], ['素材', '写真'], ['プロジェクト', '本']],
  printfitpdf: [['moviedit', 'PrintFit PDF'], ['の素材', 'の PDF'], ['に渡す素材を', 'に渡す PDF を'], ['に置いた素材を', 'に置いた PDF を'], ['素材', 'PDF']],
  easyeditpdf: [['moviedit', 'EasyEdit PDF'], ['に渡す素材を', 'に渡す PDF を'], ['素材', 'PDF'], ['プロジェクト', '作品']],
  /* Wavision には、作品の音源として渡す。作品を開いていれば、新しい作品にするか差し替えるかを、届いた側で選ぶ */
  wavision: [['素材ビンに入ります', '作品の音源になります'], ['の素材ビンに入りました', 'を開いているタブに届きました'], ['でプロジェクトを開くか作ると、作品の音源になります', 'を開くと、新しい作品になります'], ['素材', '音源'],
    ['It goes to the media bin', 'It becomes the audio of a work'], ['Added to the media bin of “{}” in moviedit', 'Delivered to the tab where “{}” is open in Wavision'], ['Open or create a project in moviedit to add it to the media bin', 'Open Wavision to turn it into a new work'], ['moviedit', 'Wavision'], ['プロジェクト', '作品']],
};
/* 渡し方：file 書き出した 1 つのファイル / pdf 印刷用の PDF / work 仕上がった PDF を新しい作品として渡す（戻ってこない） / scene レイヤーに分ける / score パートごとの音符 / lut 写真の色 / palette 配色 / font フォント */
const wayOf = (to, opts = {}) => (cfg.font?.(to) ? 'font' : to === 'printfitpdf' ? 'pdf' : to === 'easyeditpdf' ? 'work' : cfg.palette?.(to) ? 'palette' : cfg.scene?.(to) ? 'scene' : cfg.score?.(to) ? 'score' : cfg.lut?.(to, opts) ? 'lut' : 'file');
const TEXT = {
  file: {
    note: '素材ビンに入ります。あとから moviedit で「{} で直す」を選ぶと、ここに戻って直せます。',
    took: 'moviedit の「{}」の素材ビンに入りました。',
    wait: '送りました。moviedit でプロジェクトを開くか作ると、素材ビンに入ります。',
  },
  pdf: {
    note: '印刷用の PDF を作って渡します。冊子の面付け・用紙に合わせた拡大縮小・ページの選び出しができます。',
    took: '開いている moviedit のタブに、PDF が届きました。',
    wait: '送りました。moviedit を開くと、この PDF が出ます。',
    back: ['moviedit で開いている「{}」を、直した PDF に差し替えました。', 'できました。moviedit を開くと、直した PDF「{}」が出ます。'],
  },
  work: {
    note: '今の設定で仕上げた PDF を、新しい作品として渡します。書き込み・ページ番号・署名・圧縮・パスワードなどができます。',
    took: '開いている moviedit のタブに、PDF が届きました。',
    wait: '送りました。moviedit を開くと、PDF が新しい作品になります。',
  },
  scene: {
    note: '文字や図形をレイヤーに分けたコンポジションにして渡します。あとから Moxion で「{} で直す」を選ぶと、ここに戻って直せます。',
    took: 'Moxion の「{}」に、コンポジションとして入りました。',
    wait: '送りました。Moxion で作品を開くか作ると、コンポジションとして入ります。',
    back: ['Moxion の「{}」に、変更を反映しました。', 'できました。Moxion で「{}」を開くと、変更が反映されます。'],
  },
  score: {
    note: 'パートごとに分けて渡します。あとから moviedit で「{} で直す」を選ぶと、ここに戻って直せます。',
    took: 'moviedit の「{}」を開いているタブに届きました。',
    wait: '送りました。moviedit を開くと、新しいプロジェクトになります。',
    back: ['moviedit の「{}」に、変更を反映しました。', 'できました。moviedit で「{}」を開くと、変更が反映されます。'],
  },
  lut: {
    note: 'この写真の色だけを、動画にかけられる「写真の色」にして渡します。あとから moviedit で「{} で直す」を選ぶと、ここに戻って直せます。',
    took: 'moviedit の「{}」に、「写真の色」として入りました。',
    wait: '送りました。moviedit でプロジェクトを開くか作ると、「写真の色」として入ります。',
    back: ['moviedit の「{}」の色を差し替えました。', 'できました。moviedit で「{}」を開くと、色が差し替わります。'],
  },
  /* 配色は作品に入れるものではないので、作品を開いていない画面でも受け取れる */
  palette: {
    note: 'ブランドカラーに、配色の名前の組として入ります。どの作品でも、色を選ぶ画面から使えます。同じ配色をもう一度送ると、その組を入れ替えます。',
    making: 'moviedit に配色を渡しています',
    took: 'moviedit のブランドカラーに、配色が入りました。',
    wait: '送りました。moviedit を開くと、ブランドカラーに配色が入ります。',
  },
  font: {
    note: 'moviedit で使えるフォントになります。ここからもう一度送ると、前に送ったフォントと入れ替わります。',
    making: 'moviedit に渡すフォントを作っています',
    took: 'moviedit に、フォントが入りました。',
    wait: '送りました。moviedit を開くと、フォントが届いています。',
  },
};
const L = (s, ...a) => {
  let i = 0, t = cfg.tr ? cfg.tr(s) : s;
  for (const [x, y] of WORDS[dest] || []) t = t.replaceAll(x, y);
  return t.replace(/\{\}/g, () => a[i++]);
};
const el = (tag, at = {}, ...c) => {
  const e = document.createElement(tag);
  for (const k in at) k === 'on' ? e.addEventListener('click', at.on) : e.setAttribute(k, at[k]);
  e.append(...c.filter(x => x != null));
  return e;
};
const btn = (label, on, pri) => el('button', { type: 'button', class: 'btn' + (pri ? ' pri' : ''), on }, label);
const css = `dialog.alk{width:min(480px,calc(100vw - 32px))}dialog.alk .field>div{padding-top:6px}dialog.alk:has(.alk-2){width:min(720px,calc(100vw - 32px))}dialog.alk .alk-2{display:grid;grid-template-columns:1fr 1fr;gap:0 32px;align-items:start}dialog.alk .alk-act{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:12px;margin-top:28px}
dialog.alk .alk-p{height:2px;margin:14px 0 8px;background:var(--line);overflow:hidden}dialog.alk .alk-p i{display:block;height:100%;width:0;background:var(--acc)}
.alk-bar{display:inline-flex;align-items:center;gap:10px;min-width:0;margin:0 10px}.alk-bar span{max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:var(--mute)}.alk-bar .btn{flex:none;height:28px;min-height:0;padding:0 14px;font-size:12px;line-height:26px;white-space:nowrap}
@media(max-width:1599px){.alk-bar span{display:none}}@media(max-width:640px){dialog.alk .alk-2{display:block}}@media(max-width:480px){.alk-bar{margin:0 4px}}`;
const names = (o = {}) => { try { return JSON.parse(localStorage.getItem(cfg.app + '.link')) || o; } catch { return o; } };

function sheet(title) {
  const d = el('dialog', { class: 'alk', 'aria-label': title }), box = el('div');
  d.append(el('h2', {}, title), box);
  d.lock = false;
  d.addEventListener('cancel', e => { if (d.lock) e.preventDefault(); });
  d.addEventListener('close', () => { d.job?.abort(); d.remove(); });
  d.addEventListener('keydown', e => e.stopPropagation());
  document.body.append(d);
  d.showModal();
  d.show_ = (body, ...acts) => {
    box.replaceChildren(...[].concat(body), el('div', { class: 'alk-act' }, ...acts));
    (box.querySelector('.alk-act .pri') || box.querySelector('.alk-act .btn'))?.focus();
  };
  return d;
}
const para = (s, hint) => el('p', hint ? { class: 'hint' } : {}, s);

/* 素材を書き出して送り先へ渡す。item は渡す相手の情報 */
async function make(d, req, item) {
  const job = new AbortController(), bar = el('i'), note = para('', true);
  const stop = btn(L('止める'), () => { job.abort(); stop.disabled = true; });
  d.lock = true; d.job = job; busy = true;
  d.show_([para(L(TEXT[wayOf(dest, req.opts)].making || 'moviedit に渡す素材を作っています')), el('div', { class: 'alk-p' }, bar), note], stop);
  try {
    const r = await cfg.render({ ...req, to: dest }, { signal: job.signal, tick: p => { bar.style.width = p * 100 + '%'; note.textContent = Math.floor(p * 100) + '%'; } });
    if (job.signal.aborted) throw new Error('stop');
    await cfg.save?.();
    const cur = cfg.current(), it = {
      id: uid(), at: Date.now(), to: dest, ...item,
      from: { app: cfg.app, doc: cur.doc, docName: cur.name, sub: r.sub ?? null, opts: req.opts },
      ...(r.palette ? { palette: r.palette } : r.font ? { font: r.font } : r.score ? { score: r.score } : r.lut ? { lut: r.lut } : r.scene ? { scene: r.scene, files: r.files } : { file: new File([r.blob], r.name, { type: r.blob.type }) }),
      ...(r.music ? { music: r.music } : {}), ...(r.xml ? { xml: r.xml } : {}),
    };
    await put(it);
    return { ...await deliver(it), id: it.id };
  } catch (e) {
    if (job.signal.aborted) return { state: 'stop' };
    console.error(e);
    return { state: 'error', msg: e.userMsg || (e.name === 'QuotaExceededError' ? L('ブラウザの保存領域が足りません') : L('大きさか設定を変えてお試しください')) };
  } finally { d.lock = false; d.job = null; busy = false; }
}
/* 受け取れるタブがあれば知らせて、受け取ったという返事を待つ */
async function deliver(it) {
  const tabs = (await who(it.to)).filter(t => it.kind === 'palette' || t.free?.includes(it.kind) || t.doc && (it.kind === 'update' ? t.doc === it.project : !t.home && !t.solo)).sort((a, b) => b.seen - a.seen);
  if (!tabs.length) { post({ t: 'mail', to: it.to }); return { state: 'wait' }; }
  const tab = tabs[0].tab;
  const name = await new Promise(res => {
    const on = ({ data: m }) => { if (m && m.t === 'took' && m.id === it.id) end(m.name); };
    const t = setTimeout(() => end(null), 5000), end = v => { clearTimeout(t); bc.removeEventListener('message', on); res(v); };
    bc.addEventListener('message', on);
    post({ t: 'mail', to: it.to, tab });
  });
  return name === null ? { state: 'wait' } : { state: 'took', name, tab };
}
/* 結果を出す。again はやり直すときの動き */
function result(d, r, q, text, again) {
  const close = () => d.close();
  if (r.state === 'stop') { d.close(); return; }
  if (r.state === 'error') { const p = para(L('moviedit に渡せませんでした（{}）', r.msg)); p.style.color = 'var(--warn)'; d.show_(p, btn(L('閉じる'), close), btn(L('やり直す'), again, true)); return; }
  if (r.state === 'took') {
    const w = winOf(r.tab);
    if (w) d.show_(para(text.took(r.name)), btn(L('編集を続ける'), close), btn(L('moviedit に移る'), () => { d.close(); w.focus(); }, true));
    else d.show_([para(text.took(r.name)), para(L('開いている moviedit のタブに切り替えてください。'), true)], btn(L('閉じる'), close, true));
    return;
  }
  d.show_(para(text.wait()), btn(L('閉じる'), close), btn(L('moviedit を開く'), () => { openApp(dest, q); d.close(); }, true));
}

/* 「moviedit に送る」「Moxion に送る」など */
async function send(to = 'moviedit') {
  if (busy || document.querySelector('dialog.alk')) return;
  dest = to;
  const why = cfg.check?.(dest);
  if (why) { cfg.toast(why); return; }
  const d = sheet(L('moviedit に送る')), last = names(), way = () => wayOf(to, opts);
  d.show_(para(L('準備中…'), true));
  let F;
  const opts = {};
  try { F = await cfg.options(last, to); } catch (e) { console.error(e); F = []; }
  if (!d.open) return;
  const form = () => {
    const rows = F.map(f => {
      const okay = f.list.filter(x => !x[2]);
      if (!(f.k in opts)) opts[f.k] = (okay.find(x => x[0] === f.v) || okay[0] || f.list[0])[0];
      let c;
      if (f.list.length > 5) {
        c = el('select', { class: 'in', 'aria-label': f.label });
        f.list.forEach(([v, l], i) => { const o = el('option', { value: i }, l); o.selected = v === opts[f.k]; c.append(o); });
        c.addEventListener('change', () => { opts[f.k] = f.list[+c.value][0]; match(); });
      } else {
        c = el('div', { class: 'chips' });
        for (const [v, l, no] of f.list) {
          const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(v === opts[f.k]) }, l);
          if (no) { b.disabled = true; b.title = no; }
          b.addEventListener('click', () => { opts[f.k] = v; for (const x of c.children) x.setAttribute('aria-pressed', String(x === b)); match(); });
          c.append(b);
        }
      }
      return f.row = el('div', { class: 'field' }, el('span', {}, f.label), el('div', {}, c));
    });
    d.show_([...(rows.length > 4 ? [el('div', { class: 'alk-2' }, ...rows)] : rows), notes], btn(L('キャンセル'), () => d.close()), btn(L('送る'), go, true));
    match();
  };
  /* ほかの項目の選び方しだいで、使わない項目を隠し、注意書きを替える */
  const notes = el('div'), used = f => !f.when || f.when(opts);
  const match = () => {
    for (const f of F) f.row.style.display = used(f) ? '' : 'none';
    notes.replaceChildren(...[L(TEXT[way()].note, NAMES[cfg.app]), ...[].concat(cfg.note?.(to, opts) || [])].map(s => para(s, true)));
  };
  const go = async () => {
    try { localStorage.setItem(cfg.app + '.link', JSON.stringify({ ...last, ...opts })); } catch { }
    const r = await make(d, { sub: null, opts: Object.fromEntries(F.filter(used).map(f => [f.k, opts[f.k]])) }, { kind: ['palette', 'font'].includes(way()) ? way() : 'media' });
    const T = TEXT[way()];
    result(d, r, ['score', 'pdf', 'work'].includes(way()) || to === 'wavision' ? { take: r.id } : null, { took: n => L(T.took, n), wait: () => L(T.wait) }, form);
  };
  form();
}

const backTo = it => (isApp(it.back?.app) ? it.back.app : 'moviedit');
/* 編集の依頼を受けて、作品を開く */
function stripURL() { const u = new URL(location.href); if (u.searchParams.has('link')) { u.searchParams.delete('link'); history.replaceState(history.state, '', u); } }
async function begin(id) {
  const it = await get(id).catch(() => null);
  if (!it || it.kind !== 'edit' || it.app !== cfg.app) { stripURL(); cfg.toast(L('編集の依頼が見つかりませんでした。moviedit からもう一度開いてください'), true); return; }
  let r = false;
  try { r = await cfg.open(it); } catch (e) { console.error(e); }
  if (r === false) { stripURL(); cfg.toast(L('元の作品がこの端末に見つかりませんでした'), true); return; }
  /* 開いた作品を覚え、付いてきたものは捨てる（読み込み直したときは、その作品を開くだけにする） */
  if (r && r.doc) { it.doc = r.doc; delete it.file; await put(it).catch(() => { }); }
  const u = new URL(location.href);
  u.searchParams.set('link', id);
  history.replaceState(history.state, '', u);
  ses = { it, wait: r === 'wait' };
  clearInterval(timer);
  timer = setInterval(sync, 500);
  sync();
}
/* 別の作品に移ったら、戻すボタンを片付ける */
function sync() {
  if (!ses) return;
  const doc = cfg.current()?.doc, same = doc === ses.it.doc;
  if (same) ses.wait = false;
  if (!same && !ses.wait) { ses = null; clearInterval(timer); stripURL(); }
  let b = document.querySelector('.alk-bar');
  if (!ses || !same) { b?.remove(); return; }
  if (b && b.dataset.id === ses.it.id) return;
  b?.remove();
  dest = backTo(ses.it);
  const n = ses.it.back.name;
  b = el('div', { class: 'alk-bar', 'data-id': ses.it.id }, el('span', { title: n }, L('moviedit「{}」の素材', n)), btn(L('moviedit に戻す'), back));
  b.lastChild.title = L('moviedit「{}」の素材', n) + '\n' + L(wayOf(dest, ses.it.opts || {}) === 'score' ? 'moviedit で変えたところは残し、ここで変えたところだけを反映します' : 'moviedit に置いた素材を、今の内容に差し替えます');
  document.querySelector(cfg.slot).before(b);
}
/* 「moviedit に戻す」 */
async function back() {
  if (busy || !ses || document.querySelector('dialog.alk')) return;
  const { it } = ses;
  dest = backTo(it);
  const why = cfg.check?.(dest);
  if (why) { cfg.toast(why); return; }
  const d = sheet(L('moviedit に戻す')), B = TEXT[wayOf(dest, it.opts || {})].back;
  const go = async () => {
    const r = await make(d, { sub: it.sub, opts: it.opts || {} }, { kind: 'update', project: it.back.project, media: it.back.media });
    result(d, r, { project: it.back.project }, {
      took: n => (B ? L(B[0], n) : it.key ? L('moviedit の「{}」に曲を入れました。', n) : L('moviedit の「{}」の素材を差し替えました。', n)),
      wait: () => (B ? L(B[1], it.back.name) : it.key ? L('できました。moviedit で「{}」を開くと、曲が入ります。', it.back.name) : L('できました。moviedit で「{}」を開くと差し替わります。', it.back.name)),
    }, go);
    if (r.state === 'took' && navigator.userActivation?.isActive) winOf(r.tab)?.focus();
  };
  go();
}

/* 曲に付いてくる拍と音の時刻。プロジェクトファイルから来ることもあるので、形を確かめてから使う
   { bpm, sig, dur, lines: [{ id, name, t: [ミリ秒…], v: [強さ 1〜100…] }] } */
function music(m) {
  if (!m || !Array.isArray(m.lines)) return null;
  const lines = m.lines.filter(l => l && typeof l.id === 'string' && Array.isArray(l.t) && Array.isArray(l.v) && l.t.length && l.t.length === l.v.length && l.t.every(Number.isFinite) && l.v.every(Number.isFinite))
    .map(l => ({ id: l.id, name: String(l.name).slice(0, 80), t: l.t, v: l.v }));
  return lines.length ? { bpm: +m.bpm || 120, sig: Array.isArray(m.sig) ? m.sig : [4, 4], dur: +m.dur || 0, lines } : null;
}

/* パートごとの音符（ScoreNoter ⇄ Melodix）。使う前に形を確かめる。位置と長さは 4 分音符 = 480
   { name, bpm, sig, tempos?: [{ t, bpm, ramp? }], sigs?: [{ bar, sig }]（途中の変わり目。bar は 0 から）, key: ♯の数か null, len, parts: [{ id, name, prog, vol: 0〜1, drum: 打楽器か（高さは GM の番号）, notes: [[元の印, 位置, 長さ, 高さ, 強さ]…] }], info } */
function score(m) {
  if (!m || !Array.isArray(m.parts)) return null;
  const num = (v, a, b, d) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d), sig = Array.isArray(m.sig) ? m.sig : [];
  const note = n => Array.isArray(n) && n.slice(1, 5).length === 4 && n.slice(1, 5).every(Number.isFinite) && n[1] >= 0 && n[2] > 0 && n[3] >= 0 && n[3] <= 127;
  const parts = m.parts.filter(p => p && typeof p.id === 'string' && Array.isArray(p.notes)).slice(0, 200).map(p => ({
    id: p.id.slice(0, 60), name: String(p.name || '').slice(0, 40), prog: Math.round(num(p.prog, 0, 127, 0)), vol: num(p.vol, 0, 1, .8), ...(p.drum ? { drum: 1 } : {}),
    notes: p.notes.filter(note).map(n => [String(n[0]).slice(0, 40), n[1], n[2], Math.round(n[3]), num(n[4], 1, 127, 96)]),
  }));
  const list = (a, ok) => (Array.isArray(a) ? a : []).filter(x => x && ok(x)).slice(0, 4000);
  const tempos = list(m.tempos, x => x.t > 0 && Number.isFinite(x.t) && x.bpm >= 20 && x.bpm <= 300).map(x => ({ t: Math.round(x.t), bpm: x.bpm, ...(x.ramp ? { ramp: true } : {}) }));
  const sigs = list(m.sigs, x => Number.isInteger(x.bar) && x.bar > 0 && Array.isArray(x.sig) && x.sig[0] > 0 && [2, 4, 8, 16].includes(x.sig[1])).map(x => ({ bar: x.bar, sig: [x.sig[0], x.sig[1]] }));
  return parts.length ? {
    ...(tempos.length ? { tempos } : {}), ...(sigs.length ? { sigs } : {}),
    name: String(m.name || '').slice(0, 80), bpm: num(m.bpm, 20, 300, 120), len: num(m.len, 1, 1e8, 1920), parts,
    sig: Number.isInteger(sig[0]) && sig[0] > 0 && sig[0] <= 16 && [2, 4, 8, 16].includes(sig[1]) ? [sig[0], sig[1]] : [4, 4],
    key: Number.isInteger(m.key) && Math.abs(m.key) <= 7 ? m.key : null, info: m.info && typeof m.info === 'object' ? m.info : {},
  } : null;
}

/* 写真の色（Imagedit → moviedit・Moxion）。使う前に形を確かめる。
   { name, size: 一辺の数, data: Uint16Array }。data は [r,g,b]（0〜65535）を、赤・緑・青の順に速く変わるように並べたもの。入力も出力も sRGB */
function lut(m) {
  const n = m && m.size, d = m && (m.data instanceof Uint16Array ? m.data : m.data instanceof ArrayBuffer && m.data.byteLength % 2 === 0 ? new Uint16Array(m.data) : null);
  return Number.isInteger(n) && n >= 2 && n <= 65 && d && d.length === n ** 3 * 3 ? { name: String(m.name || '').slice(0, 80), size: n, data: d } : null;
}

/* 配色（Palettia → atelia）。使う前に形を確かめる。{ name, colors: ['#rrggbb'…]（40 色まで。同じ色は 1 つにする） } */
function palette(m) {
  const colors = m && Array.isArray(m.colors) ? [...new Set(m.colors.filter(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).map(c => c.toLowerCase()))].slice(0, 40) : [];
  return colors.length ? { name: String(m.name || '').replace(/\s+/g, ' ').trim().slice(0, 40), colors } : null;
}

/* フォント（Glyphia → atelia・Folia）。使う前に形を確かめる。{ name: 一覧に出す名前, file: OTF か TTF の File }。中身が読めるかは、受けた側が開いて確かめる */
function font(m) {
  const name = m && typeof m.name === 'string' ? m.name.replace(/["'\\<>{};,\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  return name && m.file instanceof Blob && m.file.size >= 100 && m.file.size <= 60e6 ? { name, file: m.file } : null;
}

/* ---------- 使い始める ----------
   共通   app, current() → { doc, name, home?, solo?, key? } か null（solo は、開いている作品に新しいものを足せないアプリ）, toast(文, 失敗か)
   送る側 slot, check(送り先), options(前回, 送り先) → [{ k, label, v, list: [[値, 名前, 選べない理由]], when(選んだ値) → 出すか }], scene(送り先) → レイヤーに分けて送るか, score(送り先) → 音符で送るか, lut(送り先, 選んだ値) → 色だけを送るか, palette(送り先) → 配色を送るか, font(送り先) → フォントを送るか,
          render({ sub, opts, to }, { signal, tick }) → { blob, name, sub?, music? } か { scene, files, sub? } か { score, xml? } か { lut } か { palette } か { font }, save(), open(依頼) → true・false・'wait'・{ doc }, tr(文), note(送り先, 選んだ値) → 文か文の並び
   受け側 canTake(もの), receive(もの), changed(), free: 作品を開いていなくても受け取れる kind の並び */
function init(c) {
  cfg = c;
  stay(cfg.app);
  const q = new URLSearchParams(location.search), id = q.get('link'), tk = q.get('take');
  if (cfg.render) { document.head.append(el('style', {}, css)); if (id) begin(id); }
  if (tk && cfg.receive) { const u = new URL(location.href); u.searchParams.delete('take'); history.replaceState(history.state, '', u); take(tk); }
  sweep().catch(() => { });
}
/* 画面に出す文つきの失敗 */
const fail = msg => Object.assign(new Error(msg), { userMsg: msg });
window.AppLink = { ok, NAMES, tab: TAB, isApp, init, send, edit, drain, take, inbox, discard: del, urlOf, fail, music, score, lut, palette, font };
})();
