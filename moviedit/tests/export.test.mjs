// 書き出したファイルそのものを確かめる
import { ready } from './lib.mjs';
export default {
  async 端の色(R, open) {
    const p = await ready(open);
    // 1 色の絵を書き出し、いちばん下の行と右の列が、真ん中と同じ色になっているか
    for (const [w, h] of [[640, 360], [854, 480], [1920, 1080], [640, 368]]) {
      const r = await p.ev(async (w, h) => {
        await T.fresh(w, h, 30); const m = await T.add(await T.image('#808080', 'g', w, h)); addClip(m, 0); edit('t', () => { S.project.clips[0].out = .3; });
        const f = await T.export({ mbps: 8 }), [c] = await T.frames(f, [.1]), g = c.getContext('2d'), px = (x, y) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3), inp = new MB.Input({ source: new MB.BlobSource(f), formats: MB.ALL_FORMATS }), vt = await inp.getPrimaryVideoTrack();
        const v = loadVideoEl(URL.createObjectURL(f)); await seekVideo(v, .1); const g2 = new OffscreenCanvas(v.videoWidth, v.videoHeight).getContext('2d'); for (let i = 0; i < 100; i++) { g2.drawImage(v, 0, 0); if (g2.getImageData(w >> 1, h >> 1, 1, 1).data[3] === 255) break; await __wait(20); } const pv = (x, y) => [...g2.getImageData(x, y, 1, 1).data].slice(0, 3);
        return { size: [c.width, c.height, v.videoWidth, v.videoHeight, await vt.getDisplayWidth(), await vt.getDisplayHeight()], mid: px(w >> 1, h >> 1), edge: [px(w >> 1, h - 1), px(w >> 1, h - 2), px(w - 1, h >> 1), px(w - 2, h >> 1), px(w - 1, h - 1), pv(w >> 1, h - 1), pv(w - 1, h >> 1)] };
      }, w, h);
      R.eq(`${w}×${h}：大きさ`, r.size, [w, h, w, h, w, h]);
      R.is(`${w}×${h}：下の行と右の列がにじまない`, r.edge.every(c => c.every((v, i) => Math.abs(v - r.mid[i]) <= 3)), r);
    }
    // 逆再生で作る素材も同じ
    const r = await p.ev(async () => { await T.fresh(300, 180); const m = await T.add(await T.video({ name: 'a', sec: 1, w: 300, h: 180, hue: 40 })); addClip(m, 0); await reverseClips(); const x = mediaById(clipsOn('v1')[0].mediaId), s = await frameAt(x, .5, true), g = new OffscreenCanvas(300, 180).getContext('2d'); g.drawImage(s, 0, 0); const px = (u, v) => [...g.getImageData(u, v, 1, 1).data].slice(0, 3); return { size: [x.width, x.height], a: px(270, 90), b: px(270, 179), c: px(299, 90), n: T.read(s).n }; });
    R.eq('逆再生の素材の大きさ', r.size, [300, 180]); R.is('逆再生の素材の端がにじまない', [r.b, r.c].every(c => c.every((v, i) => Math.abs(v - r.a[i]) <= 8)), r); R.near('逆再生のコマ', r.n, 14, 1);
  },
};
