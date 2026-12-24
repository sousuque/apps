// 操作履歴の一覧
import { ready, spot } from './lib.mjs';
export default {
  async 履歴の一覧(R, open) {
    const p = await ready(open);
    await p.ev(async () => { await T.fresh(); const m = await T.add(await T.image('#ff0000', 'red')); addClip(m, 0); zoomFit(); });
    await p.click('#histBtn');
    const rows = () => p.ev(async () => { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return $$('#hist .hs').map(b => (b.hasAttribute('aria-current') ? '*' : b.classList.contains('next') ? '-' : '') + b.querySelector('span').textContent); });
    R.eq('いまの位置に印', await rows(), ['開いたとき', '*クリップを配置']);
    await p.ev(() => seekTo(2)); await p.key('Ctrl+K'); await p.key('M'); await p.ev(() => seekTo(3)); await p.key('M');
    R.eq('操作のたびに増える', await rows(), ['開いたとき', 'クリップを配置', '編集点を追加', 'マーカーを追加', '*マーカーを追加']);
    const snaps = await p.ev(() => [...H.undo.map(e => e.state), snapState()]);
    await p.shot('history');
    await p.click('[data-hi="1"]');
    R.eq('選んだところまで戻る', [await rows(), await p.ev(() => [S.project.clips.length, S.project.markers.length])], [['開いたとき', '*クリップを配置', '-編集点を追加', '-マーカーを追加', '-マーカーを追加'], [1, 0]]);
    await p.click('[data-hi="3"]'); R.eq('途中まで進める', await p.ev(() => [S.project.clips.length, S.project.markers.length, H.undo.length, H.redo.length]), [2, 1, 3, 1]);
    // どこへ飛んでも、その時の状態と同じ
    for (const i of [0, 4, 2, 1, 3, 0, 4]) R.eq(`${i} 番目の中身`, await p.ev(i => { jumpHistory(i); return snapState(); }, i), snaps[i]);
    await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); await p.key('Ctrl+Y');
    R.eq('キーの取り消しとも合う', (await rows()).findIndex(x => x[0] === '*'), 3);
    await p.click(...await spot(p, 'v1', 1)); await p.key('Delete');
    R.eq('戻してから編集すると、先の操作は消える', await rows(), ['開いたとき', 'クリップを配置', '編集点を追加', 'マーカーを追加', '*消去']);
    await p.ev(() => { for (let i = 0; i < 110; i++) edit('くり返し ' + i, () => { S.project.markers = [{ id: 'x' + i, time: i, name: '', color: '#fff' }]; }); });
    const r = await rows(); R.eq('100 件まで', [r.length, r[0], r.at(-1)], [101, 'これより前の状態', '*くり返し 109']);
    R.is('いまの位置が見える', await p.ev(() => { const a = $('#hist [aria-current]').getBoundingClientRect(), b = $('#hist').getBoundingClientRect(); return a.bottom <= b.bottom + 1 && a.top >= b.top; }));
    await p.click('#histBtn'); R.is('インスペクターに戻る', await p.ev(() => $('#hist').hidden && !$('#insp').hidden && $('#insp').offsetHeight > 0));
    await p.ev(async () => { toggleHistory(true); await newProject(); }); R.eq('新しいプロジェクトでは空', await rows(), ['*開いたとき']);
  },
};
