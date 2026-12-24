// 複数タイムライン
import { ready, reopen, menu } from './lib.mjs';
const tabs = p => p.ev(() => $$('#seqTabs [data-seq]').map(b => (b.getAttribute('aria-selected') === 'true' ? '*' : '') + b.textContent));
const tab = (p, name) => p.ev(n => `#seqTabs [data-seq="${PROJ.seqs.find(e => e.name === n).id}"]`, name);
const state = p => p.ev(() => ({ name: seqName(curSeq()), clips: clipsOn(vtracks()[0].id).map(c => [c.name[0], c.start, clipEnd(c)]), w: S.project.settings.width, fps: fps(), t: S.t }));
export default {
  async 複数タイムライン(R, open) {
    const p = await ready(open);
    await p.ev(async () => { await T.fresh(); S.project.name = '作品'; await T.add(await T.video({ name: 'a', hue: 0, sec: 3 })); await T.add(await T.image('#0000ff', 'b')); addClip(S.project.media[0].id, 0); zoomFit(); await flushSave(); });
    const old = await p.ev(() => projectJson());
    R.is('1 つだけのときは、作品の形が今までと同じ', await p.ev(() => !('seqs' in PROJ) && !('seq' in PROJ) && !('tabs' in PROJ)) && (await tabs(p)).length === 0);
    await p.ev(() => seekTo(1));
    // 作る
    await p.click('#seqTabs [data-act="newSeq"]'); await p.fill('#sqN', '縦 <版>'); await p.ev(() => { $('#sqR').value = '4'; $('#sqF').value = '60'; }); await p.shot('seq-new'); await p.click('#sqGo');
    R.eq('新しいタイムラインが開く', [await tabs(p), await state(p)], [['タイムライン 1', '*縦 <版>'], { name: '縦 <版>', clips: [], w: 1080, fps: 60, t: 0 }]);
    await p.ev(() => { addClip(S.project.media[1].id, 0); addTrack('video').name = '上'; afterEdit(); seekTo(2); S.project.inPoint = 1; });
    R.near('このタイムラインの絵', await p.ev(() => T.px(2, .5, .5)), [0, 0, 255], 2);
    // 切り替え
    await p.click(await tab(p, 'タイムライン 1'));
    R.eq('切り替えると、中身・大きさ・再生ヘッドがそれぞれ戻る', await state(p), { name: 'タイムライン 1', clips: [['a', 0, 3]], w: 640, fps: 30, t: 1 }); R.eq('絵も', await p.ev(async () => (await T.at(1)).n), 30);
    await p.shot('seq-tabs');
    await p.click(await tab(p, '縦 <版>')); R.eq('もう一度', [await state(p), await p.ev(() => [S.project.inPoint, vtracks()[1].name])], [{ name: '縦 <版>', clips: [['b', 0, 5]], w: 1080, fps: 60, t: 2 }, [1, '上']]);
    R.eq('使っていない素材は、すべてのタイムラインで数える', await p.ev(() => $('#binPurge') === null), true);
    // コピーして貼り付け
    await p.key('Ctrl+A'); await p.key('Ctrl+C'); await p.click(await tab(p, 'タイムライン 1')); await p.ev(() => seekTo(3)); await p.key('Ctrl+V');
    R.eq('別のタイムラインへ貼り付け', (await state(p)).clips, [['a', 0, 3], ['b', 3, 8]]);
    // 取り消しは、操作したタイムラインに戻って行う
    await p.click(await tab(p, '縦 <版>')); await p.key('Ctrl+Z');
    R.eq('ほかのタイムラインの操作を取り消すと、そこに移る', [await state(p).then(s => [s.name, s.clips]), await p.ev(() => T.toast().includes('貼り付け（タイムライン 1）'))], [['タイムライン 1', [['a', 0, 3]]], true]);
    await p.key('Ctrl+Y'); R.eq('やり直し', (await state(p)).clips.length, 2);
    await p.ev(() => { S.project.settings.background = '#123456'; });
    const n = await p.ev(() => H.undo.length); for (let i = 0; i < n; i++) await p.key('Ctrl+Z');
    R.eq('作る前まで戻すと、1 つだけに戻る', await p.ev(() => [PROJ.seqs ?? null, PROJ.seq ?? null, S.project.settings.background, S.project.settings.width, S.project.clips.length]), [null, null, '#123456', 640, 0]);
    for (let i = 0; i < n; i++) await p.key('Ctrl+Y');
    R.eq('やり直すと、両方戻る', [await tabs(p).then(t => t.map(x => x.replace('*', '')).sort()), await p.ev(() => seqIds().map(id => [seqData(id).clips.length, seqData(id).settings.width, seqData(id).settings.fps]))], [['タイムライン 1', '縦 <版>'], [[3, 640, 30], [1, 1080, 60]]]);
    // 名前・複製・削除
    await p.dbl(await tab(p, 'タイムライン 1')); await p.fill('#askV', '本編'); await p.click('#askOk'); R.is('名前の変更', (await tabs(p)).includes('*本編'), await tabs(p));
    await menu(p, await tab(p, '本編'), '複製'); R.eq('複製', await state(p).then(s => [s.name, s.clips.length]), ['本編 のコピー', 2]);
    R.is('写しの中の ID は新しい', await p.ev(() => { const a = seqData(SEQ0), b = seqData(curSeq()), ids = new Set([...a.clips, ...a.tracks].map(x => x.id)); return ![...b.clips, ...b.tracks].some(x => ids.has(x.id)) && b.clips.every(c => b.tracks.some(t => t.id === c.trackId)) && b.clips.filter(c => c.linkId).length === 2; }));
    await p.ev(() => { edit('t', () => { S.project.clips = []; }); }); R.eq('写しを変えても、元は変わらない', await p.ev(() => seqData(SEQ0).clips.length), 3);
    await menu(p, await tab(p, '本編 のコピー'), '削除'); R.eq('削除', [(await tabs(p)).length, (await state(p)).name !== '本編 のコピー'], [2, true]); await p.key('Ctrl+Z'); R.eq('削除の取り消しで、大きさも戻る', await p.ev(() => [seqName(curSeq()), S.project.settings.width, fps()]), ['本編 のコピー', 640, 30]); await p.key('Ctrl+Y');
    // 保存・開き直し
    await p.click(await tab(p, '縦 <版>')); const j = await p.ev(() => projectJson()); await reopen(p); R.eq('開き直すと、見ていたタイムラインから続く', [await p.ev(() => projectJson() === arguments[0]).catch(() => null), (await state(p)).name], [null, '縦 <版>']); R.eq('中身が同じ', JSON.parse(await p.ev(() => projectJson())), JSON.parse(j));
    // 書き出し
    const ex = async () => p.ev(async () => { showExport(); const name = $('#exName').value, tx = $('#dlg').textContent; dlg.close(); const f = await T.export({ name }), [c] = await T.frames(f, [.5]); return { name: f.name, w: c.width, h: c.height, blue: c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[2] > 200, n: T.read(c).n, tx: tx.includes('縦 <版>') }; });
    R.eq('開いているものを書き出す', await ex(), { name: '作品 縦 _版_.mp4', w: 1080, h: 1920, blue: true, n: (await ex()).n, tx: true });
    await p.click(await tab(p, '本編')); const e2 = await ex(); R.eq('切り替えて書き出す', [e2.w, e2.n], [640, 15]);
    // 素材・写真の色・フォントは全体で共有
    R.is('ほかのタイムラインで使っている素材は外せない', await p.ev(() => usedMedia().size === 2));
    await p.ev(() => { PROJ.luts = [{ id: 'l', name: 'x', file: 'f' }]; eachSeq(() => { for (const c of S.project.clips) if (!isAudioClip(c)) { ensureMotion(c); c.filters.lut = 'l'; } }); removeLut('l'); }); R.eq('写真の色を外すと、すべてのタイムラインから外れる', await p.ev(() => everyClip().filter(c => c.filters?.lut).length), 0);
    await p.key('Ctrl+Z'); R.eq('その取り消しも、すべてに効く', await p.ev(() => everyClip().filter(c => c.filters?.lut === 'l').length), 3);
    // 素材ごと保存・壊れたデータ
    await p.ev(async () => { await saveBundle(); await openProjectFile(__made.at(-1)); }); R.eq('素材ごと保存しても残る', await p.ev(() => [seqIds().length, seqData(seqIds()[1]).clips.length, S.project.clips.length]), [2, 1, 3]);
    R.is('壊れたタイムラインがあっても開く', await p.ev(async () => { const d = JSON.parse(projectJson()); d.seqs.push(null, { id: 'x' }, { id: 'y', data: { clips: 1 } }, { ...d.seqs[1] }); d.seq = 'zzz'; await loadProjectData(d, uid(), 1, true); return seqIds().length === 2 && !!S.project.clips.length && curSeq() === 'zzz'; }), await p.ev(() => JSON.stringify([seqIds(), curSeq()])));
    await p.ev(async s => { await loadProjectData(JSON.parse(s), uid(), 1, true); }, old); R.eq('1 つだけの作品は、開いても形が変わらない', await p.ev(() => projectJson()), old);
  },
};
