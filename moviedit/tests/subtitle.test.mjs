// 字幕 1 つごとの書式
import { ready, reopen, spot } from './lib.mjs';
export default {
  async 字幕ごとの書式(R, open) {
    const p = await ready(open);
    const tid = await p.ev(async () => {
      await T.fresh(); S.project.settings.background = '#202020'; renderInspector();
      await importSubtitles(new File(['1\n00:00:00,000 --> 00:00:02,000\nひとつめ\n\n2\n00:00:02,000 --> 00:00:04,000\nふたつめ\n\n3\n00:00:04,000 --> 00:00:06,000\nみっつめ\n'], 'a.srt'));
      zoomFit(); layout.rw = 340; applyLayout();
      // 字幕の文字のうち、決まった色の画素を数える
      T.count = async (t, [r, g, b]) => { const c = await T.still(t), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, y = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) < 24 && Math.abs(d[i + 1] - g) < 24 && Math.abs(d[i + 2] - b) < 24) { n++; y += Math.floor(i / 4 / c.width); } return { n, y: n ? Math.round(y / n) : 0 }; };
      return tracksOf('subtitle')[0].id;
    });
    const W = [255, 255, 255], red = [255, 0, 0];
    const w0 = await p.ev(c => T.count(1, c), W);
    R.is('はじめは 3 つとも白', w0.n > 100 && (await p.ev(c => T.count(3, c), W)).n > 100);
    await p.click(...await spot(p, tid, 3, .3));
    await p.click('[data-subscope="clip"]');
    await p.ev(() => { const i = $('[data-target="over"] [data-k="color"]'); i.value = '#ff0000'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.fill('[data-target="over"] [data-k="size"]', 40);
    await p.shot('sub-over');
    R.eq('違うところだけを持つ', await p.ev(() => S.project.clips.map(c => c.text.over || null)), [null, { color: '#ff0000', size: 40 }, null]);
    R.is('その字幕だけが赤くなる', (await p.ev(c => T.count(3, c), red)).n > 100 && (await p.ev(c => T.count(1, c), red)).n === 0);
    R.eq('タイムラインに印が付く', await p.ev(() => $$('.clip.sub').map(e => e.querySelectorAll('.band svg').length)), [1, 2, 1]);
    // トラックの書式を変えると、変えていない項目だけが付いていく
    await p.click('[data-subscope="track"]');
    await p.fill('[data-target="track"] [data-k="size"]', 24); await p.fill('[data-target="track"] [data-k="marginBottom"]', 200);
    R.eq('トラックの書式は、上書きした項目に効かない', await p.ev(() => { const s = subStyle(S.project.clips[1]); return [s.size, s.marginBottom, s.color, subStyle(S.project.clips[0]).size]; }), [40, 200, '#ff0000', 24]);
    R.is('トラックの位置は両方に効く', (await p.ev(c => T.count(3, c), red)).y < w0.y - 60);
    // 取り消し・1 つずつ戻す・まとめて戻す
    await p.click('[data-subscope="clip"]');
    await p.click('[data-target="over"] .rst');
    R.eq('1 つだけ戻す', await p.ev(() => Object.keys(S.project.clips[1].text.over).length), 1);
    await p.key('Ctrl+Z'); R.eq('取り消し', await p.ev(() => S.project.clips[1].text.over), { color: '#ff0000', size: 40 });
    // 分割・複製・コピーで付いていく
    await p.ev(() => seekTo(3)); await p.key('Ctrl+K');
    R.eq('分割した両方に残る', await p.ev(() => S.project.clips.filter(c => c.text.over).length), 2); await p.key('Ctrl+Z');
    await p.ev(() => { copySel(); seekTo(8); paste(); }); R.eq('貼り付けても残る', await p.ev(() => S.project.clips.at(-1).text.over), { color: '#ff0000', size: 40 }); await p.key('Ctrl+Z');
    // 効果だけの貼り付け：違うトラックの字幕へ
    await p.click(...await spot(p, tid, 3, .3)); await p.key('Ctrl+C');
    await p.ev(() => { const t = addTrack('subtitle'); t.subtitleStyle.size = 40; t.subtitleStyle.color = '#00ff00'; const c = makeGenClip('subtitle', { content: 'べつ' }, t.id, 0); S.project.clips.push(c); S.sel = new Set([c.id]); afterEdit(); });
    await p.key('Ctrl+Alt+V'); R.is('「字幕の書式」が選べる', await p.ev(() => !!$('[data-at="sub"]'))); await p.click('#atGo');
    R.eq('見た目が同じになるように、写した先との違いを持つ', await p.ev(() => { const c = S.project.clips.at(-1), s = subStyle(c); return [s.color, s.size, s.marginBottom, 'size' in c.text.over]; }), ['#ff0000', 40, 200, false]);
    // いくつか選んでまとめて変える
    await p.ev(t => { S.sel = new Set(clipsOn(t).slice(0, 2).map(c => c.id)); renderSelection(); renderInspector(); }, tid);
    await p.click('[data-target="over"] [data-k="italic"]');
    R.eq('選んだ字幕すべてに効く', await p.ev(t => clipsOn(t).map(c => c.text.over?.italic || false), tid), [true, true, false]);
    await p.shot('sub-many');
    // 保存・書き出し・知らない名前
    const over = await p.ev(() => JSON.stringify(S.project.clips.map(c => c.text.over || null))); await reopen(p);
    R.eq('開き直しても残る', await p.ev(() => JSON.stringify(S.project.clips.map(c => c.text.over || null))), over);
    R.is('書き出した動画でも赤い', await p.ev(async () => { const f = await T.export(), [c] = await T.frames(f, [3]), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] < 60) n++; return n > 60; }));
    R.is('作品ファイルの知らない名前は使わない', await p.ev(() => { const c = S.project.clips[0]; c.text.over = JSON.parse('{"__proto__.bad":1,"constructor.x":2,"size":30}'); const s = subStyle(c); return s.size === 30 && ({}).bad === undefined; }));
    R.eq('字幕ファイルには文字だけが出る', await p.ev(t => subtitleText(t, 'vtt').includes('ふたつめ'), tid), true);
  },
};
