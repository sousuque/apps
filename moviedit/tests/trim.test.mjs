// 時刻の変換、ロール編集、スライド編集
import { ready, spot } from './lib.mjs';
const list = p => p.ev(() => clipsOn('v1').map(c => [c.start, clipEnd(c), c.in, c.out].map(v => Math.round(v * 1000) / 1000)));
const audio = p => p.ev(() => clipsOn('a1').map(c => [c.start, clipEnd(c), c.in, c.out].map(v => Math.round(v * 1000) / 1000)));
const setup = p => p.ev(async () => {
  await T.fresh(); const ids = []; for (const [n, h] of [['a', 0], ['b', 120], ['c', 240]]) ids.push(await T.add(await T.video({ name: n, hue: h, sec: 6 })));
  for (const id of ids) { addClip(id, null); for (const c of selClips()) { c.in = 2; c.out = 4; } afterEdit(); }
  let t = 0; for (const c of clipsOn('v1')) { for (const x of [c, ...partners(c)]) x.start = t; t += 2; } H.undo.length = 0; afterEdit(); zoomFit(); S.snap = false;
});
export default {
  async 時刻の変換(R, open) {
    const p = await ready(open);
    const r = await p.ev(() => {
      const out = [], c = { start: 3, in: 1, out: 9, speed: 1 };
      for (const e of ['smooth', 'linear', 'hold', 'mix']) {
        c.ramp = [{ s: 2, v: 1, e: e === 'mix' ? 'linear' : e }, { s: 4, v: 4, e: e === 'mix' ? 'hold' : e }, { s: 6, v: .25, e: e === 'mix' ? 'smooth' : e }, { s: 7, v: 2, e }];
        // 速さを細かく足し合わせたものと比べる
        const D = clipDur(c), n = 200000, dt = D / n; let s = c.in, worst = 0, back = 0, mono = true;
        for (let i = 0; i < n; i++) { const t = c.start + i * dt; s += rateAt(c, t + dt / 2) * dt; if (i % 997 === 0) { const u = srcAt(c, t + dt); worst = Math.max(worst, Math.abs(u - s)); back = Math.max(back, Math.abs(localOf(c, u) - t - dt)); } }
        for (let i = 1, q0 = c.in; i <= 500; i++) { const u = srcAt(c, c.start + D * i / 500); if (u <= q0) mono = false; q0 = u; }
        out.push([e, worst, back, Math.abs(srcAt(c, clipEnd(c)) - 9), mono]);
      }
      return out;
    });
    for (const [e, worst, back, end, mono] of r) { R.is(`${e}：積分と合う`, worst < 2e-4, worst); R.is(`${e}：行って戻ると同じ`, back < 1e-7 && end < 1e-7 && mono, [back, end, mono]); }
    R.is('分けても、つないだ長さは変わらない', await p.ev(() => { const c = { start: 0, in: 1, out: 9, ramp: [{ s: 2, v: 1, e: 'smooth' }, { s: 5, v: 6, e: 'linear' }, { s: 6, v: .3 }] }, m = 4.3; return Math.abs(clipDur({ ...c, out: m }) + clipDur({ ...c, in: m }) - clipDur(c)) < 1e-9; }));
    R.eq('一定の速さは、今までの式と同じ', await p.ev(() => { const c = { start: 1.5, in: .7, out: 5.3, speed: 1.7 }; return [clipDur(c) === (5.3 - .7) / 1.7, srcAt(c, 2.1) === .7 + (2.1 - 1.5) * 1.7, localOf(c, 2) === 1.5 + (2 - .7) / 1.7]; }), [true, true, true]);
    R.is('壊れた点があっても止まらない', await p.ev(() => { const c = { start: 0, in: 0, out: 4, ramp: [{ s: 3, v: 'x' }, { s: 1, v: 99 }, { s: 1, v: 2 }, { s: null, v: -1 }] }; return clipDur(c) > 0 && isFinite(clipDur(c)); }));
  },

  async ロール編集(R, open) {
    const p = await ready(open); await setup(p);
    const pps = await p.ev(() => S.pps);
    R.eq('はじめ', await list(p), [[0, 2, 2, 4], [2, 4, 2, 4], [4, 6, 2, 4]]);
    await p.key('N'); R.is('N でローリングツール', await p.ev(() => S.tool === 'roll' && $('[data-tool="roll"]').getAttribute('aria-pressed') === 'true'));
    const e = await spot(p, 'v1', 2);
    await p.drag([e[0] - 4, e[1]], [e[0] - 4 + pps, e[1]], { hold: async () => { await p.until(() => !stillBusy); await p.shot('roll'); R.near('2 つのコマが並ぶ（前の終わり・次の始まり）', await p.ev(() => [T.read(cv, [0, .25, .5, .5]).n, T.read(cv, [.5, .25, .5, .5]).n]), [149, 90], 1); } });
    R.eq('境目だけが動く', await list(p), [[0, 3, 2, 5], [3, 4, 3, 4], [4, 6, 2, 4]]); R.eq('リンクした音声も一緒に', await audio(p), [[0, 3, 2, 5], [3, 4, 3, 4], [4, 6, 2, 4]]);
    R.eq('絵も動く', await p.ev(async () => [(await T.at(2.5)).n, (await T.at(3)).n]), [135, 90]); R.eq('履歴の名前', await p.ev(() => H.undo.map(x => x.label)), ['ロール編集']);
    await p.key('Ctrl+Z');
    await p.drag([e[0] + 4, e[1]], [e[0] + 4 + pps * 9, e[1]]); R.eq('後ろのクリップは 1 フレーム残る', (await list(p))[1].slice(0, 2), [3.967, 4]); await p.key('Ctrl+Z');
    await p.drag([e[0] + 4, e[1]], [e[0] + 4 - pps * 9, e[1]]); R.eq('前のクリップも 1 フレーム残る', (await list(p))[0], [0, .033, 2, 2.033]); await p.key('Ctrl+Z');
    await p.ev(() => { for (const c of [...clipsOn('v1'), ...clipsOn('a1')]) if (c.start === 0) { c.in = 3.5; c.out = 5.5; } afterEdit(); }); await p.drag([e[0] + 4, e[1]], [e[0] + 4 + pps, e[1]]); R.eq('素材の終わりで止まる', (await list(p)).slice(0, 2).map(c => c[1]), [2.5, 4]); await p.key('Ctrl+Z'); await p.ev(() => { for (const c of [...clipsOn('v1'), ...clipsOn('a1')]) if (c.start === 0) { c.in = 2; c.out = 4; } afterEdit(); });
    await p.drag([e[0] - 4, e[1]], [e[0] - 4 + pps / 2, e[1]], { mods: 1 }); R.eq('Alt で映像だけ', [(await list(p))[0][1], (await audio(p))[0][1]], [2.5, 2]); await p.key('Ctrl+Z');
    // トランジションは境目に付いたまま
    await p.ev(() => { const [a, b] = clipsOn('v1'); edit('t', () => putTransition('v1', a, b, 'crossfade', 1)); }); await p.drag([e[0] - 60, e[1] + 14], [e[0] - 60 + pps / 2, e[1] + 14]);
    R.eq('トランジションも動く', await p.ev(() => { const tr = S.project.transitions.find(t => t.trackId === 'v1'), r = trRegion(tr); return [S.project.transitions.length, r.cut, tr.duration]; }), [2, 2.5, 1]);
    // となりがなければトリミング。吸い付き
    await p.ev(() => { S.snap = true; S.project.markers = [{ id: 'm', time: 5, name: '', color: '#fff' }]; afterEdit(); }); const z = await spot(p, 'v1', 6);
    await p.drag([z[0] - 4, z[1]], [z[0] - 4 - pps + 5, z[1]]); R.eq('最後の端はトリミングになり、マーカーに吸い付く', (await list(p))[2], [4, 5, 2, 3]);
  },

  async スライド編集(R, open) {
    const p = await ready(open); await setup(p);
    const pps = await p.ev(() => S.pps), m = await spot(p, 'v1', 3);
    await p.key('U');
    await p.drag(m, [m[0] + pps * .5, m[1]], { hold: async () => { await p.until(() => !stillBusy); await p.shot('slide'); } });
    R.eq('中身はそのままで、前後が伸び縮みする', await list(p), [[0, 2.5, 2, 4.5], [2.5, 4.5, 2, 4], [4.5, 6, 2.5, 4]]); R.eq('リンクした音声も', await audio(p), [[0, 2.5, 2, 4.5], [2.5, 4.5, 2, 4], [4.5, 6, 2.5, 4]]);
    R.eq('履歴の名前', await p.ev(() => H.undo.at(-1).label), 'スライド編集'); await p.key('Ctrl+Z'); R.eq('取り消し', await list(p), [[0, 2, 2, 4], [2, 4, 2, 4], [4, 6, 2, 4]]);
    await p.drag(m, [m[0] - pps * 5, m[1]]); R.eq('前は 1 フレーム残る', (await list(p)).map(c => c.slice(0, 2)), [[0, .033], [.033, 2.033], [2.033, 6]]); await p.key('Ctrl+Z');
    // となりとの間が空いているとき
    await p.ev(() => { for (const c of [...clipsOn('v1'), ...clipsOn('a1')]) if (c.start === 4) c.start = 5; afterEdit(); });
    await p.drag(m, [m[0] + pps * 3, m[1]]); R.eq('空いている側は、次のクリップの手前まで', await list(p), [[0, 3, 2, 5], [3, 5, 2, 4], [5, 7, 2, 4]]); await p.key('Ctrl+Z');
    // 速さの違うクリップ
    await p.ev(() => { for (const c of [...clipsOn('v1'), ...clipsOn('a1')]) if (c.start === 0) { c.speed = 2; c.in = 0; c.out = 4; } afterEdit(); });
    await p.drag(m, [m[0] + pps * .5, m[1]]); R.eq('2 倍速のクリップは、素材を 2 倍使って伸びる', (await list(p)).slice(0, 2), [[0, 2.5, 0, 5], [2.5, 4.5, 2, 4]]);
    // 図形のクリップどうし
    await p.ev(() => { edit('t', () => { S.project.clips = []; for (let i = 0; i < 3; i++) { const c = makeGenClip('color', { color: ['#f00', '#0f0', '#00f'][i] }, 'v1', i * 2); c.out = 2; S.project.clips.push(c); } }); });
    await p.drag(m, [m[0] + pps, m[1]]); R.eq('カラークリップでも', await p.ev(() => clipsOn('v1').map(c => [c.start, clipEnd(c)])), [[0, 3], [3, 5], [5, 6]]); await p.key('Escape'); await p.key('V');
    // ロックしたトラック
    await p.ev(() => { track('v1').locked = true; setTool('slide'); }); const l0 = await list(p); await p.drag(m, [m[0] + pps, m[1]]); R.eq('ロック中は動かない', await list(p), l0);
  },
};
