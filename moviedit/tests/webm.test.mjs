// よそで作った WebM のコマ。時刻が 1 ミリ秒に丸めてあるので、そのまま比べると、切り上がったコマが 1 つ遅れて出る（project.webmFrames のある作品で直した）
import { ready, reopen } from './lib.mjs';
// ページに置く道具。make は、時刻 at(i) のコマを n 個並べた WebM（番号の読める絵）。書く時刻は how で丸める。want は、丸める前の時刻で数えた、時刻 t に出るはずのコマ
export const tools = () => {
  T.make = async ({ f = 30, n = 60, at = i => i / f, how = 'round', name = 'w', head = 0, w = 320, h = 180, mp4 = false, rate } = {}) => { // mp4 なら、時刻を丸めずに MP4 にする（rate を渡すと、その刻みで書く）
    const out = new MB.Output({ format: mp4 ? new MB.Mp4OutputFormat({ fastStart: 'in-memory' }) : new MB.WebMOutputFormat(), target: new MB.BufferTarget() }), c = new OffscreenCanvas(w, h), x = c.getContext('2d'), src = new MB.CanvasSource(c, { codec: mp4 ? 'avc' : 'vp8', bitrate: 1e6, keyFrameInterval: .5, latencyMode: 'quality' });
    out.addVideoTrack(src, rate ? { frameRate: rate } : {}); await out.start();
    const ms = i => mp4 ? at(i) + head : Math[how]((at(i) + head) * 1000 + (how === 'floor' ? 1e-6 : 0)) / 1000;
    for (let i = 0; i < n; i++) {
      x.fillStyle = '#404040'; x.fillRect(0, 0, w, h);
      for (let b = 0; b < 12; b++) { x.fillStyle = i >> b & 1 ? '#fff' : '#000'; x.fillRect(b % 4 * w / 5, Math.floor(b / 4) * h / 3, w / 5, h / 3); }
      await src.add(ms(i), ms(i + 1) - ms(i));
    }
    await out.finalize(); return new File([out.target.buffer], name + (mp4 ? '.mp4' : '.webm'), { type: mp4 ? 'video/mp4' : 'video/webm' });
  };
  T.want = (at, n) => t => { let k = 0; while (k + 1 < n && at(k + 1) <= t + 1e-6) k++; return k; };
  // got と want の違うところを [何番目, 出たコマ, 出るはずのコマ] で返す
  T.diff = (got, want) => got.flatMap((g, i) => (g === want[i] ? [] : [[i, g, want[i]]])).slice(0, 12);
  T.reader = async (m, ts) => { const y = makeReader(m), o = []; for (const t of ts) o.push(T.read(await y.get(t)).n); y.close(); return o; };
  T.range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
};
const FPS = [['24', 24], ['25', 25], ['30', 30], ['29.97', 30000 / 1001], ['60', 60], ['23.976', 24000 / 1001], ['59.94', 60000 / 1001], ['50', 50], ['15', 15]];
export default {
  async 'どのフレームレートでも、停止中と書き出しで正しいコマが出る'(R, open) {
    const p = await ready(open); await p.ev(tools);
    for (const [label, f] of FPS) for (const how of ['round', 'floor']) {
      const o = await p.ev(async (f, how) => {
        await T.fresh(320, 180, 30); const n = Math.round(f * 1.5), at = i => i / f, W = T.want(at, n), id = await T.add(await T.make({ f, n, how })), m = mediaById(id), o = {}; addClip(id, 0);
        // 素材のコマの始まりちょうど、始まりの少し前、30 fps の編集の刻み
        const a = T.range(n - 1, at), b = T.range(n - 2, i => at(i + 1) - 3e-3), c = T.range(44, i => i / 30);
        for (const [k, ts] of Object.entries({ a, b, c })) { o['still ' + k] = T.diff(await (async () => { const g = []; for (const t of ts) g.push(T.read(await frameAt(m, t)).n); return g; })(), ts.map(W)); o['reader ' + k] = T.diff(await T.reader(m, ts), ts.map(W)); }
        if (how === 'round') { const g = [], ts = c.slice(0, 20); for (const t of ts) g.push((await T.at(t)).n); o.画面 = T.diff(g, ts.map(W)); const e = await T.export(), h = (await T.frames(e, c.map(t => t + .01))).map(x => T.read(x).n); o.書き出し = T.diff(h, c.map(W)); }
        return o;
      }, f, how);
      for (const [k, v] of Object.entries(o)) R.eq(`${label} fps（${how}）${k}`, v, []);
    }
  },
  async '編集の刻みが素材と同じなら、1 コマずつ進む'(R, open) {
    const p = await ready(open); await p.ev(tools);
    for (const [label, f] of FPS) R.eq(label, await p.ev(async f => { await T.fresh(320, 180, f); const n = Math.round(f * 1.2); addClip(await T.add(await T.make({ f, n })), 0); const g = []; for (let i = 0; i < n - 1; i++) g.push((await T.at(i / f)).n); return T.diff(g, T.range(n - 1, i => i)); }, f), []);
  },
  async '速度・切り分け・逆再生'(R, open) {
    const p = await ready(open); await p.ev(tools);
    for (const [label, f] of FPS.slice(0, 5)) {
      const o = await p.ev(async f => {
        const o = {}, n = Math.round(f * 2), W = T.want(i => i / f, n), id0 = await T.make({ f, n });
        for (const sp of [.5, 1.5, 2]) { await T.fresh(320, 180, 30); addClip(await T.add(id0), 0); const c = clipsOn('v1')[0]; c.speed = sp; afterEdit(); const ts = T.range(28, i => i / 30), w = ts.map(t => W(t * sp)), g = []; for (const t of ts) g.push((await T.at(t)).n); o['速度 ' + sp] = T.diff(g, w); const e = await T.export(); o['速度の書き出し ' + sp] = T.diff((await T.frames(e, ts.map(t => t + .01))).map(x => T.read(x).n), w); }
        await T.fresh(320, 180, 30); addClip(await T.add(id0), 0); const c = clipsOn('v1')[0]; c.in = 11 / 30; c.out = 41 / 30; afterEdit(); { const g = [], ts = T.range(30, i => i / 30); for (const t of ts) g.push((await T.at(t)).n); o.途中から = T.diff(g, ts.map(t => W(t + 11 / 30))); g.length = 0; for (const t of [1 - 5e-4]) g.push(T.read(await frameAt(mediaById(c.mediaId), srcTime(c, t))).n); o.終わり際 = [...new Set(g)].filter(k => k !== W(41 / 30 - 1e-3)); }
        await T.fresh(320, 180, f); addClip(await T.add(id0), 0); const d = clipsOn('v1')[0]; d.in = 6 / f; d.out = 36 / f; afterEdit(); S.sel = new Set([d.id]); await reverseClips(); { const g = []; for (let i = 0; i < 30; i++) g.push((await T.at(i / f)).n); o.逆再生 = T.diff(g, T.range(30, i => 35 - i)); }
        return o;
      }, f);
      for (const [k, v] of Object.entries(o)) R.eq(`${label} fps ${k}`, v, []);
    }
  },
  async '可変フレームレート・コマ落ち・途中から始まる時刻・長い動画'(R, open) {
    const p = await ready(open); await p.ev(tools);
    const o = await p.ev(async () => {
      const o = {}; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      const list = gap => { const l = [0]; for (let i = 0; i < 80; i++) l.push(l[i] + gap(i)); return i => l[i]; };
      const kinds = {
        ばらばら: { at: list(() => .012 + rnd() * .06), D: 0 }, 途中で変わる: { at: list(i => (i < 40 ? 1 / 24 : 1 / 60)), D: 0 },
        コマ落ち: { at: list(i => (i % 7 === 3 ? 3 : 1) / 30), D: 1 / 30 }, 途中から始まる: { at: i => i / 30, head: .5, D: 1 / 30 }, 半端な時刻から: { at: i => i / 30, head: .007, D: 1 / 30 },
      };
      for (const [k, { at, D, head = 0 }] of Object.entries(kinds)) for (const how of D ? ['round', 'floor'] : ['round']) {
        await T.fresh(320, 180, 30); const n = 80, id = await T.add(await T.make({ at, n, how, head })), m = mediaById(id), W = T.want(i => at(i) + head, n), grid = mediaRt.get(id).grid, q = o[k + ' ' + how] = { D: Math.abs(grid.D - D) < 1e-9 };
        for (const [w, ts] of Object.entries({ 始まり: T.range(n - 1, i => at(i) + head), 途中: T.range(n - 1, i => at(i) + head + 5e-3), 終わり: T.range(n - 2, i => at(i + 1) + head - 3e-3) })) { const g = []; for (const t of ts) g.push(T.read(await frameAt(m, t)).n); q[w] = T.diff(g, ts.map(W)); q[w + ' 読み出し'] = T.diff(await T.reader(m, ts), ts.map(W)); }
      }
      // 調べるのは、はじめの 240 コマだけ。そのあとも合いつづける
      { await T.fresh(320, 180, 30); const f = 30000 / 1001, n = 1500, id = await T.add(await T.make({ f, n })), W = T.want(i => i / f, n), ts = T.range(40, i => (1400 + i) / f), t2 = T.range(40, i => 48 + i / 30); o.長い動画 = { コマ: T.diff(await T.reader(mediaById(id), ts), ts.map(W)), '30 fps の刻み': T.diff(await T.reader(mediaById(id), t2), t2.map(W)) }; }
      // ほかの形式には触らない
      { const id = await T.add(await T.video({ name: 'a', sec: 1 })), v = mediaRt.get(id); o.ほかの形式 = { grid: v.grid ? [v.grid] : [], 時刻: inFrame(v, .0333) === .0333 }; }
      return o;
    });
    for (const [k, q] of Object.entries(o)) for (const [w, v] of Object.entries(q)) (typeof v === 'boolean' ? R.is(`${k}：${w}`, v) : R.eq(`${k}：${w}`, v, []));
  },
  async '再生・プロキシ・複合クリップ・手ぶれ補正・開き直し'(R, open) {
    const p = await ready(open); await p.ev(tools);
    const o = await p.ev(async () => {
      const o = {}, f = 30, n = 240, W = T.want(i => i / f, n); await T.fresh(320, 180, 30); const id = await T.add(await T.make({ f, n })); addClip(id, 0); await T.still(0);
      seekTo(0); play(); const g = []; for (let i = 0; i < 400 && g.length < 8 && S.t < 7.6; i++) { await __wait(50); if (S.t > 3 && P.playing) { const t = S.t; g.push(T.read(cv).n - t * f); } } pause(); o.再生 = g.length >= 4 && g.every(d => Math.abs(d) < 3.5) || g; const at = S.t; o.止めたとき = (await T.at(null)).n === W(at) || [at];
      // 手ぶれ補正は、出ているコマの直し方を使う
      const c = clipsOn('v1')[0], v = new Float32Array(n * 5); for (let i = 0; i < n; i++) v.set([Math.round(i * 1000 / f) / 1000, 0, 0, Math.sin(i * 2) * .02, 0], i * 5); stabRt.set('t-stab', v); c.stab = { file: 't-stab', media: id, a: 0, b: 3, smooth: 50, limit: 130, fix: false };
      const tab = stabTable(c.stab, aspectOf(c)), bad = []; for (let i = 0; i < n - 1; i++) for (const d of [0, .015, .031]) if (stabAt(c, i / f + d)[2] !== tab.d[i * 4 + 2]) bad.push([i, d]); o.手ぶれ補正 = !bad.length || bad; delete c.stab;
      // ソースモニターと複合クリップ
      S.sel = new Set([c.id]); makeCompound('中'); await readyStretch(); const h = []; for (let i = 0; i < 40; i++) h.push((await T.at(i / f)).n); o.複合クリップ = T.diff(h, T.range(40, i => i));
      return o;
    });
    for (const [k, v] of Object.entries(o)) R.is(k, v === true || (Array.isArray(v) && !v.length), v);
    const x = await p.ev(async () => {
      await T.fresh(1280, 720, 30); const n = 45, id = await T.add(await T.make({ n, w: 1280, h: 720 })); addClip(id, 0); PX.queue.push({ id, size: PX_SIZES[0], done: 0, token: PX.token }); await runProxies(); const g = []; for (let i = 0; i < n - 1; i++) g.push((await T.at(i / 30)).n); return { used: !!proxyOf(mediaById(id)), got: T.diff(g, T.range(n - 1, i => i)) };
    });
    R.eq('プロキシ', x, { used: true, got: [] });
    // 端数のあるフレームレートの長い動画。プロキシの時刻を 30 fps の刻みに合わせると、500 コマを過ぎたところからずれる
    R.eq('29.97 fps の長いプロキシ', await p.ev(async () => {
      const keep = CUR; await T.fresh(320, 180, 30); const f = 30000 / 1001, n = 720, id = await T.add(await T.make({ f, n })), m = mediaById(id); PX.queue.push({ id, size: PX_SIZES[1], done: 0, token: PX.token }); await runProxies(); const g = [], ks = [...T.range(12, i => 100 + i), ...T.range(24, i => 600 + i)]; for (const k of ks) g.push(T.read(await frameAt(m, k / f)).n);
      const o = { used: !!proxyOf(m), got: T.diff(g, ks) }; dropProxy(m);
      { const l = [0]; for (let i = 0; i < 80; i++) l.push(l[i] + .012 + (i * 37 % 61) / 1000 + .0004); const x = mediaById(await T.add(await T.make({ at: i => l[i], n: 80 }))), h = []; PX.queue.push({ id: x.id, size: PX_SIZES[1], done: 0, token: PX.token }); await runProxies(); for (let k = 0; k < 79; k++) h.push(T.read(await frameAt(x, l[k])).n); o.可変 = [!!proxyOf(x), T.diff(h, T.range(79, k => k))]; dropProxy(x); } await flushSave(); await openProject(keep); return o;
    }), { used: true, got: [], 可変: [true, []] });
    await p.until(() => !loadingProject && S.project.media.every(m => mediaRt.get(m.id)?.status === 'ready' && (!m.proxy || mediaRt.get(m.id).px)));
    await reopen(p); await p.ev(tools); R.eq('開き直しても', await p.ev(async () => { toggleProxy(false); const g = []; for (let i = 0; i < 40; i++) g.push((await T.at(i / 30)).n); return [PROJ.webmFrames, T.diff(g, T.range(40, i => i))]; }), [true, []]);
    await p.ev(async () => { dropProxy(S.project.media[0]); await flushSave(); const d = await opfsDir('media'), l = []; for await (const n of d.keys()) if (n.startsWith('px-')) l.push(n); for (const n of l) await d.removeEntry(n); }); // 後ろのテストが、プロキシのファイルを数える
  },
  async '印は新しい作品だけに付き、ない作品は今までどおり'(R, open) {
    const p = await ready(open); await p.ev(tools);
    const o = await p.ev(async () => {
      const o = {}; await T.fresh(320, 180, 30); o.made = PROJ.webmFrames; const f = await T.make({ n: 45 }), run = async () => { const id = await T.add(f); addClip(id, 0); const g = []; for (let i = 0; i < 12; i++) g.push((await T.at(i / 30)).n); return [g, await T.reader(mediaById(id), T.range(12, i => i / 30))]; };
      const d = JSON.parse(projectJson()), file = d => new File([JSON.stringify({ app: 'moviedit', format: 1, project: d })], 'a.moviedit.json');
      o.now = await run(); await openProjectFile(file(d)); o.file = PROJ.webmFrames; delete d.webmFrames; await openProjectFile(file(d)); o.old = 'webmFrames' in PROJ; o.was = await run(); await flushSave(); o.saved = 'webmFrames' in JSON.parse((await dbGet(CUR)).data); return o;
    });
    const all = Array.from({ length: 12 }, (_, i) => i), old = [0, 1, 1, 3, 4, 4, 6, 7, 7, 9, 10, 10];
    R.eq('印のある作品とない作品', o, { made: true, now: [all, all], file: true, old: false, was: [old, old], saved: false });
  },
};
