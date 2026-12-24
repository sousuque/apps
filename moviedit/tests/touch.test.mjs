// 指の操作（ブラウザに指の出来事を送って確かめる。本物のタッチ画面では確かめていない）
import { ready, wait } from './lib.mjs';
const setup = async () => {
  await T.fresh(); const v = await T.add(await T.video({ name: 'a', sec: 4 })), w = await T.add(await T.video({ name: 'b', sec: 4, hue: 120 })); await T.add(await T.image('#8a6', 'pic'));
  addClip(v, 1, 'v1'); addClip(w, 7, 'v1'); S.sel.clear(); S.pps = 90; renderTimeline(); sc.scrollLeft = 0; await T.still(2);
  T.v = i => clipsOn('v1')[i]; T.pt = (t, tid = 'v1', dy = 40) => { const r = document.querySelector(`.lane[data-track="${tid}"]`).getBoundingClientRect(); return [t * S.pps - sc.scrollLeft + sc.getBoundingClientRect().left, r.top + dy]; };
  T.sels = () => [...S.sel].map(id => clipById(id)).filter(c => c.trackId === 'v1').map(clipLabel).sort().join();
};
const go = async (open, size) => { const p = await ready(open, '/moviedit/', size); await p.touchOn(); await p.ev(setup); return p; };
export default {
  async タイムラインを指で(R, open) {
    const p = await go(open), pt = (...a) => p.ev((...a) => T.pt(...a), ...a), starts = () => p.ev(() => clipsOn('v1').map(c => +c.start.toFixed(2)).join());
    // なぞる・タップ
    await p.slide(await pt(4), (await pt(4)).map((v, i) => v - (i ? 0 : 260))); await wait(300); const s = await p.ev(() => [sc.scrollLeft, S.sel.size]); R.is('クリップの上をなぞると、選ばずに、スクロールする', s[0] > 120 && s[1] === 0, s); R.eq('クリップは動かない', await starts(), '1,7'); await p.ev(() => { sc.scrollLeft = 0; });
    await p.tap(await pt(3)); R.eq('タップで選ぶ', await p.ev(() => T.sels()), 'a.mp4'); R.is('選んだものの端に、つまみが出る', await p.ev(() => document.body.classList.contains('touch') && getComputedStyle(document.querySelector('.clip.sel'), '::after').borderLeftWidth === '5px')); await p.shot('touch');
    // 選んだクリップは、そのままドラッグできる
    let a = await pt(3); await p.slide(a, [a[0] + 45, a[1]]); R.eq('選んだクリップを、指で動かす', await starts(), '1.5,7'); a = await pt(5.5); await p.slide([a[0] - 15, a[1]], [a[0] - 105, a[1]]); R.near('端の近くをつかむと、長さが変わる', await p.ev(() => clipEnd(T.v(0))), 4.5, .05);
    a = await pt(3); await p.slide(a, [a[0] + 5, a[1]], { steps: 2 }); R.eq('少しのずれでは動かない', await starts(), '1.5,7');
    // 長押し
    a = await pt(8); await p.fingers('touchStart', a); await wait(560); await p.fingers('touchEnd'); await wait(500); R.is('長押しして離すと、選んでメニューが出る', await p.ev(() => $('#ctx').classList.contains('open') && T.sels() === 'b.mp4')); await p.shot('touch-menu');
    await p.tap(await p.ev(() => { const b = [...document.querySelectorAll('#ctx button')].find(x => x.textContent.includes('無効') || x.textContent.includes('有効')), r = b.getBoundingClientRect(); return [r.x + 40, r.y + r.height / 2]; })); R.eq('メニューをタップで選べる', await p.ev(() => [!!T.v(1).disabled, $('#ctx').classList.contains('open')]), [true, false]); await p.ev(() => { undo(); S.sel.clear(); renderSelection(); });
    a = await pt(8); await p.slide(a, [a[0] + 90, a[1]], { hold: 560 }); R.eq('長押ししてから動かすと、選んでいないクリップも動く', await starts(), '1.5,8'); R.eq('そのあとにメニューは出ない', await p.ev(() => $('#ctx').classList.contains('open')), false);
    await p.ev(() => { S.sel.clear(); renderSelection(); }); a = await pt(.5, 'v1', 60); await p.slide(a, await pt(9), { hold: 560, at: () => p.shot('touch-marquee') }); R.eq('空いている所を長押ししてから動かすと、囲んで選ぶ', await p.ev(() => T.sels()), 'a.mp4,b.mp4');
    await p.tap(await pt(.5)); R.eq('空いている所のタップで、選択を外す', await p.ev(() => S.sel.size), 0);
    await p.tap('#multiBtn'); await p.tap(await pt(2.5)); await p.tap(await pt(9)); R.eq('「複数」がオンの間は、タップで足す', await p.ev(() => T.sels()), 'a.mp4,b.mp4'); await p.tap(await pt(9)); R.eq('もう一度で外す', await p.ev(() => T.sels()), 'a.mp4'); await p.tap('#multiBtn');
    // 2 本指
    await p.ev(() => { S.sel.clear(); renderSelection(); }); a = await pt(3); const b = await pt(6), t0 = await p.ev(() => S.pps); await p.fingers('touchStart', a, b); await wait(30); for (let i = 1; i <= 8; i++) { await p.fingers('touchMove', [a[0] - 12 * i, a[1]], [b[0] + 15 * i, b[1]]); await wait(30); } await p.fingers('touchEnd'); await wait(100);
    const z = await p.ev((x, y) => [S.pps, xToTime(x), xToTime(y), S.sel.size], a[0] - 96, b[0] + 120); R.is('2 本指を広げると、指の下の時刻のまま拡大する', z[0] / t0 > 1.6 && Math.abs(z[1] - 3) < .08 && Math.abs(z[2] - 6) < .08 && z[3] === 0, [z, t0]); R.eq('クリップは変わらない', await starts(), '1.5,8');
    // レーザーは、タップのときだけ切る
    await p.ev(() => { S.pps = 90; renderTimeline(); sc.scrollLeft = 0; setTool('razor'); }); await p.slide(await pt(4), (await pt(4)).map((v, i) => v - (i ? 0 : 150))); await wait(200); R.eq('レーザーでも、なぞるだけでは切らない', await p.ev(() => clipsOn('v1').length), 2); await p.ev(() => { sc.scrollLeft = 0; }); await p.tap(await pt(3)); R.eq('タップで切る', await starts(), '1.5,3,8'); await p.ev(() => { undo(); setTool('select'); });
    // 目盛り・見出し
    const ru = await p.box('#ruler'); await p.slide([ru.x + 90, ru.y + 15], [ru.x + 360, ru.y + 15]); R.near('目盛りをなぞると、再生ヘッドが動く', await p.ev(() => S.t), 4, .06);
    await p.ev(() => { for (let i = 0; i < 4; i++) addTrack('video'); renderTimeline(); sc.scrollTop = 0; }); const hd = await p.center('.tl-th .nm'); await p.slide(hd, [hd[0], hd[1] - 90]); R.is('見出しをなぞると、縦にスクロールする', await p.ev(() => sc.scrollTop > 60 && headsEl.scrollTop === sc.scrollTop)); await p.fingers('touchStart', hd); await wait(560); await p.fingers('touchEnd'); await wait(200); R.is('見出しの長押しで、トラックのメニューが出る', await p.ev(() => $('#ctx').classList.contains('open') && $('#ctx').textContent.includes('トラックを削除')));
  },

  async 素材とプレビューを指で(R, open) {
    const p = await go(open), pt = (...a) => p.ev((...a) => T.pt(...a), ...a), card = await p.ev(() => S.project.media.find(m => m.name === 'pic.png').id), sel = `#binGrid .card[data-id="${card}"]`;
    await p.slide(sel, await pt(5.5), { hold: 560, at: () => p.shot('touch-dnd') }); R.is('素材を長押ししてタイムラインへ運ぶと、そこに置く', await p.ev(() => clipsOn('v1').some(c => clipLabel(c) === 'pic.png' && Math.abs(c.start - 5.5) < .6)), await p.ev(() => clipsOn('v1').map(c => [clipLabel(c), c.start]))); R.is('運び終わると、しるしが消える', await p.ev(() => !document.querySelector('.tghost,.held') && getComputedStyle($('#ghost')).display === 'none'));
    await p.fingers('touchStart', await p.center(sel)); await wait(560); await p.fingers('touchEnd'); await wait(500); R.is('素材の長押しで、メニューが出る', await p.ev(() => $('#ctx').classList.contains('open') && $('#ctx').textContent.includes('ソースモニター'))); await p.ev(() => closeCtx());
    const n = await p.ev(() => S.project.clips.length); await p.slide(sel, await pt(5.5)); R.eq('長押しせずに動かしても、置かない', await p.ev(() => S.project.clips.length), n);
    await p.tap('[data-tab="text"]'); const g = await p.center('[data-gen="text:title"]'); await p.tap(g); await p.tap(g); await wait(200); R.eq('2 回のタップで、テキストを足す', await p.ev(() => S.project.clips.filter(c => c.kind === 'text').length), 1);
    // プレビュー
    const box = () => p.ev(() => { const b = pvBoxes.find(x => x.id === S.project.clips.find(c => c.kind === 'text').id), { r, k } = pvScale(); return [r.left + b.x * k, r.top + b.y * k, b.w * k, b.h * k]; }), tf = () => p.ev(() => { const c = S.project.clips.find(c => c.kind === 'text'), t = evalTf(c, S.t); return [t.x, t.y, t.scale]; });
    await p.ev(async () => { const c = S.project.clips.find(c => c.kind === 'text'); S.sel = new Set([c.id]); renderSelection(); await T.still(c.start + 1); }); let b = await box(); const t0 = await tf(); await p.tap([b[0] + b[2] / 2 + 3, b[1] + b[3] / 2]); R.eq('タップでは動かない', await tf(), t0);
    await p.slide([b[0] + b[2] / 2, b[1] + b[3] / 2], [b[0] + b[2] / 2 + 60, b[1] + b[3] / 2 + 30]); const t1 = await tf(); R.is('指で動かす', t1[0] > t0[0] + 20 && t1[1] > t0[1] + 8, [t0, t1]); b = await box(); await p.slide([b[0] + b[2] + 12, b[1] + b[3] + 12], [b[0] + b[2] + 62, b[1] + b[3] + 42]); R.is('四隅の近くをつかんで、大きさを変える', (await tf())[2] > t1[2] * 1.15, await tf());
    // カーブの点は、少し離れた所からでもつかめる
    await p.ev(() => { const c = clipsOn('v1')[0]; c.grade = { curve: { m: [[0, 0], [.5, .5], [1, 1]] } }; S.sel = new Set([c.id]); renderSelection(); renderInspector(); }); const cb = await p.box('#curveCv'), cp = [cb.x + 8 + (cb.w - 16) / 2 + 11, cb.y + cb.h / 2 + 11]; await p.slide(cp, [cp[0], cp[1] - 40]); const cur = await p.ev(() => clipsOn('v1')[0].grade.curve.m); R.is('カーブの点を、指でつかめる', cur.length === 3 && cur[1][1] > .6, cur);
    // マウスは今までどおり
    const c1 = await pt(2); await p.ev(() => { S.sel.clear(); renderSelection(); }); await p.drag(c1, [c1[0] - 45, c1[1]]); R.near('マウスでは、選んでいないクリップもすぐに動く', await p.ev(() => clipsOn('v1')[0].start), .5, .05);
  },

  async 狭い画面(R, open) {
    for (const [name, width, height] of [['縦のスマートフォン', 390, 844], ['横のスマートフォン', 844, 390], ['縦のタブレット', 820, 1180], ['横のタブレット', 1180, 820]]) {
      const p = await go(open, { width, height, mobile: true }); const fit = await p.ev(() => { const vis = e => { const b = e.getBoundingClientRect(); return getComputedStyle(e).visibility === 'visible' && b.width > 0 && b.height > 0; }, out = [...document.querySelectorAll('#exportBtn,#playBtn,#pv,#panes button,#menuBtn,[data-tool=select],#tcCur,#pvWrap .tbtns .ib')].filter(vis).filter(e => { const b = e.getBoundingClientRect(); return b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1; }).map(e => e.id || e.outerHTML.slice(0, 60)), a = $('#pPreview').getBoundingClientRect(), t = $('#pTimeline').getBoundingClientRect(); return { out, wide: document.documentElement.scrollWidth > innerWidth, pv: $('#pv').getBoundingClientRect().width, sc: [sc.clientWidth, sc.clientHeight], over: a.right > t.left + 1 && a.left < t.right - 1 && a.bottom > t.top + 1 && a.top < t.bottom - 1 }; });
      R.is(name + '：大事なボタンが画面に収まり、重ならない', !fit.out.length && !fit.wide && !fit.over && fit.pv > 150 && fit.sc[0] > 200 && fit.sc[1] > 90, fit); await p.shot('narrow-' + width);
      if (width === 390) {
        await p.tap('[data-pane-to="media"]'); R.eq('素材に切り替える', await p.ev(() => [getComputedStyle($('#pMedia')).visibility, getComputedStyle($('#pTimeline')).visibility]), ['visible', 'hidden']); await p.shot('narrow-media');
        const id = await p.ev(() => S.project.media.find(m => m.name === 'pic.png').id), a = await p.center(`#binGrid .card[data-id="${id}"]`), tab = await p.center('[data-pane-to="timeline"]'); await p.slide(a, tab, { hold: 560, end: false }); await wait(150); const to = await p.ev(() => T.pt(.5)); for (let i = 1; i <= 5; i++) { await p.fingers('touchMove', [tab[0] + (to[0] - tab[0]) * i / 5, tab[1] + (to[1] - tab[1]) * i / 5]); await wait(30); } await p.shot('narrow-dnd'); await p.fingers('touchEnd'); await wait(200); R.is('素材をつかんだまま見出しへ運ぶと、タイムラインに切り替わり、置ける', await p.ev(() => document.body.dataset.pane === 'timeline' && clipsOn('v1').some(c => clipLabel(c) === 'pic.png')));
        await p.ev(() => { S.sel = new Set([clipsOn('v1').at(-1).id]); renderSelection(); renderInspector(); }); await p.tap('[data-pane-to="insp"]'); await p.shot('narrow-insp'); R.is('インスペクターが、横にはみ出さない', await p.ev(() => { const e = $('#insp') || $('#pInspector'); return e.scrollWidth <= e.clientWidth + 1; }));
        await p.tap('#menuBtn'); await p.tap('#menus .menu:nth-child(2)>button'); await wait(150); await p.shot('narrow-menu'); R.is('メニューが開く', await p.ev(() => document.querySelectorAll('.menu.open').length === 1 && document.querySelector('.menu.open .dd button').getBoundingClientRect().height >= 36)); await p.tap('#menus .menu:nth-child(1)>button'); await wait(150); R.eq('別の見出しに切り替わる', await p.ev(() => [...document.querySelectorAll('.menu')].findIndex(m => m.classList.contains('open'))), 0);
        await p.tap(await p.ev(() => { const b = [...document.querySelectorAll('.menu.open .dd button')].find(x => x.textContent.startsWith('書き出し')), r = b.getBoundingClientRect(); b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [q.x + 30, q.y + q.height / 2]; })); await wait(200); R.is('メニューから選ぶと閉じて、書き出しの画面が収まる', await p.ev(() => !document.body.classList.contains('menuopen') && dlg.open && dlg.getBoundingClientRect().right <= innerWidth && dlg.scrollWidth <= dlg.clientWidth + 1), await p.ev(() => [dlg.open, dlg.scrollWidth, dlg.clientWidth])); await p.shot('narrow-export');
      }
      await p.close();
    }
  },
};
