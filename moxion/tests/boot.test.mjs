// 起動の途中で作品を開いたとき：エラーを出さず、ほかのアプリから届いたものを取りこぼさず、二重にも受け取らない
import { wait } from './lib.mjs';
// 作品の置き場（IndexedDB「moxion」）を開くのを、__go() を呼ぶまで待たせる。閉じる前の内容を戻している最中を、いつも同じに作る
const GATE = `(() => { const real = indexedDB.open.bind(indexedDB), later = []; let shut = true;
  window.__go = () => { shut = false; later.splice(0).forEach(f => f()); };
  IDBFactory.prototype.open = function (name, v) { if (name !== 'moxion' || !shut) return v == null ? real(name) : real(name, v); const q = {}; later.push(() => { const r = real(name, v); for (const k of ['onupgradeneeded', 'onsuccess', 'onerror', 'onblocked']) r[k] = e => { q.result = k === 'onerror' ? null : r.result; q.error = k === 'onerror' ? r.error : null; q[k]?.(e); }; }); return q; }; })();`;
// boot() の直後、ほかの処理が 1 つも動かないうちに code を動かす
const EARLY = code => `{ let e; Object.defineProperty(window, '__e', { configurable: true, get: () => e, set(f) { e = f; f(${JSON.stringify(code)}); } }); }`;
// 空の保存領域に、作品と、届いたものを置いておく。items は apps-link に入れるものの一覧
const begin = async (open, { docs = [], pending = null, items = [] } = {}) => {
  const p = await open('/blank'); await p.send('Storage.clearDataForOrigin', { origin: p.url, storageTypes: 'all' });
  await p.ev(async (docs, pending, items) => {
    const db = (n, up) => new Promise((ok, ng) => { const r = indexedDB.open(n, 1); r.onupgradeneeded = () => up(r.result); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); }), put = (d, s, v) => new Promise((ok, ng) => { const t = d.transaction(s, 'readwrite'); t.objectStore(s).put(v); t.oncomplete = ok; t.onerror = () => ng(t.error); });
    const png = async c => { const v = new OffscreenCanvas(64, 36), x = v.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 64, 36); return new File([await v.convertToBlob()], c.slice(1) + '.png', { type: 'image/png' }); };
    localStorage.setItem('moxion.tour', 'true'); if (pending) localStorage.setItem('moxion.pending', JSON.stringify(pending));
    const m = await db('moxion', d => { d.createObjectStore('projects', { keyPath: 'id' }); d.createObjectStore('assets', { keyPath: 'id' }); });
    for (const r of docs) { await put(m, 'projects', r); for (const a of JSON.parse(r.data).assets) await put(m, 'assets', { id: a.id, blob: await png('#336699'), t: Date.now() }); } m.close();
    const l = await db('apps-link', d => d.createObjectStore('items', { keyPath: 'id' })); for (const it of items) await put(l, 'items', { at: Date.now(), ...it, ...(it.kind === 'edit' ? {} : { file: await png(it.color || '#cc3333') }) }); l.close();
  }, docs, pending, items);
  return p;
};
const doc = (id, name, updated = Date.now() - 1e4, assets = []) => ({ id, name, updated, w: 640, h: 360, dur: 4, thumb: null, data: JSON.stringify({ app: 'moxion', format: 1, id, name, created: 1, updated, active: 'c-' + id, comps: [{ id: 'c-' + id, name: 'コンポ', w: 640, h: 360, fps: 30, dur: 120, bg: [0, 0, 0], work: [0, 120], layers: [] }], assets }) });
const pic = (id, key) => ({ id, kind: 'image', name: id + '.png', mime: 'image/png', size: 1, ...(key ? { link: { app: 'atelia', doc: 'd', docName: '絵', sub: 'a', opts: {}, key } } : {}) });
const media = (id, o = {}) => ({ id, kind: 'media', to: 'moxion', from: { app: 'atelia', doc: 'd', docName: '絵', sub: 'a', opts: {} }, ...o });
const edit = (id, d) => ({ id, kind: 'edit', app: 'moxion', doc: d, sub: 'c-' + d, opts: {}, back: { app: 'moviedit', project: 'm', media: 'k', name: '映画' } });
const load = async (p, url, code, fn) => { const { identifier } = await p.send('Page.addScriptToEvaluateOnNewDocument', { source: code }); await p.goto(url); await p.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }); if (fn) await fn(); };
// 落ち着いたあとの様子。saved は、保存された作品の中の素材の数
const settle = async p => { await wait(700); await p.until(() => !Save.dirty && !Save.fly); return p.ev(async () => ({ id: S.p?.id ?? null, name: S.p?.name, assets: S.p?.assets.length, saved: S.p ? JSON.parse((await DB.get('projects', S.p.id))?.data || '{"assets":[]}').assets.length : null, inbox: (await Link.inbox()).length, lock: !!S.p && (await navigator.locks.query()).held.some(l => l.name === 'apps-keep:doc:moxion:' + S.p.id) })); };
const got = (r, n) => [r.assets, r.saved, r.inbox, r.lock], ONE = [1, 1, 0, true];

export default {
  async '起動：boot のすぐあとに作品を作る'(R, open) {
    const p = await begin(open, { items: [media('i1')] });
    await load(p, '/moxion/', EARLY(`openProject(newProject({ w: 640, h: 360, fps: 30, dur: 120 }), '新規作成').then(() => Save.soon())`)); await p.until(() => S.p && H.i >= 0);
    const r = await settle(p); R.eq('届いていたものが 1 つだけ入り、保存され、編集するタブとして覚えられる', got(r), ONE);
  },
  async '起動：閉じる前の内容を戻している間に、ボタンで作品を作る'(R, open) {
    const p = await begin(open, { docs: [doc('old', '前の版', 1000)], pending: doc('old', '閉じる前の内容', 2000), items: [media('i1')] });
    await load(p, '/moxion/', GATE, async () => { await p.click('#nGo'); await p.until(() => S.p && H.i >= 0); await p.ev(() => __go()); });
    const r = await settle(p); R.eq('届いていたものが 1 つだけ入り、保存され、編集するタブとして覚えられる', got(r), ONE);
    R.eq('閉じる前の内容も戻る', await p.ev(async () => [(await DB.get('projects', 'old')).name, localStorage.getItem('moxion.pending')]), ['閉じる前の内容', null]);
  },
  async '起動：?project= と、届いていた素材・差し替え'(R, open) {
    const p = await begin(open, { docs: [doc('old', '前の版', 1000)], pending: doc('old', '閉じる前の内容', 2000, []), items: [media('i1'), media('i2', { kind: 'update', project: 'other', media: 'k' })] });
    await load(p, '/moxion/?project=old', GATE, async () => { await wait(200); await p.ev(() => __go()); }); await p.until(() => S.p && H.i >= 0);
    const r = await settle(p); R.eq('戻した内容で開き、素材は 1 つだけ入る。ほかの作品あてのものは残る', [r.name, ...got(r)], ['閉じる前の内容', 1, 1, 1, true]);
    const q = await begin(open, { docs: [doc('pj', '作品', 1000, [pic('a1', 'k')])], items: [media('u1', { kind: 'update', project: 'pj', media: 'k' })] });
    await q.goto('/moxion/?project=pj'); await q.until(() => S.p && H.i >= 0); const u = await settle(q); R.eq('差し替えは 1 回だけ。素材は増えない', [...got(u), await q.ev(() => S.p.assets[0].id !== 'a1' && S.p.assets[0].link.key === 'k')], [...ONE, true]);
  },
  async '起動：?link= と、届いていた素材'(R, open) {
    const p = await begin(open, { docs: [doc('old', '前の版', 1000)], pending: doc('old', '閉じる前の内容', 2000), items: [edit('e1', 'old'), media('i1')] });
    await load(p, '/moxion/?link=e1', GATE, async () => { await p.click('#nGo'); await p.until(() => S.p && H.i >= 0); await p.ev(() => __go()); }); await p.until(() => S.p?.id === 'old' && H.i >= 0 && !!$('.alk-bar'));
    const r = await settle(p); R.eq('先に作品を作っていても、戻した内容で開く', [r.name, r.lock], ['閉じる前の内容', true]);
    const n = await p.ev(async () => (await DB.all('projects')).map(r => JSON.parse(r.data).assets.length)); R.eq('届いていたものは、どちらかの作品に 1 つだけ入る', [n.length, n.reduce((a, b) => a + b, 0), r.inbox], [2, 1, 0]);
    // 閉じる前の内容にしかない作品
    const q = await begin(open, { pending: doc('only', '控えだけ', 2000), items: [edit('e1', 'only')] }); await load(q, '/moxion/?link=e1', GATE, async () => { await wait(200); await q.ev(() => __go()); });
    await q.until(() => S.p?.id === 'only' && !!$('.alk-bar')); R.eq('まだ戻していない作品も見つかる', (await settle(q)).name, '控えだけ');
  },
  async '起動：?take= は、開いている作品がなければ残す'(R, open) {
    const p = await begin(open, { items: [media('i1')] }); await p.goto('/moxion/?take=i1'); await p.until(() => $('#rcs').children.length > 0); await wait(400);
    R.eq('消えずに、起動画面に出る', await p.ev(async () => [(await Link.inbox()).length, $('#inbox').hidden, location.search]), [1, false, '']);
    await p.click('#nGo'); await p.until(() => S.p && H.i >= 0); R.eq('作品を作ると入る', got(await settle(p)), ONE);
  },
  async '依頼された作品を読んでいる間に、同じ作品を開いて受け取る'(R, open) {
    const p = await begin(open, { docs: [doc('a', '作品 A', 1000)], items: [edit('e1', 'a'), media('i1')] }); await p.goto('/moxion/'); await p.until(() => $('#rcs').children.length > 0);
    await p.ev(async () => { const get = DB.get; let go; const g = new Promise(r => go = r); let n = 0; DB.get = async (s, k) => { const v = await get(s, k); if (s === 'projects' && !n++) await g; return v; }; new BroadcastChannel('apps-link').postMessage({ t: 'edit', tab: Link.tab, id: 'e1' }); while (!n) await __wait(20); await openProject(checkProject(JSON.parse((await get('projects', 'a')).data))); while ((await Link.inbox()).length) await __wait(20); go(); });
    await p.until(() => !!$('.alk-bar')); R.eq('受け取ったものが、古い内容で消されない', got(await settle(p)), ONE);
  },
  async '素材を読んでいる途中で、別の作品に移る'(R, open) {
    const p = await begin(open, { docs: [doc('a', '作品 A', 1000, [pic('a1')]), doc('b', '作品 B', 1000, [pic('b1')])], items: [edit('e1', 'b'), media('i1')] }); await p.goto('/moxion/'); await p.until(() => $('#rcs').children.length > 0);
    await p.ev(async () => { const real = loadAsset, hold = {}; window.__free = k => hold[k](); loadAsset = async (m, f) => { if (m.id === 'a1' || m.id === 'b1') await new Promise(r => hold[m.id] = r); return real(m, f); }; DB.get('projects', 'a').then(r => openProject(checkProject(JSON.parse(r.data)))); while (!hold.a1) await __wait(20); new BroadcastChannel('apps-link').postMessage({ t: 'edit', tab: Link.tab, id: 'e1' }); while (!hold.b1) await __wait(20); __free('a1'); await __wait(400); });
    R.eq('前の作品の読み込みが終わっても、今の作品はまだ読み込み中', await p.ev(() => [S.p.id, H.i]), ['b', -1]); await p.ev(() => __free('b1')); await p.until(() => H.i >= 0 && !!$('.alk-bar'));
    const r = await settle(p); R.eq('届いたものは、読み込みが済んでから 1 つだけ入る', got(r), [2, 2, 0, true]);
    // 読み込みの途中で起動画面に戻る
    await p.ev(async () => { await goHome(); const r = await DB.get('projects', 'a'), o = openProject(checkProject(JSON.parse(r.data))); await __wait(300); await goHome(); __free('a1'); await o; }); R.eq('起動画面に戻っても止まらない', await p.ev(() => [S.p, $('#home').hidden, $$('#work .busy').length]), [null, false, 0]);
    // 依頼された作品の読み込みの途中で起動画面に戻る
    await p.ev(async () => { new BroadcastChannel('apps-link').postMessage({ t: 'edit', tab: Link.tab, id: 'e1' }); while (S.p?.id !== 'b') await __wait(20); await __wait(300); await goHome(); __free('b1'); await __wait(700); }); R.eq('依頼の途中で戻っても、起動画面のまま', await p.ev(() => [S.p, $('#home').hidden, !!$('.alk-bar')]), [null, false, false]);
  },
};
