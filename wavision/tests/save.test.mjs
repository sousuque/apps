// 自動保存・作品ファイル・音源を残すかどうか・気に入った見た目・取り消し（SPEC 9 章、14 章の 7）
import { wait } from './lib.mjs';
import { ready, demo, help } from './help.mjs';
const hash = p => p.ev(async () => { const c = new OffscreenCanvas(480, 270), L = layers(S.w, 480, 270); still(c.getContext('2d'), L, eff(), S.w.ratio, S.M.a + 90); const d = new Uint8Array(await crypto.subtle.digest('SHA-256', c.getContext('2d').getImageData(0, 0, 480, 270).data)); return [...d.slice(0, 8)].join(); });
const setUp = async open => {
  const p = await ready(open); await p.ev(async () => {
    const x = WV.mono(WV.sample()); await T.load(x.slice(0, 6 * SR), 'わたしの演奏.wav'); const o = look(); o.type = 'bars'; o.c2 = '#d9b48a'; o.p.bars.n = 32; S.w.text.title = '夜の歌'; S.w.text.player = '吹奏楽部'; S.w.range.a = 1; S.w.range.fo = 1; rebuild(); commit('まとめて');
    const c = new OffscreenCanvas(300, 200), y = c.getContext('2d'); y.fillStyle = '#355'; y.fillRect(0, 0, 300, 200); y.fillStyle = '#a63'; y.fillRect(150, 0, 150, 200); await addPhoto(new File([await c.convertToBlob()], '空.png', { type: 'image/png' })); look().bg.photo.dim = 20; commit('暗くする'); await checked; await fontThen(); await Save.now();
  }); return p;
};
const reopen = async p => { await p.goto(await p.ev(() => location.pathname + location.search)); await p.until(() => typeof S !== 'undefined' && !!S.w && document.querySelector('#busy').hidden); await p.ev(help); await p.ev(async () => { await wait(300); await fontThen(); }); };
export default {
  async '開き直しても同じ絵になる'(R, open) {
    const p = await setUp(open), a = await hash(p), w = await p.ev(() => S.w); await reopen(p); await p.until(() => !!S.M && S.photos.size === 1); R.eq('作品の中身', await p.ev(() => S.w), w); R.eq('絵', await hash(p), a); R.eq('作品名', w.name, 'わたしの演奏');
    await p.ev(() => goHome()); R.eq('最近の作品に出る', await p.ev(() => [...document.querySelectorAll('#recent .nm')].map(e => e.textContent)), ['わたしの演奏']); R.is('見本の絵がある', await p.ev(async () => { const i = document.querySelector('#recent img'); await i.decode(); return i.naturalWidth > 200; }));
    await p.ev(() => [...document.querySelectorAll('#recent .link')].find(b => b.textContent === '複製').click()); await p.until(() => document.querySelectorAll('#recent .nm').length === 2); R.eq('複製', await p.ev(() => document.querySelector('#recent .nm').textContent), 'わたしの演奏 のコピー');
  },
  async '作品ファイルの往復'(R, open) {
    const p = await setUp(open), a = await hash(p), id = await p.ev(() => S.w.id); const r = await p.ev(async () => { const b = await packWork(true), c = await packWork(false); window.__f = [b, c]; return [b.size, c.size, [...(await unzip(b)).keys()]]; }); R.eq('中身', r[2], ['project.json', 'assets/audio.wav', 'assets/photo.jpg']); R.is('音源を入れないと小さい', r[1] < r[0] / 5, r.slice(0, 2).join());
    await p.ev(async () => { await goHome(); await openFile(new File([__f[0]], 'x.wavision')); await fontThen(); }); R.is('別の作品として開く', await p.ev(() => S.w.id) !== id); R.eq('絵が同じ', await hash(p), a);
    await p.ev(async () => { await goHome(); await openFile(new File([__f[1]], 'x.wavision')); }); R.is('音源がなければ、選ぶ画面を出す', await p.ev(() => !$('#need').hidden && !S.M && $('#need').textContent.includes('わたしの演奏.wav'))); R.eq('文字は残る', await p.ev(() => S.w.text.title), '夜の歌');
    await p.ev(async () => { const x = WV.mono(WV.sample()); await addAudio(T.wav(x.slice(0, 6 * SR), 'わたしの演奏.wav')); await fontThen(); }); R.eq('同じ音源を選ぶと、元の絵に戻る', await hash(p), a);
    /* 曲の拍（Melodix から届いた音源だけ）は、音源と一緒に入る */
    R.eq('曲の拍も、音源と一緒に往復する', await p.ev(async () => { const mu = { bpm: 96, sig: [3, 4], dur: 6000, lines: [{ id: 'beat', name: '拍', t: [0, 625], v: [100, 75] }] }; S.songs.set(S.w.audio.asset, mu); const b = await packWork(true), c = await packWork(false), out = [[...(await unzip(b)).keys()].includes('assets/music.json'), [...(await unzip(c)).keys()].includes('assets/music.json')]; await goHome(); await openFile(new File([b], 'x.wavision')); await Save.now(); const id = S.w.id; await goHome(); out.push(S.songs.size); await openWork(id); return [...out, JSON.stringify(songOf()) === JSON.stringify(mu)]; }), [true, false, 0, true]);
    R.is('壊れたファイルは開かない', await p.ev(async () => { const w = S.w; await openFile(new File(['abc'], 'y.wavision')); return S.w === w && $('#toasts').textContent.includes('開けませんでした'); }));
  },
  async '音源を残さない'(R, open) {
    const p = await setUp(open); await p.ev(async () => { await Keep.put(S.w.id, { data: JSON.stringify(S.w), title: 'x', refs: [S.w.audio.asset] }, { name: '前の版' }); await setKeep(false); await Save.now(); }); R.eq('端末に音源が残っていない', await p.ev(async () => [S.w.audio.keep, !!await DB.get('assets', S.w.audio.asset)]), [false, false]); R.is('このまま再生と書き出しはできる', await p.ev(() => !!S.M));
    await reopen(p); R.is('開き直すと、選び直す', await p.ev(() => !$('#need').hidden && !S.M)); R.eq('見た目は残る', await p.ev(() => [look().type, S.w.text.title, S.w.range.a]), ['bars', '夜の歌', 1]);
    await p.ev(async () => { const x = WV.mono(WV.sample()); await addAudio(T.wav(x.slice(0, 6 * SR), '名前を変えた.wav')); }); R.eq('中身が同じなら、範囲も戻る', await p.ev(() => [S.w.range.a, !!S.M]), [1, true]); R.eq('選び直しても、残さない', await p.ev(async () => [S.w.audio.keep, !!await DB.get('assets', S.w.audio.asset)]), [false, false]);
    await reopen(p); const f = p.ev(async () => { await addAudio(T.wav(new Float32Array(3 * SR).fill(.01), '別.wav')); return [S.w.range.a, S.w.range.b]; }); await p.until(() => !!document.querySelector('dialog[open]')); R.is('違う音源なら確かめる', (await p.ev(() => document.querySelector('dialog').textContent)).includes('中身が違います')); await p.ev(() => document.querySelector('dialog [type=submit]').click()); R.eq('範囲は全体になる', await f, [0, 3]);
  },
  async '取り消しとやり直し'(R, open) {
    const p = await demo(open); await p.ev(() => { document.activeElement?.blur(); }); const type = () => p.ev(() => look().type); await p.key('2'); await p.key('5'); R.eq('数字のキーで型を選ぶ', await type(), 'burst'); await p.key('Ctrl+z'); R.eq('取り消し', await type(), 'bars'); await p.key('Ctrl+z'); R.eq('もう 1 つ', await type(), 'flow'); await p.key('Ctrl+Shift+z'); R.eq('やり直し', await type(), 'bars');
    await p.ev(() => { S.w.range.a = 5; endRange(); }); await p.key('Ctrl+z'); R.eq('範囲も戻り、分析もそろえ直す', await p.ev(() => [S.w.range.a, S.M.a]), [0, 0]);
    await p.ev(async () => { const c = new OffscreenCanvas(30, 20); c.getContext('2d').fillRect(0, 0, 30, 20); await addPhoto(new File([await c.convertToBlob()], 'a.png', { type: 'image/png' })); }); R.eq('写真を入れる', await p.ev(() => look().bg.type), 'photo'); await p.key('Ctrl+z'); R.eq('写真も取り消せる', await p.ev(() => look().bg.type), 'grad');
  },
  async '気に入った見た目'(R, open) {
    const p = await demo(open); R.eq('はじめから 5 つある', await p.ev(async () => (await DB.all('looks')).length), 5); await p.ev(async () => { const o = look(); o.type = 'ring'; o.c1 = '#ff8800'; o.p.ring.src = 'pitch'; await DB.put('looks', { id: 'x', name: '私の', at: Date.now(), data: lookData() }); await exportLooks(); });
    const n = await p.ev(async () => { const f = new File([__made.at(-1).blob], __made.at(-1).name); await importLooks(f); return (await DB.all('looks')).map(v => v.name).sort(); }); R.eq('書き出して読み込むと、同じ名前には番号が付く', [n.length, n.includes('私の 2')], [12, true]);
    await p.ev(async () => { S.w.text.title = 'そのまま'; const v = await DB.get('looks', 'b3'); useLook(v.data, v.name); }); R.eq('使うと見た目だけが変わる', await p.ev(() => [look().type, S.w.text.title, H.list[H.i][0]]), ['staff', 'そのまま', '五線']);
    R.is('関係のないファイルは読まない', await p.ev(async () => { await importLooks(new File(['{"a":1}'], 'a.json')); return (await DB.all('looks')).length === 12; }));
  },
  async '閉じる前の内容・別のタブ・版'(R, open) {
    const p = await demo(open); await p.ev(async () => { await Save.now(); S.w.text.title = '控え'; localStorage.setItem('wavision.last', JSON.stringify({ at: Date.now() + 5, data: S.w })); }); const url = await p.ev(() => location.pathname + location.search); await reopen(p); R.eq('控えから戻す', await p.ev(() => S.w.text.title), '控え');
    const q = await open(url); await q.until(() => !!document.querySelector('dialog.akp-wall')); R.is('2 つ目のタブでは編集できない', await q.ev(() => AppKeep.away)); await q.ev(() => document.querySelector('dialog.akp-wall .btn.pri').click()); await q.until(() => !AppKeep.away && !!S.M); R.eq('移したタブで開く', await q.ev(() => S.w.text.title), '控え'); await p.send('Page.bringToFront'); await p.until(() => AppKeep.away); await q.close(); await wait(200);
    await p.ev(() => document.querySelector('dialog.akp-wall .btn.pri').click()); await p.until(() => !AppKeep.away && !!S.M); await p.ev(async () => { await Keep.put(S.w.id, { data: JSON.stringify({ ...S.w, text: { title: '昔', composer: '', player: '' } }), title: S.w.name }, { name: '昔の版' }); await Keep.show(); }); await p.until(() => !!document.querySelector('dialog.akp li')); await p.ev(() => [...document.querySelectorAll('dialog.akp li')].find(l => l.textContent.includes('昔の版')).querySelector('.link').click()); await p.until(() => S.w.text.title === '昔'); R.is('版に戻しても開いたまま', await p.until(() => !!S.M && $('#dname').value === '見本'));
  },
};
