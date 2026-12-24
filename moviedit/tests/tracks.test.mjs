// トラックの名前・並べ替え・高さ
import { ready, reopen, spot, menu } from './lib.mjs';
const head = (id, sub = '.nm') => `.tl-th[data-track="${id}"] ${sub}`;
export default {
  async 名前と並べ替えと高さ(R, open) {
    const p = await ready(open);
    const [v1, v2, a1, a2] = await p.ev(async () => {
      await T.fresh();
      const v = await T.add(await T.video({ name: 'a', hue: 0, sec: 3 })), r = await T.add(await T.image('#ff0000', 'red')), w = await T.add(T.wav(T.tone(3), 'tone'));
      const v2 = addTrack('video').id, a2 = addTrack('audio').id;
      addClip(v, 0); addClip(r, 0, v2); addClip(w, 0, a2); addGen('subtitle', { content: '字幕' }, null, 0);
      layout.th = 430; applyLayout(); zoomFit();
      return ['v1', v2, 'a1', a2];
    });
    await p.dbl(head(v2, '.nm small'));
    await p.until(() => !!$('.tl-th .nm input')); await p.type('テロップ<b>'); await p.key('Enter');
    R.eq('ダブルクリックで名前を付ける', await p.ev(id => [track(id).name, trackName(track(id)), $(`.tl-th[data-track="${id}"] small`).textContent, H.undo.at(-1).label], v2), ['テロップ<b>', 'V2 テロップ<b>', 'テロップ<b>', 'トラックの名前']);
    await p.dbl(head(v2, '.nm small')); await p.key('Ctrl+A'); await p.type('取り消す'); await p.key('Escape');
    R.eq('Esc でやめる', await p.ev(id => track(id).name, v2), 'テロップ<b>');
    await p.dbl(head(v1, '.nm small')); await p.type('途中'); await p.ev(() => renderTimeline());
    R.eq('入力中に描き直しても、入れた名前が残る', await p.ev(id => [track(id).name, !!$('.tl-th .nm input')], v1), ['途中', false]); await p.key('Ctrl+Z');
    R.is('名前の入力中にショートカットが働かない', await p.ev(() => S.tool === 'select' && S.project.markers.length === 0));
    await p.click(...await spot(p, v2, 1));
    R.is('インスペクターにも名前が出る', await p.ev(() => $('#insp').textContent.includes('V2 テロップ<b>')));

    R.near('上のトラックが前に見える', await p.ev(() => T.px(1, .5, .5)), [255, 0, 0], 2);
    const c1 = await p.center(head(v1)), c2 = await p.center(head(v2));
    await p.drag(c2, [c1[0], c1[1] + 40], { hold: () => p.shot('track-move') });
    R.eq('ドラッグで V2 を下へ', await p.ev(() => vtracks().map(t => t.id)), [v2, v1]);
    R.eq('番号は位置で決まり、名前は付いていく', await p.ev(() => vtracks().map(trackName)), ['V1 テロップ<b>', 'V2']);
    R.is('重なりの順番が変わる', await p.ev(async () => (await T.at(1)).n === 30));
    R.is('リンクはそのまま', await p.ev(() => { const v = clipsOn('v1')[0]; return partners(v).length === 1 && partners(v)[0].trackId === 'a1'; }));
    await p.key('Ctrl+Z');
    R.eq('取り消し', await p.ev(() => vtracks().map(t => t.id)), [v1, v2]);
    await menu(p, head(a1), '下へ移動');
    R.eq('右クリックで音声を下へ', await p.ev(() => tracksOf('audio').map(t => t.id)), [a2, a1]);
    R.is('端では動かせない', await menu(p, head(a1), '下へ移動') === false);
    await p.key('Escape');
    R.near('音は変わらない', await p.ev(async () => { const d = await T.mix(1, 2); return T.rms(d, .1, .4); }), .354, .02);

    const b0 = await p.box(head(v2, '.thr'));
    await p.drag([b0.x + 60, b0.y + 3], [b0.x + 60, b0.y + 73]);
    R.eq('高さを広げる', await p.ev(id => [track(id).h, laneEl(id).getBoundingClientRect().height, headsEl.querySelector(`[data-track="${id}"]`).getBoundingClientRect().height].map(Math.round), v2), [146, 146, 146]);
    const b1 = await p.box(head(a2, '.thr'));
    await p.drag([b1.x + 60, b1.y + 3], [b1.x + 60, b1.y - 80]);
    R.eq('縮める（28 まで）', await p.ev(id => track(id).h, a2), 28);
    await p.shot('track-height');
    R.is('見出しと中身の段がずれない', await p.ev(() => S.project.tracks.every(t => { const a = laneEl(t.id).getBoundingClientRect(), b = headsEl.querySelector(`[data-track="${t.id}"]`).getBoundingClientRect(); return Math.abs(a.top - b.top) < 1 && Math.abs(a.height - b.height) < 1; })));
    await p.key('Ctrl+Z');
    R.eq('取り消しても高さは残る', await p.ev(id => track(id).h, a2), 28);
    await p.key('Ctrl+Y');
    const b2 = await p.box(head(v2, '.thr'));
    await p.dbl(b2.x + 60, b2.y + 3);
    R.eq('ダブルクリックで元の高さ', await p.ev(id => track(id).h ?? null, v2), null);

    const before = await p.ev(() => JSON.stringify(S.project.tracks));
    await reopen(p);
    R.eq('開き直しても残る', await p.ev(() => JSON.stringify(S.project.tracks)), before);
    await p.ev(() => { S.sel = withLinks([clipsOn('v1')[0].id]); copySel(); seekTo(5); paste(); });
    R.eq('貼り付けは元のトラックへ', await p.ev(() => clipsOn('v1').length), 2);
    await p.ev(() => { theme = 'dark'; applyTheme(); }); await p.shot('track-dark'); await p.ev(() => { theme = 'auto'; applyTheme(); });
  },
};
