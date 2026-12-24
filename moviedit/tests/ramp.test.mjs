// 速度ランプ
import { ready, reopen, spot } from './lib.mjs';
const setup = p => p.ev(async () => {
  await T.fresh(); layout.rw = 380; applyLayout(); const a = await T.add(await T.video({ name: 'a', hue: 0, sec: 8, step: .25, off: .25 })), b = await T.add(await T.image('#0000ff', 'b')); addClip(a, 0); addClip(b, null); addClip(b, 3, addTrack('video').id); zoomFit(); S.sel = withLinks([clipsOn('v1')[0].id]); renderSelection(); renderInspector();
  // 決まった式で、t に見えるはずのコマと、鳴るはずの時刻
  T.expect = ts => { const c = clipsOn('v1')[0]; return ts.map(t => Math.floor(srcAt(c, t) * 30 + 1e-6)); };
  T.clicksAt = () => { const c = clipsOn('v1')[0]; return Array.from({ length: 31 }, (_, i) => localOf(c, .25 + i * .25)); };
});
const near = (hits, want, tol) => { const bad = want.filter(w => !hits.some(h => Math.abs(h - w) < tol)); return { bad, extra: hits.filter(h => !want.some(w => Math.abs(h - w) < tol)) }; };
export default {
  async 速度ランプ(R, open) {
    const p = await ready(open); await setup(p);
    R.is('リンクした映像と音声を選ぶと、映像の設定が出る', await p.ev(() => !!$('[data-sec="ramp"]') && !!$('[data-sec="motion"]') && !!$('[data-sec="audio"]')));
    // 形を選ぶ
    await p.click('[data-rp="slowfast"]');
    R.eq('映像と音声の両方に付く', await p.ev(() => { const [v] = clipsOn('v1'), [a] = clipsOn('a1'); return [v.ramp, JSON.stringify(a.ramp) === JSON.stringify(v.ramp), a.audio.pitch, v.speed]; }), [[{ s: 0, v: .5, e: 'smooth' }, { s: 8, v: 2, e: 'smooth' }], true, 'keep', 1]);
    R.near('長さが変わり、後ろがずれる', await p.ev(() => clipsOn('v1').map(c => [c.start, clipEnd(c)]).flat()), [0, 6.4, 6.4, 11.4], .04); R.eq('ほかのトラックは動かない', await p.ev(() => clipsOn(vtracks()[1].id)[0].start), 3);
    await p.shot('ramp');
    const ts = [0, .5, 1.5, 3, 4.2, 5.5, 6.3], ex = await p.ev(ts => T.expect(ts), ts); R.is('だんだん速くなる', ex[1] < 10 && ex[6] - ex[5] > 40, ex);
    R.near('コマが式と合う', await p.ev(async ts => { track(vtracks()[1].id).hidden = true; const o = []; for (const t of ts) o.push((await T.at(t)).n); return o; }, ts), ex, 1);
    // 音：高さを保つとき・保たないとき
    const want = await p.ev(() => T.clicksAt()); let h = await p.ev(async () => T.hits(await T.mix(0, 6.5), 48000, .1)); let n = near(h, want.slice(0, 30), .035); R.is('高さを保った音の時刻が、絵と合う（2 ミリ秒のクリックは、速い所で薄くなることがある）', n.bad.length <= 3 && !n.extra.length, n);
    await p.ev(() => { edit('t', () => { delete clipsOn('a1')[0].audio.pitch; }); }); h = await p.ev(async () => T.hits(await T.mix(0, 6.5), 48000, .1)); n = near(h, want.slice(0, 30), .006); R.is('高さも変わる音の時刻', n.bad.length <= 1 && n.extra.length <= 1, n); await p.key('Ctrl+Z');
    // 途中から鳴らしても同じ
    h = await p.ev(async () => { delete clipsOn('a1')[0].audio.pitch; const o = T.hits(await T.mix(3, 6), 48000, .1).map(t => t + 3); clipsOn('a1')[0].audio.pitch = 'keep'; return o; }); n = near(h, want.filter(w => w > 3.02 && w < 5.98), .006); R.is('途中から鳴らしても、同じ時刻', n.bad.length <= 1, n);
    // 書き出し
    const f = await p.ev(async ts => { const f = await T.export(), s = T.hits(await T.sound(f), 48000, .1), fr = await T.frames(f, ts.map(t => t + .01)); return { n: fr.map(c => T.read(c).n), s }; }, ts); R.near('書き出したコマ', f.n, ex, 1); n = near(f.s, want.slice(1, 30), .05); R.is('書き出した音', n.bad.length <= 2, n);
    // 再生
    await p.ev(() => seekTo(3.2)); await p.key('Space'); const g = await p.ev(async () => { const o = []; for (let i = 0; i < 16; i++) { await __wait(150); o.push([S.t, T.read(cv).n, T.expect([S.t])[0]]); } return o; }); await p.key('Space'); const gg = g.filter(x => x[0] > 3.8 && x[0] < 6.2); R.is('再生中も追いつく', gg.filter(x => Math.abs(x[1] - x[2]) <= 9).length >= gg.length * .7, gg);
    // グラフ：点をドラッグ・足す・消す
    await p.ev(() => { S.sel = withLinks([clipsOn('v1')[0].id]); renderSelection(); renderInspector(); }); let b = await p.box('#rampCv');
    const geo = (s, v) => p.ev((s, v) => { const r = $('#rampCv').getBoundingClientRect(), G = rampGeo(clipsOn('v1')[0], r.width, r.height); return [r.left + G.X(s), r.top + G.Y(v)]; }, s, v);
    const a0 = await geo(4, .3); await p.click(...a0); await p.click(...a0); await p.until(() => clipsOn('v1')[0].ramp.length === 3); R.near('ダブルクリックで点を足す', await p.ev(() => clipsOn('v1')[0].ramp[1].s), 4, .1);
    const s1 = await p.ev(() => clipsOn('v1')[0].ramp[1]), n0 = await p.ev(() => H.undo.length); await p.drag(await geo(s1.s, s1.v), await geo(6, 4), { hold: () => p.shot('ramp-drag') });
    R.near('点をドラッグ', await p.ev(() => { const q = clipsOn('v1')[0].ramp[1]; return [q.s, q.v]; }), [6, 4], .15); R.eq('履歴は 1 つ。後ろのクリップは 1 回だけずれる', await p.ev(() => [H.undo.length, Math.abs(clipsOn('v1')[1].start - clipEnd(clipsOn('v1')[0])) < .04, clipsOn('v1').length]), [n0 + 1, true, 2]);
    await p.fill('#rpV', 200); R.eq('数字で決める', await p.ev(() => clipsOn('v1')[0].ramp[1].v), 2); await p.ev(() => { $('#rpE').value = 'hold'; $('#rpE').onchange({ target: $('#rpE') }); }); R.eq('変わり方', await p.ev(() => clipsOn('v1')[0].ramp[1].e), 'hold');
    await p.click('#rpDel'); R.eq('点を削除', await p.ev(() => clipsOn('v1')[0].ramp.length), 2); await p.ev(() => seekTo(2)); await p.click('#rpAdd'); R.near('再生ヘッドに点を足しても、そこの速さは変わらない', await p.ev(() => { const c = clipsOn('v1')[0]; return [localOf(c, c.ramp[1].s)]; }), [2], .25);
    // 分割・トリミング・スリップ
    await p.ev(() => { edit('t', () => setRamp(clipsOn('v1')[0], [{ s: 1, v: 1, e: 'smooth' }, { s: 4, v: 4, e: 'linear' }, { s: 6, v: .5, e: 'smooth' }])); }); const T2 = [.5, 1.4, 2.1, 2.6, 3.3, 4.4], e1 = await p.ev(async t => { const o = []; for (const x of t) o.push((await T.at(x)).n); return o; }, T2), D = await p.ev(() => clipDur(clipsOn('v1')[0]));
    await p.ev(() => { seekTo(2.3); splitAtPlayhead(true); }); R.near('分割しても、どのコマも変わらない', await p.ev(async t => { const o = []; for (const x of t) o.push((await T.at(x)).n); return o; }, T2), e1, 1); R.near('分けた長さの合計', await p.ev(() => clipsOn('v1').slice(0, 2).reduce((s, c) => s + clipDur(c), 0)), D, .002); await p.key('Ctrl+Z');
    const en = await spot(p, 'v1', D), pps = await p.ev(() => S.pps); await p.drag([en[0] - 3, en[1]], [en[0] - 3 - pps, en[1]]); R.near('トリミングは、引いた分だけ短くなる', await p.ev(() => clipEnd(clipsOn('v1')[0])), D - 1, .04); R.near('残ったコマは変わらない', await p.ev(async t => { const o = []; for (const x of t) o.push((await T.at(x)).n); return o; }, T2.slice(0, 4)), e1.slice(0, 4), 1);
    await p.ev(() => { edit('t', () => { for (const c of [clipsOn('v1')[0], clipsOn('a1')[0]]) { c.in = 1; } }); }); const d0 = await p.ev(() => clipDur(clipsOn('v1')[0])); await p.key('Y'); const m = await spot(p, 'v1', 1); await p.drag(m, [m[0] + pps * .4, m[1]]); await p.key('V'); R.near('スリップしても長さは同じ', await p.ev(() => { const c = clipsOn('v1')[0]; return [clipDur(c), c.start, c.in]; }), [d0, 0, .6], .05);
    // 速度・デュレーション：平均の速さ
    await p.ev(() => { S.sel = withLinks([clipsOn('v1')[0].id]); renderInspector(); }); const v0 = await p.ev(() => [clipDur(clipsOn('v1')[0]), +avgSpeed(clipsOn('v1')[0]).toFixed(2)]); await p.key('Ctrl+R'); R.near('平均が出る', await p.ev(() => +$('#spPct').value / 100), v0[1], .01); await p.ev(() => { $('#spPct').value = String(Math.round(+$('#spPct').value / 2)); $('#spPct').oninput(); }); await p.click('#spOk'); R.near('半分にすると、長さが 2 倍（形はそのまま）', await p.ev(() => [clipDur(clipsOn('v1')[0]), clipsOn('v1')[0].ramp[1].v]), [v0[0] * 2, 2], .06);
    // 効果だけの貼り付け・複製・保存・逆再生
    await p.key('Ctrl+C'); await p.ev(async () => { const id = S.project.media[0].id; addClip(id, 30); S.sel = withLinks(selClips().map(c => c.id)); attrKeys = new Set(['speed']); }); await p.key('Ctrl+Alt+V'); await p.click('#atGo'); R.eq('速さだけを写す', await p.ev(() => { const a = clipsOn('v1')[0], b = clipsOn('v1').at(-1); return [b.ramp.map(x => +(x.s - b.in).toFixed(3)), b.ramp.map(x => x.v), clipsOn('a1').at(-1).ramp.length]; }), await p.ev(() => { const a = clipsOn('v1')[0]; return [a.ramp.map(x => +(x.s - a.in).toFixed(3)), a.ramp.map(x => x.v), 3]; }));
    const j = await p.ev(() => JSON.stringify(S.project.clips)); await reopen(p); R.eq('開き直しても同じ', await p.ev(() => JSON.stringify(S.project.clips)), j);
    await p.ev(async () => { edit('t', () => { S.project.clips = S.project.clips.filter(c => c.start < 20 && c.name.startsWith('a')); }); S.sel = withLinks([clipsOn('v1')[0].id]); }); const rv = await p.ev(async () => { const c = clipsOn('v1')[0], D = clipDur(c), a = [(await T.at(.2)).n, (await T.at(D - .2)).n]; await reverseClips(); const r = clipsOn('v1')[0]; return { D, d: clipDur(r), a, b: [(await T.at(.2)).n, (await T.at(D - .2)).n] }; }); R.is('逆再生しても長さは同じで、順番が逆になる', Math.abs(rv.D - rv.d) < .01 && rv.a[0] < rv.a[1] && rv.b[0] > rv.b[1], rv);
    await p.ev(async () => { undo(); S.sel = withLinks([clipsOn('v1')[0].id]); makeCompound('中'); await readyStretch(); }); R.near('複合クリップの中でも同じ', await p.ev(async () => { const n = (await T.at(1)).n; const c = seqData(clipsOn('v1')[0].mediaId).clips.find(c => !c.audio || c.ramp); return n - Math.floor(srcAt(c, 1) * 30 + 1e-6); }), 0, 1);
    await p.ev(() => { undo(); S.sel = withLinks([clipsOn('v1')[0].id]); renderInspector(); }); await p.click('#rpOff'); R.eq('外すと 100%', await p.ev(() => { const c = clipsOn('v1')[0]; return ['ramp' in c, c.speed, Math.abs(clipDur(c) - (c.out - c.in)) < 1e-9]; }), [false, 1, true]);
    await p.ev(() => { theme = 'dark'; applyTheme(); rampPreset(clipsOn('v1')[0], 'hero'); }); await p.shot('ramp-dark'); await p.ev(() => { theme = 'auto'; applyTheme(); });
  },
};
