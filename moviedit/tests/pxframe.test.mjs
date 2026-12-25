// プロキシのコマ。作るときに時刻を整数の fps の刻みに合わせていたので、29.97 fps などでは 500 コマを過ぎると、元の素材より 1 コマ遅れて出た（project.proxyTimes のある作品で直した）
import { ready, reopen } from './lib.mjs';
import { tools } from './webm.test.mjs';
const more = () => {
  T.proxy = async m => { PX.queue.push({ id: m.id, size: PX_SIZES[1], done: 0, token: PX.token }); await runProxies(); return !!proxyOf(m); };
  T.seen = async (m, ts, orig = false) => { const g = []; for (const t of ts) g.push(T.read(await frameAt(m, t, orig)).n); return g; };
};
const N = 640, C = 30000 / 1001;
// 素材の時刻：コマの始まりちょうど、次のコマの 3 ミリ秒前、30 fps の編集の刻み。はじめと、500 コマの前後と、終わりのほう
const check = (f, n) => (async () => {
  await T.fresh(320, 180, 30); const at = i => i / f, W = T.want(at, n), m = mediaById(await T.add(await T.make({ f, n, mp4: true, rate: f }))), used = await T.proxy(m), ks = [...T.range(8, i => i), ...T.range(8, i => 490 + i), ...T.range(16, i => 610 + i)], o = { used, fps: m.fps };
  for (const [k, ts] of Object.entries({ 始まり: ks.map(at), 終わり: ks.map(i => at(i + 1) - 3e-3), 編集の刻み: [...T.range(12, i => i / 30), ...T.range(24, i => Math.ceil(at(605) * 30) / 30 + i / 30)].filter(t => t < at(n - 1)) })) { o['元 ' + k] = T.diff(await T.seen(m, ts, true), ts.map(W)); o[k] = T.diff(await T.seen(m, ts), ts.map(W)); }
  dropProxy(m); return o;
})();
const rates = list => async (R, open) => {
  const p = await ready(open); await p.ev(tools); await p.ev(more);
  for (const [label, f] of list) { const { used, fps, ...o } = await p.ev(check, f, N); R.is(`${label} fps：プロキシを使う`, used, fps); for (const [k, v] of Object.entries(o)) R.eq(`${label} fps ${k}`, v, []); }
};
export default {
  '端数のあるフレームレートの MP4 でも、プロキシが元と同じコマになる': rates([['29.97', C], ['23.976', 24000 / 1001], ['59.94', 60000 / 1001], ['12.5', 12.5]]),
  '割り切れるフレームレートの MP4 のプロキシ': rates([['24', 24], ['25', 25], ['30', 30], ['60', 60]]),
  async '可変フレームレート・透過・再生・開き直し'(R, open) {
    const p = await ready(open); await p.ev(tools); await p.ev(more);
    const o = await p.ev(async f => {
      const o = {}; let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, l = [0]; for (let i = 0; i < 200; i++) l.push(l[i] + Math.round((.012 + rnd() * .06) * 57600) / 57600); // MP4 の時刻の細かさ（1/57600 秒）ちょうどに置く
      await T.fresh(320, 180, 30); const v = mediaById(await T.add(await T.make({ at: i => l[i], n: 200, mp4: true }))), W = T.want(i => l[i], 200), used = await T.proxy(v);
      for (const [k, ts] of Object.entries({ 始まり: l.slice(0, 199), 途中: l.slice(0, 199).map(t => t + 5e-3), 終わり: l.slice(1, 199).map(t => t - 3e-3) })) { o['可変 元 ' + k] = T.diff(await T.seen(v, ts, true), ts.map(W)); o['可変 ' + k] = T.diff(await T.seen(v, ts), ts.map(W)); }
      dropProxy(v);
      // 透過のある素材のプロキシは WebM になり、時刻がミリ秒に切り下げられる
      const a = mediaById(await T.add(await T.make({ f, n: 60, mp4: true, rate: f, name: 'al' }))), w2 = T.want(i => i / f, 60), t2 = [...T.range(50, i => i / 30), ...T.range(58, i => i / f)]; mediaRt.get(a.id).alpha = true; const u2 = await T.proxy(a); o.透過 = T.diff(await T.seen(a, t2), t2.map(w2)); const webm = (await mediaRt.get(a.id).px.vtrack.input.getFormat()).name; dropProxy(a);
      return { o, used: [used, u2, webm] };
    }, C);
    R.eq('プロキシを使う', o.used, [true, true, 'WebM']); for (const [k, v] of Object.entries(o.o)) R.eq(k, v, []);
    // 画面・再生・書き出し・開き直し
    const q = await p.ev(async (f, n) => {
      await T.fresh(320, 180, 29.97); const id = await T.add(await T.make({ f, n, mp4: true, rate: f })), m = mediaById(id), W = T.want(i => i / f, n), o = {}; addClip(id, 0); const used = await T.proxy(m), ts = T.range(12, i => (605 + i) / 29.97); let g = []; for (const t of ts) g.push((await T.at(t)).n); o.画面 = T.diff(g, ts.map(W));
      seekTo(17); play(); g = []; for (let i = 0; i < 300 && g.length < 6; i++) { await __wait(50); if (S.t > 18.5 && P.playing) { const t = S.t; g.push(T.read(cv).n - t * f); } } pause(); o.再生 = g.length >= 4 && g.every(d => Math.abs(d) < 3.5) ? [] : g;
      S.project.inPoint = ts[0]; S.project.outPoint = 617 / 29.97; const e = await T.export({ range: 'inout' }); o.書き出し = T.diff((await T.frames(e, ts.map((_, i) => i / 29.97 + .01))).map(c => T.read(c).n), ts.map(W)); S.project.inPoint = S.project.outPoint = null; afterEdit(); return { o, used };
    }, C, N);
    R.is('プロキシを使う（画面）', q.used); for (const [k, v] of Object.entries(q.o)) R.eq(k, v, []);
    await reopen(p); await p.ev(tools); await p.ev(more); await p.until(() => !!mediaRt.get(S.project.media[0].id).px);
    R.eq('開き直しても', await p.ev(async (f, n) => { const m = S.project.media[0], W = T.want(i => i / f, n), ts = T.range(24, i => (600 + i) / f), o = [PROJ.proxyTimes, !!proxyOf(m), T.diff(await T.seen(m, ts), ts.map(W))]; dropProxy(m); await flushSave(); return o; }, C, N), [true, true, []]);
    await p.ev(async () => { const d = await opfsDir('media'), l = []; for await (const n of d.keys()) if (n.startsWith('px-')) l.push(n); for (const n of l) await d.removeEntry(n); }); // 後ろのテストが、プロキシのファイルを数える
  },
  async '印は新しい作品だけに付き、前の版の作品は今までどおり'(R, open) {
    // 82821d5 で作った作品（webmFrames だけがある）を、その版と今の版で開いて、プロキシのコマを比べる
    const p = await open('/__base5/moviedit/'), look = async () => { await p.until(() => CUR && !loadingProject && S.project.media.length === 2 && S.project.media.every(m => mediaRt.get(m.id)?.px)); return p.ev(async f => { const o = []; for (const m of S.project.media) o.push(await T.seen(m, [...T.range(8, i => i / f), ...T.range(24, i => (600 + i) / f)])); return o; }, C); }, kitAt = async () => { const { kit } = await import('./lib.mjs'); await kit(p); await p.ev(tools); await p.ev(more); };
    await p.until(() => storageOk && !$('#home').hidden); await kitAt();
    const id = await p.ev(async (f, n) => { await T.fresh(320, 180, 30); for (const mp4 of [true, false]) { const m = mediaById(await T.add(await T.make({ f, n, mp4, ...(mp4 ? { rate: f } : {}) }))); addClip(m.id, null, 'v1'); await T.proxy(m); } await flushSave(); return CUR; }, C, N);
    const was = await look(); await p.goto('/moviedit/?project=' + id); await p.until(() => CUR && !loadingProject); await kitAt();
    R.eq('印は付かない', await p.ev(() => [PROJ.webmFrames, 'proxyTimes' in PROJ]), [true, false]);
    const now = await look(); R.eq('前からあるプロキシ', now, was); R.is('MP4 は遅れたまま、WebM は正しい', was[0][10] === 601 && was[1][10] === 602, [was[0].slice(8, 12), was[1].slice(8, 12)]);
    const again = await p.ev(async f => { const o = []; for (const m of S.project.media) { dropProxy(m); await T.proxy(m); o.push(await T.seen(m, [...T.range(8, i => i / f), ...T.range(24, i => (600 + i) / f)])); } return o; }, C); R.eq('作り直したプロキシ', again, was);
    const o = await p.ev(async () => { for (const m of S.project.media) dropProxy(m); await flushSave(); const saved = 'proxyTimes' in JSON.parse((await dbGet(CUR)).data); await newProject(); const made = PROJ.proxyTimes, d = JSON.parse(projectJson()), file = d => new File([JSON.stringify({ app: 'moviedit', format: 1, project: d })], 'a.moviedit.json'); await openProjectFile(file(d)); const kept = PROJ.proxyTimes; delete d.proxyTimes; await openProjectFile(file(d)); return { saved, made, kept, old: 'proxyTimes' in PROJ }; });
    R.eq('印の付き方', o, { saved: false, made: true, kept: true, old: false });
    await p.ev(async () => { const d = await opfsDir('media'), l = []; for await (const n of d.keys()) if (n.startsWith('px-')) l.push(n); for (const n of l) await d.removeEntry(n); });
  },
};
