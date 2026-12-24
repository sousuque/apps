// ソースモニター
import { ready, reopen, spot, menu } from './lib.mjs';
const card = (p, name) => p.ev(n => `#binGrid .card[data-id="${S.project.media.find(m => m.name.startsWith(n)).id}"]`, name);
const v1 = (p, tid = 'v1') => p.ev(tid => clipsOn(tid).map(c => [c.name[0], ...[c.start, clipEnd(c), c.in, c.out].map(v => Math.round(v * 1000) / 1000)]), tid);
const src = p => p.ev(async () => { for (let i = 0; i < 300 && srcBusy; i++) await __wait(10); return T.read(srcCv).n; });
export default {
  async ソースモニター(R, open) {
    const p = await ready(open);
    await p.ev(async () => {
      await T.fresh(); await T.add(await T.video({ name: 'a', hue: 0, sec: 6 })); await T.add(await T.video({ name: 'b', hue: 120, sec: 4, sound: false })); await T.add(T.wav(T.clicks(4), 'c')); await T.add(await T.image('#00f', 'd'));
      const m = S.project.media[0]; addClip(m.id, 0); addClip(m.id, null); H.undo.length = 0; zoomFit(); seekTo(3);
    });
    await p.click('[data-mon="source"]'); R.is('はじめは案内が出る', await p.ev(() => !$('#srcEmpty').hidden && $('#srcCv').hidden)); await p.shot('source-empty');
    await p.dbl(await card(p, 'a'));
    R.eq('ダブルクリックで開く（タイムラインには置かない）', await p.ev(() => [SM.on, !$('#srcWrap').hidden, $('#pvWrap').hidden, $('#srcName').textContent, S.project.clips.length]), [true, true, true, 'a.mp4', 4]);
    // キーは素材に効く
    for (let i = 0; i < 3; i++) await p.key('Right'); R.eq('→ で素材を 1 フレームずつ', [await src(p), await p.ev(() => S.t)], [3, 3]);
    await p.key('Shift+Right'); R.eq('Shift+→ で 5 フレーム', await src(p), 8);
    await p.ev(() => srcSeek(1)); await p.key('I'); await p.ev(() => srcSeek(2.5)); await p.key('O');
    R.eq('I・O で範囲を付ける', await p.ev(() => [S.project.media[0].mark, S.project.inPoint, $('#srcDur').textContent, $('#binGrid .mt span').textContent]), [{ in: 1, out: 2.5 }, null, '00:00:01:15', '動画 · 0:02 / 0:06']);
    await p.shot('source');
    await p.key('Shift+I'); R.eq('イン点へ移動', await src(p), 30);
    // 挿入と上書き（再生ヘッドは 3 秒）
    await p.key(','); R.eq('挿入：後ろがずれる', await v1(p), [['a', 0, 3, 0, 3], ['a', 3, 4.5, 1, 2.5], ['a', 4.5, 7.5, 3, 6], ['a', 7.5, 13.5, 0, 6]]);
    R.eq('音声も同じように', await v1(p, 'a1'), await v1(p)); R.is('映像と音声がリンクする', await p.ev(() => partners(clipsOn('v1')[1])[0]?.trackId === 'a1'));
    R.eq('再生ヘッドは入れたクリップの終わりへ。ソースモニターのまま', await p.ev(() => [S.t, SM.on, H.undo.at(-1).label]), [4.5, true, '挿入']);
    await p.key('Ctrl+Z'); await p.ev(() => seekTo(3)); await p.key('.'); R.eq('上書き', await v1(p), [['a', 0, 3, 0, 3], ['a', 3, 4.5, 1, 2.5], ['a', 4.5, 6, 4.5, 6], ['a', 6, 12, 0, 6]]); await p.key('Ctrl+Z');
    // 置くトラック・3 点編集
    const v2 = await p.ev(() => { const t = addTrack('video'); renderTimeline(); return t.id; });
    await p.ev(v => { $('#srcV').value = v; $('#srcV').onchange({ target: $('#srcV') }); $('#srcA').value = ''; $('#srcA').onchange({ target: $('#srcA') }); }, v2);
    await p.ev(() => { S.project.inPoint = 5; S.project.outPoint = 6; }); await p.key('.');
    R.eq('選んだトラックに映像だけ。イン点からアウト点の長さまで', [await v1(p, v2), await p.ev(() => [clipsOn('a1').length, S.project.inPoint, S.project.outPoint])], [[['a', 5, 6, 1, 2]], [2, null, null]]);
    await p.key('Ctrl+Z'); await p.ev(() => { S.project.outPoint = 4; }); await p.key('.'); R.eq('アウト点だけなら、そこで終わる', await v1(p, v2), [['a', 2.5, 4, 1, 2.5]]); await p.key('Ctrl+Z');
    // 再生：絵と時計・音・終わり
    await p.ev(() => srcSeek(0)); await p.key('Space');
    const got = await p.ev(async () => { const o = [], buf = new Float32Array(1024); let pk = 0; const id = setInterval(() => { meters[0].getFloatTimeDomainData(buf); for (const v of buf) pk = Math.max(pk, Math.abs(v)); }, 8); for (let i = 0; i < 14; i++) { await __wait(120); o.push([SM.t, T.read(srcCv).n]); } clearInterval(id); return { o, pk, node: !!srcNode, prog: P.playing }; });
    R.is('再生中のコマが時計と合う', got.o.filter(g => g[0] > .4).filter(g => Math.abs(g[1] - g[0] * 30) <= 4).length >= got.o.filter(g => g[0] > .4).length * .8, got.o); R.is('音も鳴る', got.node && got.pk > .05 && !got.prog, got.pk);
    await p.key('Space'); R.is('Space で止まる', await p.ev(() => !SM.playing && !srcNode));
    await p.key('L'); await p.key('L'); await p.until(() => SM.playing && SM.t > 2); R.eq('L を 2 回で 2 倍速', await p.ev(() => SM.rate), 2); await p.key('K');
    await p.ev(() => SRC_ACTS.playInOut()); await p.until(() => !SM.playing); R.near('インからアウトへ再生', await p.ev(() => SM.t), 2.5, .04);
    // 帯のドラッグ
    const b = await p.box('#srcBar'), X = t => b.x + 12 + t / 6 * (b.w - 24);
    await p.drag([X(1), b.y + 12], [X(2), b.y + 12]); R.near('イン点の端をドラッグ', await p.ev(() => S.project.media[0].mark.in), 2, .06); await p.drag([X(4), b.y + 12], [X(5), b.y + 12]); R.near('ほかの所は時間の移動', await p.ev(() => [SM.t, S.project.media[0].mark.out]), [5, 2.5], .06);
    // タイムラインに触るとプログラムに戻る
    await p.click(...await spot(p, 'v1', 1)); R.is('タイムラインに触ると、その絵に戻る', await p.ev(() => !SM.on && !$('#pvWrap').hidden && cv.getBoundingClientRect().width > 300));
    await p.key('Right'); R.is('キーはタイムラインに効く', await p.ev(() => S.t !== 4)); await p.ev(() => seekTo(8)); await p.key('F'); R.eq('マッチフレーム', [await p.ev(() => [SM.on, SM.id === S.project.media[0].id]), await src(p)], [[true, true], 60]);
    await p.key('Shift+4'); const off = await p.ev(() => !SM.on); await p.key('Shift+2'); R.is('Shift+4・Shift+2 で切り替え', off && await p.ev(() => SM.on));
    // ドラッグで置く
    await p.ev(() => { edit('t', () => { S.project.clips = []; }); S.project.media[0].mark = { in: 1, out: 2 }; zoomFit(); }); await p.dnd('#srcCv', await p.ev(() => { const l = laneEl('v1').getBoundingClientRect(); return [l.left + 1, l.top + 30]; }));
    R.eq('ソースモニターからドラッグ', await v1(p), [['a', 0, 1, 1, 2]]); await p.ev(() => showMonitor('program')); await menu(p, await card(p, 'a'), 'タイムラインに追加'); R.eq('素材ビンから置くときも、付けた範囲', await v1(p), [['a', 0, 1, 1, 2], ['a', 1, 2, 1, 2]]);
    // 音声・画像・音のない動画
    await p.dbl(await card(p, 'c')); await p.shot('source-audio'); R.eq('音声は音声トラックだけ', await p.ev(() => [$('#srcV').disabled, $('#srcA').disabled]), [true, false]);
    await p.dbl(await card(p, 'b')); R.eq('音のない動画は映像トラックだけ', await p.ev(() => [$('#srcV').disabled, $('#srcA').disabled]), [false, true]);
    await p.dbl(await card(p, 'd')); await p.key('I'); await p.ev(() => { SM.v = SM.a = 'auto'; seekTo(5); }); await p.key('.'); R.eq('画像は 5 秒', (await v1(p)).at(-1), ['d', 5, 10, 0, 5]);
    // 保存・小さい画質・素材を外す
    await reopen(p); R.eq('範囲は保存される', await p.ev(() => S.project.media[0].mark), { in: 1, out: 2 });
    await p.dbl(await card(p, 'a')); await p.ev(() => setQuality(.25)); R.eq('画質を下げても同じコマ', [await src(p), await p.ev(() => srcCv.width)], [30, 80]); await p.ev(() => setQuality(1));
    await p.key('Ctrl+Shift+X'); R.is('範囲を消す', await p.ev(() => !('mark' in S.project.media[0])));
    await p.dbl(await card(p, 'c')); await p.ev(() => detachMedia([SM.id])); R.is('開いている素材を外すと閉じる', await p.ev(() => !SM.on && SM.id === null));
    await p.ev(() => { theme = 'dark'; applyTheme(); openSource(S.project.media[0].id); }); await src(p); await p.shot('source-dark'); await p.ev(() => { theme = 'auto'; applyTheme(); });
  },
};
