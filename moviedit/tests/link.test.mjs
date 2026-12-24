// ほかのアプリとの受け渡し（../applink.js）。置き場に、送る側と同じ形のものを入れて受け取らせる
import { ready } from './lib.mjs';
const setup = p => p.ev(async () => {
  T.db = (mode, fn) => new Promise((res, rej) => { const r = indexedDB.open('apps-link', 1); r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' }); r.onsuccess = () => { const t = r.result.transaction('items', mode), q = fn(t.objectStore('items')); t.oncomplete = () => { r.result.close(); res(q?.result); }; t.onerror = () => rej(t.error); }; });
  T.mail = async o => { await T.db('readwrite', s => s.put({ id: uid(), to: 'moviedit', at: Date.now(), ...o })); await Link.drain(); for (let i = 0; i < 300 && ((await T.db('readonly', s => s.getAll())).some(x => x.to === 'moviedit') || S.project.media.some(m => mediaRt.get(m.id)?.audio === 'loading')); i++) await __wait(50); };
  T.music = { bpm: 120, sig: [4, 4], dur: 4000, lines: [{ id: 'bar', name: '小節', t: [0, 2000], v: [90, 90] }, { id: 'beat', name: '拍', t: [0, 500, 1000, 1500, 2000, 2500, 3000, 3500], v: Array(8).fill(80) }] };
  window.open = u => { window.__opened = u; return { closed: false, focus() { } }; };
});
const from = (app, doc = 'd1') => ({ app, doc, docName: '元の作品', sub: null, opts: { a: 1 } });
export default {
  async 素材の受け取りと差し替え(R, open) {
    const p = await ready(open); await p.ev(() => T.fresh()); await setup(p);
    await p.ev(async f => { await T.mail({ kind: 'media', file: await T.video({ name: '動く文字', hue: 40, sec: 4, alpha: true, sound: false }), from: f }); }, from('moxion'));
    R.eq('素材ビンに入る', await p.ev(() => S.project.media.map(m => [m.name.replace(/\..*/, ''), linkName(m), mediaRt.get(m.id).alpha])), [['動く文字', 'Moxion', true]]);
    // フォルダーに入れ、範囲とプロキシの印を付け、2 つのタイムラインと複合クリップで使う
    await p.ev(async () => {
      const m = S.project.media[0]; edit('t', () => { S.project.folders = [{ id: 'f', name: '届いたもの', parent: '' }]; m.folder = 'f'; }); m.mark = { in: 1, out: 3.5 }; addClip(m.id, 0);
      edit('t', () => { const c = clipsOn('v1')[0]; ensureMotion(c); c.transform.scale = 50; c.ramp = [{ s: 0, v: 1, e: 'smooth' }, { s: 4, v: 2, e: 'smooth' }]; }); S.sel = new Set([clipsOn('v1')[0].id]); makeCompound('中'); m.proxy = { file: 'px-x', w: 1, h: 1, size: m.size };
      let e = null; edit('t', () => { e = addSeq('別', {}); }); openSeq(e.id); addClip(m.id, 0); openSeq('main'); await flushSave();
    });
    await p.ev(async f => { await T.mail({ kind: 'update', project: CUR, media: S.project.media[0].id, file: await T.video({ name: '直した文字', hue: 200, sec: 3, alpha: true, sound: false }), from: f }); }, from('moxion'));
    const r = await p.ev(() => ({ m: [S.project.media.length, S.project.media[0].name.replace(/\..*/, ''), +S.project.media[0].duration.toFixed(1), S.project.media[0].folder, S.project.media[0].proxy || null], clips: seqIds().map(id => seqData(id).clips.filter(c => c.mediaId === S.project.media[0].id).map(c => [c.in, c.out, c.transform?.scale || null, c.name.replace(/\..*/, '')])) }));
    R.eq('中身だけが替わり、フォルダーは残り、プロキシは外れる', r.m, [1, '直した文字', 3, 'f', null]);
    R.eq('開いていないタイムラインと複合クリップの中も、短くなった分だけ縮む', r.clips, [[], [[1, 3, 50, '直した文字']], [[1, 3, 100, '直した文字']]]);
    R.is('絵も新しいものになる', await p.ev(async () => { await readyStretch(); const c = await T.px(.3, .7, .5); return c[2] > 150 && c[0] < 80; }), await p.ev(() => T.px(.3, .7, .5)));
    await p.key('Ctrl+Z'); R.eq('長さは取り消せる', await p.ev(() => everyClip().filter(c => c.mediaId === S.project.media[0].id).map(c => c.out)), [3.5, 3.5]); await p.key('Ctrl+Y');
    // 元のアプリで直す
    await p.ev(() => editSource(S.project.media[0])); await p.until(() => !!window.__opened);
    R.eq('元のアプリへの依頼の形は変わらない', await p.ev(async () => { const it = (await T.db('readonly', s => s.getAll())).find(x => x.kind === 'edit' && x.app === 'moxion'); return [it.app, it.doc, it.opts, it.back.app, it.back.project === CUR, it.back.media === S.project.media[0].id, __opened.includes('moxion/?link=')]; }), ['moxion', 'd1', { a: 1 }, 'moviedit', true, true, true]);
    // 写真の色
    await p.ev(async f => { const n = 2, d = new Uint16Array(24); let i = 0; for (let b = 0; b < 2; b++) for (let g = 0; g < 2; g++) for (let r = 0; r < 2; r++) { d[i++] = b * 65535; d[i++] = g * 65535; d[i++] = r * 65535; } await T.mail({ kind: 'media', lut: { name: '赤青', size: n, data: d }, from: f }); }, from('imagedit'));
    R.is('写真の色が届き、クリップにかかる', await p.ev(async () => { const m = await T.add(await T.image('#ff0000', 'r')); const t = addTrack('video'); addClip(m, 0, t.id); applyLut(selClips(), PROJ.luts[0].id); const c = await T.px(1, .5, .5); return c[2] > 250 && c[0] < 5; }));
  },

  async 曲の受け渡し(R, open) {
    const p = await ready(open); await p.ev(async () => { await T.fresh(); const m = await T.add(await T.video({ name: 'a', sec: 4 })); addClip(m, 0); let e = null; edit('t', () => { e = addSeq('本編', {}); }); openSeq(e.id); addClip(m, 0); addMarker(); zoomFit(); await flushSave(); }); await setup(p);
    // 2 つめのタイムラインで、Melodix に渡す
    await p.ev(() => A.scoreMusic()); await p.click('#scGo'); await p.until(() => !!$('#scOpen')); await p.click('#scOpen'); await p.until(() => !!window.__opened);
    const it = await p.ev(async () => { const x = (await T.db('readonly', s => s.getAll())).find(x => x.kind === 'edit' && x.app === 'melodix'); return { app: x.app, doc: x.doc, key: x.key === S.project.score.key, back: x.back.media === x.key, dur: x.video.dur, w: x.video.w, h: x.video.h, size: x.file.size > 1000, other: seqData('main').score || null, url: __opened.replace(/=.*/, '=') }; });
    R.eq('渡す形は今までと同じ。範囲は、このタイムラインが持つ', [it.app, it.doc, it.key, it.back, it.dur, it.w, it.h, it.size, it.other], ['melodix', '', true, true, 4, 640, 360, true, null]);
    // ほかのタイムラインを見ている間に、曲が戻ってくる
    const key = await p.ev(() => { const k = S.project.score.key; openSeq('main'); return k; });
    await p.ev(async (f, key) => { await T.mail({ kind: 'update', project: CUR, media: key, file: T.wav(T.tone(6, 440), '曲'), from: f, music: T.music }); }, from('melodix', 'm1'), key);
    R.eq('曲を付けたタイムラインに入る', await p.ev(() => [seqName(curSeq()), T.clips().filter(c => c.t === 'A2').map(c => [c.s, c.e]), seqData('main').clips.length]), ['本編', [[0, 4]], 2]);
    // 拍のマーカー。直した曲が戻ると、開いていないタイムラインでも付け直す
    await p.ev(() => { putBeats(S.project.clips.at(-1), { line: 'bar', every: 1 }); openSeq('main'); }); await p.ev(async (f, key) => { const mu = JSON.parse(JSON.stringify(T.music)); mu.lines[0].t = [0, 1000, 3000]; mu.lines[0].v = [9, 9, 9]; await T.mail({ kind: 'update', project: CUR, media: key, file: T.wav(T.tone(5, 550), '曲 2'), from: f, music: mu }); }, from('melodix', 'm1'), key);
    R.eq('開いていないタイムラインのマーカーも付け直す', await p.ev(() => { const d = seqIds().map(seqData).find(d => d.score); return [d.markers.filter(m => m.beat).map(m => m.time), d.markers.filter(m => !m.beat).length, seqData('main').markers.length]; }), [[1, 3], 1, 0]);
  },
};
