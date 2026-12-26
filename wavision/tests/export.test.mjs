// 書き出した動画を読み直して、音と絵のずれ・見た目の一致・長さを確かめる（SPEC 14 章の 1・3・5）
import { ready, demo } from './help.mjs';
const sync = (type, ext) => async (R, open) => {
  const p = await ready(open);
  for (const fps of [30, 60]) {
    const r = await p.ev(async (type, ext, fps) => {
      const { x, at } = T.clicks(4, 137); await T.load(x, 'clicks.wav'); const o = look(); S.w.fps = fps; o.type = type; o.smooth = 0; o.c1 = o.c2 = '#ffffff'; if (type === 'flow') Object.assign(o.p.flow, { form: 'bars', next: 0 }); redo(); await checked;
      const v = await T.make(ext), a = await T.onsets(v.blob), F = await T.small(v.blob), W = 96;
      /* 変わり方のいちばん大きい区画で見る。流れる波形は、今の位置の前後だけ。これからの音の薄い表示は切っておく */
      const use = i => type !== 'flow' || i % W === 47 || type === 'flow' && i % W === 48, move = (f, b) => { let m = 0; for (let i = 0; i < f.g.length; i++) if (use(i)) m = Math.max(m, Math.abs(f.g[i] - b.g[i])); return m; };
      /* 流れる波形では、1 つの音が隣り合う 2 本の棒に分かれる。1 本目が光れば半分ほどなので、3 割で見分ける */
      const need = type === 'flow' ? .3 : .5;
      const err = a.out.slice(1).map(s => { const w = Math.floor(s * fps + 1e-3), b = F[w - 3]; let pk = 0; for (let j = w; j < Math.min(F.length, w + 5); j++) pk = Math.max(pk, move(F[j], b)); for (let j = w - 2; j < w + 5; j++) if (move(F[j], b) >= pk * need) return j - w; return 99; });
      return { err, on: a.out.map((s, i) => +((s - at[i]) * 1000).toFixed(2)), n: F.length, sec: a.sec, first: F[0].t, step: Math.max(...F.slice(1).map((f, i) => Math.abs(f.t - F[i].t - 1 / fps))) };
    }, type, ext, fps);
    R.is(`${fps} こま：絵の動きが音から 0〜+1 こま`, r.err.length === 3 && r.err.every(e => e >= 0 && e <= 1), JSON.stringify(r)); R.eq(`${fps} こま：こまの数`, r.n, 4 * fps); R.is(`${fps} こま：先頭も含めて、音が 1 ミリ秒以内`, r.on.length === 4 && r.on.every(v => Math.abs(v) < 1), r.on.join()); R.near(`${fps} こま：音の長さ`, r.sec, 4, 1 / fps); R.is(`${fps} こま：時刻の刻み`, r.first < .001 && r.step < .0011, String(r.step));
  }
};
const match = (...ratios) => async (R, open) => {
  const p = await demo(open);
  for (const ratio of ratios) for (const type of ['flow', 'bars', 'ring', 'staff', 'burst']) {
    const r = await p.ev(async (ratio, type) => {
      const w = S.w; w.ratio = ratio; w.look.type = type; w.range = { a: 8, b: 9, fi: 0, fo: 0 }; rebuild(); size(); redo(); await checked; const v = await T.make('mp4'), { MB, v: tr } = await T.read(v.blob), [W, H2] = SIZE[ratio], sink = new MB.CanvasSink(tr), c = new OffscreenCanvas(W, H2), x = c.getContext('2d', { willReadFrequently: true }), L = layers(w, W, H2); let sum = 0, big = 0, n = 0;
      for (const j of [5, 24]) { const g = await sink.getCanvas(j / 30 + .001), q = new OffscreenCanvas(W, H2).getContext('2d', { willReadFrequently: true }); still(x, L, eff(), ratio, S.M.a + j * 2); q.drawImage(g.canvas, 0, 0); const A = x.getImageData(0, 0, W, H2).data, B = q.getImageData(0, 0, W, H2).data; for (let i = 0; i < A.length; i += 4) { const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])); sum += d; if (d > 32) big++; n++; } }
      return { mean: +(sum / n).toFixed(2), big: +(big / n * 100).toFixed(3), size: [tr.displayWidth, tr.displayHeight], want: [W, H2] };
    }, ratio, type);
    R.is(`${type} ${ratio}：動画と確認表示の差`, r.mean <= 3 && r.big <= .5, JSON.stringify(r)); R.eq(`${type} ${ratio}：大きさ`, r.size, r.want);
  }
};
export default {
  'ずれ mp4 flow': sync('flow', 'mp4'), 'ずれ mp4 bars': sync('bars', 'mp4'), 'ずれ mp4 ring': sync('ring', 'mp4'), 'ずれ mp4 staff': sync('staff', 'mp4'), 'ずれ mp4 burst': sync('burst', 'mp4'),
  'ずれ webm flow': sync('flow', 'webm'), 'ずれ webm bars': sync('bars', 'webm'), 'ずれ webm ring': sync('ring', 'webm'), 'ずれ webm staff': sync('staff', 'webm'), 'ずれ webm burst': sync('burst', 'webm'),
  '一致 16:9': match('16:9'), '一致 縦と正方形': match('9:16', '1:1'),
  async '止める・静止画・SVG'(R, open) {
    const p = await demo(open); const r = await p.ev(async () => {
      const f = T.make('mp4'); while (!/[1-9]\d* \/ /.test(document.querySelector('dialog .prog')?.textContent || '')) await wait(50); /* 書き出しが進み始めてから止める */ [...document.querySelectorAll('dialog .btn')].find(b => b.textContent === '止める').click(); const stopped = await f; const after = await (S.w.range = { a: 8, b: 9, fi: 0, fo: 0 }, rebuild(), T.make('mp4')); seek(8.5); dirty = true; draw(); __made.length = 0; const png = await savePng(), svg = saveSvg(), im = await createImageBitmap(png);
      /* SVG を絵にして、波形だけを描いたものと比べる */
      const img = new Image(); img.src = URL.createObjectURL(svg); await img.decode(); const C = () => new OffscreenCanvas(1920, 1080).getContext('2d', { willReadFrequently: true }), a = C(), b = C(); a.fillStyle = b.fillStyle = '#000'; a.fillRect(0, 0, 1920, 1080); b.fillRect(0, 0, 1920, 1080); a.drawImage(img, 0, 0); WV.paint(b, WV.shapes(S.M, eff(), '16:9', kOf(now())), 1); const A = a.getImageData(0, 0, 1920, 1080).data, B = b.getImageData(0, 0, 1920, 1080).data; let big = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) > 32) big++;
      const txt = await svg.text(); return { stopped, after: !!after?.blob, ex: EX, dialogs: document.querySelectorAll('dialog').length, png: [im.width, im.height], names: __made.map(m => m.name), svg: /<text|<image|<rect/.test(txt), big: big / (1920 * 1080) * 100 };
    });
    R.eq('止めると何も残らない', [r.stopped, r.ex, r.dialogs], [null, false, 0]); R.is('止めたあとも書き出せる', r.after); R.eq('PNG の大きさ', r.png, [1920, 1080]); R.eq('ファイル名', r.names, ['見本_0m08s.png', '見本_0m08s.svg']); R.is('SVG には波形だけが入る', !r.svg); R.is('SVG の形が確認表示と同じ', r.big < .5, String(r.big));
  },
};
