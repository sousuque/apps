// 動画の端の緑の線。ハードウェアのデコーダーは、360 行や 1080 行の絵を 16 の倍数に広げて返し、余りの色が端の 1 行ににじむ
import { ready, reopen } from './lib.mjs';
// ページに置く道具。make は灰色だけの動画（ほかの機器で撮ったものと同じで、余りに色を入れない）、off は灰色からのずれのいちばん大きいところ
const tools = () => {
  T.make = async (w, h, rot = 0, sec = .5, paint = null) => {
    const pack = async (rot, feed, s) => { const o = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() }); o.addVideoTrack(s, { rotation: rot, frameRate: 30 }); await o.start(); await feed(); await o.finalize(); return new File([o.target.buffer], `g${w}x${h}-${rot}.mp4`, { type: 'video/mp4' }); };
    const c = new OffscreenCanvas(w, h), x = c.getContext('2d'), s = new MB.CanvasSource(c, { codec: 'avc', bitrate: 4e6, latencyMode: 'quality' });
    return pack(rot, async () => { for (let i = 0; i < Math.round(sec * 30); i++) { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); paint?.(x, i, w, h); await s.add(i / 30, 1 / 30); } }, s);
  };
  T.data = c => { const w = c.videoWidth || c.width, h = c.videoHeight || c.height, x = new OffscreenCanvas(w, h).getContext('2d'); x.drawImage(c, 0, 0); return x.getImageData(0, 0, w, h); };
  T.off = c => { const { data: d } = T.data(c); let m = 0; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(d[i + k] - 128)); return m; };
  T.live = async () => { const o = []; seekTo(0); play(); for (let i = 0; i < 100 && o.length < 6; i++) { await __wait(60); if (S.t > .1 && P.playing) { const d = T.data(cv); let m = 0; for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(d.data[i + k] - 128)); o.push(m); } } pause(); return o; };
};
export default {
  async '動画の端に緑の線が出ない'(R, open) {
    const p = await ready(open); await p.ev(tools);
    const r = await p.ev(async () => {
      const out = [];
      for (const [w, h, rot] of [[640, 360, 0], [640, 360, 90], [640, 360, 180], [640, 360, 270], [1366, 768, 0], [1366, 768, 90], [1920, 1080, 0], [640, 352, 0], [320, 180, 0]]) {
        const [W, H] = rot % 180 ? [h, w] : [w, h]; await T.fresh(W, H); const id = await T.add(await T.make(w, h, rot)), m = mediaById(id), rt = mediaRt.get(id); addClip(id, 0); for (let i = 0; i < 100 && rt.strip.length < 1; i++) await __wait(20); await makeStrip(m, rt);
        const q = { size: [w, h, rot], got: [m.width, m.height], edge: rt.edge, thumb: T.off(rt.thumbBmp), strip: Math.max(...rt.strip.map(s => T.off(s.bmp))), still: T.off(await T.still(.2)) };
        const f = await T.export({ mbps: 8 }); q.export = Math.max(...(await T.frames(f, [0, .2, .4])).map(c => { const d = T.data(c), A = d.data; let m = 0; for (let y = 0; y < d.height - 1; y++) for (let x = 0; x < d.width - 1; x++) for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(A[(y * d.width + x) * 4 + k] - 128)); return m; })); // 読む側の道具は直していないので、いちばん端は除く。にじんだ絵を書き出していれば、その内側にも緑が残る
        const y = makeReader(m); q.reader = T.off(await y.get(.2)); y.close();
        for (const k of [2, 3, 4.5]) for await (const z of sinkOf(rt, { width: Math.round(W / k), height: Math.round(H / k), fit: 'fill', poolSize: 2 }).canvases(0, .05)) q['k' + k] = Math.max(q['k' + k] || 0, T.off(z.canvas));
        EXJ = { cancel: false }; showProgress('t'); const v = await makeReversed(m, 0, .5); EXJ = null; dlg.dataset.kind = ''; dlg.close(); const rid = await T.add(v), rr = makeReader(mediaById(rid)); q.rev = T.off(await rr.get(.2)); rr.close();
        out.push(q);
      }
      return out;
    });
    for (const q of r) { if (process.env.V) console.log('  ', JSON.stringify(q)); const { size, got, edge, ...v } = q, n = size.join(); R.is(n + '：どこも灰色', Object.values(v).every(d => d <= 4), q); R.eq(n + '：向き', got, size[2] % 180 ? [size[1], size[0]] : [size[0], size[1]]); }
    R.is('余りのない動画には触らない', r.at(-2).edge === null, r.at(-2).edge);
  },
  async '再生中・プロキシ・複合クリップ・開き直しでも出ない'(R, open) {
    const p = await ready(open); await p.ev(tools);
    for (const rot of [0, 90]) { const o = await p.ev(async rot => { await T.fresh(...(rot ? [360, 640] : [640, 360])); const id = await T.add(await T.make(640, 360, rot, 3)); addClip(id, 0); await T.still(0); return T.live(); }, rot); R.is(`再生中（${rot}°）`, o.length >= 5 && o.every(d => d <= 4), o); }
    R.is('複合クリップ', await p.ev(async () => { S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('中'); await readyStretch(); return T.off(await T.still(1)) <= 4; }));
    const d = await p.ev(async () => { await T.fresh(1920, 1080); const id = await T.add(await T.make(1920, 1080, 0, 2)); addClip(id, 0); PX.queue.push({ id, size: PX_SIZES[0], done: 0, token: PX.token }); await runProxies(); const px = mediaRt.get(id).px, c = await frameAt(mediaById(id), 1); return { w: c.width, off: T.off(c), still: T.off(await T.still(1)), live: await T.live(), used: PROJ.view.proxy, h: px?.vtrack && c.height }; });
    R.is('プロキシ', d.used && d.w === 960 && d.h === 544 && d.off <= 4 && d.still <= 4 && d.live.every(x => x <= 4), d);
    await reopen(p); await p.ev(tools); R.is('開き直しても出ない', await p.ev(async () => { toggleProxy(false); return T.off(await T.still(1)) <= 4; }));
    await p.ev(async () => { dropProxy(S.project.media[0]); await flushSave(); const d = await opfsDir('media'), l = []; for await (const n of d.keys()) if (n.startsWith('px-')) l.push(n); for (const n of l) await d.removeEntry(n); }); // 後ろのテストが、プロキシのファイルを数える
  },
  async '端より内側は変わらず、手ぶれも測れる'(R, open) {
    const p = await ready(open); await p.ev(tools);
    const r = await p.ev(async () => {
      await T.fresh(); const id = await T.add(await T.make(640, 360, 0, 1, (x, i, w, h) => { const a = Math.sin(i) * 4; for (let u = 0; u < 200; u++) { x.fillStyle = `hsl(${u * 77 % 360} 60% ${20 + u * 31 % 60}%)`; x.fillRect(u * 97 % w + a, u * 53 % h, 34, 26); } })), m = mediaById(id), rt = mediaRt.get(id), E = rt.edge;
      const at = async e => { rt.edge = e; const [r] = await Array.fromAsync(sinkOf(rt, { poolSize: 0 }).canvasesAtTimestamps([.5])); return T.data(r.canvas).data; }, a = await at(E), b = await at(null); rt.edge = E;
      let same = true, line = true; for (let i = 0; i < 640 * 359 * 4; i++) if (a[i] !== b[i]) same = false; for (let i = 0; i < 640 * 4; i++) if (a[640 * 359 * 4 + i] !== a[640 * 358 * 4 + i]) line = false;
      let n = 0; await eachGray(m, 0, 1, () => { n++; }); addClip(id, 0); S.sel = new Set([clipsOn('v1')[0].id]); await runStab(); return { E, same, line, n, stab: !!clipsOn('v1')[0].stab };
    });
    R.eq('内側は 1 画素も違わず、端は内側の行と同じ', r, { E: r.E, same: true, line: !!r.E, n: 30, stab: true });
    // 透明のある絵でも、端が濃くならない
    R.eq('透明のある絵', await p.ev(() => { const c = new OffscreenCanvas(8, 8), x = c.getContext('2d'); x.fillStyle = 'rgba(200,100,50,.5)'; x.fillRect(0, 0, 8, 7); x.fillStyle = 'rgb(0,255,0)'; x.fillRect(0, 7, 8, 1); const a = x.getImageData(4, 6, 1, 1).data; fixEdge(c, { bottom: 8 }); return [...x.getImageData(4, 7, 1, 1).data].map((v, i) => v - a[i]); }), [0, 0, 0, 0]);
  },
};
