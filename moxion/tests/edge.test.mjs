// 以前からあった不具合：動画の端の緑の線と、マットごとの分割
import { ready } from './lib.mjs';
const GRAY = "(x, i, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); }";
export default {
  async '動画の端に緑の線が出ない'(R, open) {
    const p = await ready(open);
    const r = await p.ev(async paint => {
      const out = [], gray = d => { let m = 0; for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(d.data[i + k] - 128)); return m; };
      for (const [w, h] of [[640, 360], [1920, 1080], [640, 352]]) for (const rot of [0, 90, 180, 270]) {
        if (rot && w !== 640) continue;
        await T.fresh({ w: rot % 180 ? h : w, h: rot % 180 ? w : h, dur: 15 });
        let f = await T.video({ sec: .5, w, h, sound: false, paint });
        // 向きの情報を付け直す（スマートフォンの縦動画と同じ）
        if (rot) { const o = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() }), inp = new MB.Input({ source: new MB.BlobSource(f), formats: MB.ALL_FORMATS }), vt = await inp.getPrimaryVideoTrack(), s = new MB.EncodedVideoPacketSource('avc'); o.addVideoTrack(s, { rotation: rot }); await o.start(); const dc = await vt.getDecoderConfig(); let n = 0; for await (const k of new MB.EncodedPacketSink(vt).packets()) await s.add(k, n++ ? undefined : { decoderConfig: dc }); await o.finalize(); f = new File([o.target.buffer], 'r.mp4', { type: 'video/mp4' }); }
        const v = await T.add(f), l = mediaLayer(v); comp().layers = [l]; S.rev++; const e = [gray(await T.pix(5)), gray(await T.pix(5, { hq: true })), gray(await T.pix(5, { s: .5 }))]; reverseTime(l, comp()); S.rev++; e.push(gray(await T.pix(8)), gray(await T.pix(9))); out.push([`${w}x${h}/${rot}`, asset(v).w, RT.get(v).edge, Math.max(...e)]);
      }
      return out;
    }, GRAY);
    console.log('  ', JSON.stringify(r)); R.is('全部の画素が灰色（向き・画質・逆再生も）', r.every(x => x[3] <= 3), r); R.is('向きの情報が効いている', r.find(x => x[0] === '640x360/90')[1] === 360, r);
    const x = await p.ev(async paint => { await T.fresh({ w: 640, h: 360, dur: 15 }); const v = await T.add(await T.video({ sec: .5, w: 640, h: 360, sound: false, paint })); comp().layers = [mediaLayer(v)]; S.rev++; const z = await unzip(await T.export({ fmt: 'png' })), b = await createImageBitmap(new Blob([await [...z.values()][7].arrayBuffer()], { type: 'image/png' })), c = new OffscreenCanvas(640, 360), y = c.getContext('2d'); y.drawImage(b, 0, 0); return [...y.getImageData(300, 359, 1, 1).data]; }, GRAY); R.near('書き出した絵の一番下', x, [128, 128, 128, 255], 3);
    R.is('端より内側は、直す前と 1 画素も違わない', await p.ev(async () => { await T.fresh({ w: 640, h: 360, dur: 15 }); const v = await T.add(await T.video({ sec: .5, w: 640, h: 360, sound: false, hue: 40 })); comp().layers = [mediaLayer(v)]; S.rev++; const a = await T.pix(7), e = RT.get(v).edge; RT.get(v).edge = null; T.set.forEach(r => r.close()); T.set.clear(); S.rev++; const b = await T.pix(7); RT.get(v).edge = e; for (let i = 0; i < 640 * 359 * 4; i++) if (a.data[i] !== b.data[i]) return false; return true; }));
  },
  async 'マットごと分割しても、後ろ半分のマットが残る'(R, open) {
    const p = await ready(open);
    const r = await p.ev(async () => {
      const set = async () => { await T.fresh({ dur: 60 }); const c = comp(), m = newLayer('shape', { shape: { kind: 'ellipse', size: P(100, 100) }, on: false }, c), a = newLayer('shape', { shape: { kind: 'rect', size: P(300, 200) } }, c); a.matte = { src: m.id, mode: 'alphaInv' }; c.layers = [m, a]; S.rev++; return { c, m, a }; }, F = [0, 29, 30, 59], look = async () => { const o = []; for (const f of F) o.push(T.sum(await T.pix(f))); return o.join(); };
      const { c, m, a } = await set(), before = await look(); S.sel = new Set([m.id, a.id]); S.f = 30; split(); const both = await look() === before, A = c.layers.filter(l => l.matte), src = A.map(l => layer(l.matte.src)), pair = src.every((q, i) => q.in === A[i].in && q.out === A[i].out), mode = A.every(l => l.matte.mode === 'alphaInv');
      undo(-1); const back = comp().layers.length === 0 || comp().layers.length === 2; const s2 = await set(), b2 = await look(); S.sel = new Set([s2.a.id]); S.f = 30; split(); const one = await look() === b2 && s2.c.layers.filter(l => l.matte).every(l => l.matte.src === s2.m.id);
      return { both, pair, mode, back, one, n: A.length };
    });
    R.eq('一緒に分けても、片方だけ分けても同じ絵', r, { both: true, pair: true, mode: true, back: true, one: true, n: 2 });
  },
};
