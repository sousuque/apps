// Glyphia から、作ったフォントを直接受け取る（../../../applink.js）。Glyphia も本物を開いて確かめる
import { ready, wait } from '../lib.mjs';
import { make, fill, soon, saved, sendFont, setWidth } from '../../../glyphia/tests/kit.mjs';

const fonts = q => q.ev(() => Object.values(S.doc.assets).filter(a => a.type === 'font').map(a => [a.family, a.link?.app])), told = (q, t) => q.until(t => { const i = __told.findIndex(x => x.includes(t)); return i >= 0 && !!__told.splice(0, i + 1); }, t);
/* 知らせは数秒で消えるので、出たものを全部とっておく。確かめたところまでは捨てる */
const start = async open => { const q = await ready(open); await q.ev(() => { window.__told = []; new MutationObserver(L => { for (const m of L) for (const n of m.addedNodes) __told.push(n.textContent); }).observe(document.querySelector('#toasts'), { childList: true, subtree: true }); }); return q; };
const em = (q, s, f) => q.ev((s, f) => { const x = document.createElement('canvas').getContext('2d'); x.font = `100px "${f}"`; return Math.round(x.measureText(s).width * 10) / 10; }, s, f), wide = q => q.ev(() => { let w; walk(S.doc.children, n => { if (n.type === 'text') w = Math.round(n.w); }); return w; });
export default {
  async 'Glyphia のフォント：開いている作品に入り、送り直すと入れ替わる'(R, open) {
    const p = await make(open, { title: 'てがき', groups: ['hira'] }); await fill(p, 'あいう'); await p.ev(() => { select(0x3046); setFlag(true); }); const q = await start(open);
    const [b, a] = await sendFont(p, 'atelia', '除く'); R.is('送る前の説明', /atelia に送る/.test(b) && /「直す」の字（1 字）/.test(b) && /まだの字 80 字は入りません/.test(b) && !/moviedit|素材/.test(b), b); R.is('届いたと出る', /atelia に、フォントが入りました/.test(a), a);
    await told(q, 'フォント「てがき」が届きました'); R.eq('作品にフォントが入る', await fonts(q), [['てがき', 'glyphia']]); R.eq('字の幅がそのまま', await em(q, 'あい', 'てがき'), 200); R.is('一覧から選べる', await q.ev(() => fontOptions('Arial').some(g => g.group === '読み込んだフォント' && g.items.some(i => i[0] === 'てがき'))));
    R.eq('除いた字は入っていない', await q.ev(async () => { const f = await parseFont(dataURLToBytes(Object.values(S.doc.assets).find(a => a.type === 'font').data).bytes); return [0x3042, 0x3044, 0x3046].map(c => !!f.gid(c)); }), [true, true, false]);
    await q.ev(() => { K.add('text', { x: 50, y: 50 }, { content: 'いいい', font: 'てがき', size: 100, autoW: true }); }); await wait(200); R.is('文字に使える', Math.abs(await wide(q) - 300) < 3, await wide(q)); await q.shot('glyphia-font');
    await setWidth(p, 'い', 900); await sendFont(p, 'atelia', '除く'); await told(q, '新しいものに入れ替えました'); await wait(200); R.eq('1 つのまま入れ替わる', [await fonts(q), await em(q, 'い', 'てがき')], [[['てがき', 'glyphia']], 90]); R.is('使っている文字の幅も変わる', Math.abs(await wide(q) - 270) < 3, await wide(q));
    await sendFont(p, 'atelia', '除く'); await told(q, '変わったところはありませんでした'); R.eq('同じものなら変えない', (await fonts(q)).length, 1); await q.key('Ctrl+Z'); await wait(200); R.eq('取り消しても、フォントは残る', [(await fonts(q)).length, await em(q, 'い', 'てがき')], [1, 90]);
    const svg = await q.ev(() => K.svg()); R.is('SVG の書き出しにも使える', /てがき|<path/.test(svg));
  },
  async 'Glyphia の太さ違い：太さごとに別のフォントになり、送り直すと、その太さだけ替わる'(R, open) {
    const p = await make(open, { title: 'ふとさ', groups: ['hira', 'latin'] }); await fill(p, 'あいA'); const q = await start(open); await sendFont(p, 'atelia'); await told(q, '「ふとさ」が届きました'); await sendFont(p, 'atelia', '太い'); await told(q, '「ふとさ 太い」が届きました'); await sendFont(p, 'atelia', '細い'); await told(q, '「ふとさ 細い」が届きました'); R.eq('3 つのフォント', (await fonts(q)).map(f => f[0]), ['ふとさ', 'ふとさ 太い', 'ふとさ 細い']);
    const w = await Promise.all(['ふとさ 細い', 'ふとさ', 'ふとさ 太い'].map(f => em(q, 'A', f))); R.is('太いほど、英字の幅が広い', w[0] < w[1] && w[1] < w[2], w); const data = () => q.ev(() => Object.fromEntries(Object.values(S.doc.assets).filter(a => a.type === 'font').map(a => [a.family, a.data.length + a.data.slice(-200)]))), d0 = await data(); await p.ev(() => setWeight('b', 165)); await sendFont(p, 'atelia', '太い'); await told(q, '「ふとさ 太い」を、新しいものに入れ替えました'); const d1 = await data(); R.eq('太い版だけ替わる', Object.keys(d1).map(k => d0[k] === d1[k]), Object.keys(d1).map(k => k !== 'ふとさ 太い')); R.is('さらに太くなる', await em(q, 'A', 'ふとさ 太い') > w[2]); await sendFont(p, 'atelia'); await told(q, '「ふとさ」に、変わったところはありませんでした'); R.eq('数は増えない', (await fonts(q)).length, 3);
  },
  async 'Glyphia のフォント：作品を開いていないときは待ち、別の作品のものは名前を分ける'(R, open) {
    const p = await make(open, { title: 'てがき', groups: ['hira'] }); await fill(p, 'あい'); const q = await start(open); await sendFont(p, 'atelia'); await told(q, 'が届きました'); const id = await q.ev(() => S.doc.id); await q.ev(() => goHome()); await q.until(() => !S.doc);
    await saved(p); await p.click('#eHome'); await soon(p, () => !A.id); await p.ev(() => createWork('てがき', ['hira'])); await fill(p, 'か'); const [, w] = await sendFont(p, 'atelia'); R.is('待つと知らせる', /送りました。atelia を開くと、フォントが届いています/.test(w), w); await q.until(() => /「てがき」のフォント/.test(document.querySelector('#inbox').textContent)); await q.shot('glyphia-font-inbox'); R.is('はじめの画面に出す', await q.ev(() => /作品を開くか作ると、入ります/.test(document.querySelector('#inbox').textContent)));
    await q.ev(id => openFromDb(id), id); await q.until(() => S.doc && S.ready && Object.values(S.doc.assets).filter(a => a.type === 'font').length === 2); R.eq('名前を分けて入る', (await fonts(q)).map(f => f[0]).sort(), ['てがき', 'てがき 2']); R.eq('前のフォントは、開き直しても使える', await em(q, 'い', 'てがき'), 100);
    await q.ev(async () => { await new Promise((res, rej) => { const r = indexedDB.open('apps-link', 1); r.onsuccess = () => { const t = r.result.transaction('items', 'readwrite'); t.objectStore('items').put({ id: 'bad', at: Date.now(), to: 'atelia', kind: 'font', from: { app: 'glyphia', doc: 'x', docName: 'x' }, font: { name: '壊れた', file: new File([new Uint8Array(500)], 'x.otf') } }); t.oncomplete = res; t.onerror = rej; }; }); Link.drain(); }); await told(q, 'フォントを読み込めませんでした'); R.eq('壊れたフォントは入れない', (await fonts(q)).length, 2); q.errors.length = 0;
  },
};
