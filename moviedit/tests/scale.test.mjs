// プレビュー画質や書き出しの大きさが変わっても、同じ見た目になることを確かめる。効果を足したら、LOOKS に足す
import { ready } from './lib.mjs';
// 名前 → 作品を用意する関数（ページの中で動く）。v は細かい模様の絵のクリップ、g は文字のクリップ（使うときは g.disabled = false にする。
// 文字は、小さく描くと形そのものが変わるので、1/4 の画質では比べない）
export const LOOKS = {
  ぼかし: () => { v.filters.blur = 14; },
  ぼかしと色温度: () => { v.filters.blur = 14; v.filters.temperature = 30; },
  '拡大した絵のぼかし': () => { v.filters.blur = 10; v.transform.scale = 170; },
  背景ぼかし埋め: () => { v.fit = 'blurFill'; v.crop.left = v.crop.right = 0; v.transform.scale = 70; },
  文字の影: () => { v.transform.opacity = 30; g.disabled = false; g.text.shadow = { color: '#ff0000', opacity: 100, blur: 24, dist: 26 }; },
  複合クリップの中のぼかし: () => { v.filters.blur = 14; S.sel = new Set([v.id]); makeCompound('n'); },
  小さくした複合クリップの中の影: () => { g.disabled = false; g.text.shadow = { color: '#ff0000', opacity: 100, blur: 24, dist: 26 }; S.sel = new Set([v.id, g.id]); makeCompound('n'); const c = S.project.clips.find(isSeqClip); ensureMotion(c); c.transform.scale = 48; },
  モザイク: () => { addGen('censor', { mode: 'blur' }, null, 0); Object.assign(selClips()[0].censor, { strength: 20, feather: 30 }); },
  マスク: () => { v.masks = [{ id: 'a', form: 'ellipse', x: -60, y: 20, w: 300, h: 200, r: 30, feather: 60, expand: 10, opacity: 80 }, { id: 'b', form: 'path', x: 150, y: 0, w: 160, h: 200, r: 0, feather: 20, expand: 12, opacity: 100, smooth: true, pts: [[0, -.5], [.5, .5], [-.5, .5]] }]; v.transform.scale = 130; },
  カーブとホイール: () => { v.grade = { curve: { m: [[0, 0], [.4, .6], [1, 1]] }, wheel: { gamma: [.3, -.2, 0] } }; },
  シャープ: () => { v.grade = { sharp: 60, sharpR: 8 }; },
  クロマキー: () => { v.key = { color: '#203050', tol: 25, soft: 15, shade: 40, spill: 50, choke: 40 }; S.project.settings.background = '#ffffff'; },
  揺れとモーションブラー: () => { v.fx = { shake: { amount: 40, speed: 6, rot: 20, fit: true, seed: 3 }, mblur: { angle: 360 } }; },
  グリッチ: () => { v.fx = { glitch: { amount: 50, speed: 10, split: 60, lines: 40, seed: 5 } }; },
  '調整レイヤーのぼかしと拡大した揺れ': () => { const a = addGen('adjust'); a.filters.blur = 12; a.fx = { shake: { amount: 20, speed: 4, rot: 0, fit: false, seed: 2 } }; a.masks = [{ id: 'a', form: 'rect', x: 40, y: 0, w: 400, h: 240, r: 0, feather: 40, opacity: 100 }]; },
  手ぶれ補正: () => { const r = new Float32Array(50); for (let i = 0; i < 10; i++) r.set([i * .3, .03 * (i % 2), -.02 * (i % 3), .02 * (i % 2), 0], i * 5); stabRt.set('stabtest', r); v.stab = { file: 'stabtest', media: v.mediaId, a: 0, b: 3, smooth: 30, limit: 130 }; },
  描画モード: () => { addGen('shape', { shape: 'ellipse' }, null, 0); const s = selClips()[0]; s.anim.in.type = 'none'; s.blend = 'multiply'; s.shape.fill = '#80c0ff'; },
  トランジション: () => { putTransition(v.trackId, null, v, 'blur', 4); seekTo(1); },
};
export const setup = async () => {
  // 絵を縮めて比べる（大きさ 160×90）
  T.small = src => { let c = src, w = src.width, h = src.height; for (; ;) { const nw = Math.max(160, w >> 1), nh = Math.max(90, h >> 1), n = new OffscreenCanvas(nw, nh), x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, nw, nh); c = n; w = nw; h = nh; if (w === 160) break; } return c.getContext('2d').getImageData(0, 0, 160, 90).data; };
  // 違いの平均と、いちばん違うます目（5×5 画素の平均どうし。文字の縁のギザギザは、大きさが変われば必ず変わるので、ならして比べる）
  T.diff = (a, b) => { let s = 0, m = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); for (let y = 0; y < 90; y += 5) for (let x = 0; x < 160; x += 5) for (let c = 0; c < 3; c++) { let d = 0; for (let v = 0; v < 5; v++) for (let u = 0; u < 5; u++) { const i = ((y + v) * 160 + x + u) * 4 + c; d += a[i] - b[i]; } m = Math.max(m, Math.abs(d) / 25); } return [+(s / a.length * 4 / 3).toFixed(2), +m.toFixed(1)]; };
  T.big = async (w, h, t = S.t) => { const c = new OffscreenCanvas(w, h), rd = new Map(); await renderExportFrame(c.getContext('2d'), w, h, t, 'contain', rd); for (const r of rd.values()) r.close(); return c; };
  T.scene = async fn => {
    await T.fresh(); const c = new OffscreenCanvas(640, 360), x = c.getContext('2d'); x.fillStyle = '#203050'; x.fillRect(0, 0, 640, 360);
    for (let i = 0; i < 8; i++) { x.fillStyle = `hsl(${i * 45} 80% 55%)`; x.fillRect(i * 80 + 8, 40 + i * 12, 48, 152); } x.fillStyle = "#fff"; x.fillRect(120, 248, 400, 20); // 1/4 に縮めても、境目が画素の途中に来ない位置にする
    const m = await T.add(new File([await c.convertToBlob()], 'pat.png', { type: 'image/png' })); addClip(m, 0); window.v = ensureMotion(selClips()[0]); addGen('text', { preset: 'title', content: 'ABC' }, null, 0); window.g = selClips()[0]; g.anim.in.type = g.anim.out.type = 'none'; g.disabled = true; seekTo(1);
    await (0, eval)('window.__e')(`(${fn})()`); afterEdit();
  };
  T.looks = async () => {
    const o = {}; setQuality(1); const one = T.small(await T.still()); for (const q of [.5, .25]) { setQuality(q); o['画質 ' + q] = T.diff(one, T.small(await T.still())); } setQuality(1);
    o.書き出し同じ = T.diff(one, T.small(await T.big(640, 360))); o.書き出し2倍 = T.diff(one, T.small(await T.big(1280, 720))); o.書き出し半分 = T.diff(one, T.small(await T.big(320, 180))); return o;
  };
};
export default {
  async 大きさによらない見た目(R, open) {
    const p = await ready(open); await p.ev(setup);
    for (const [name, fn] of Object.entries(LOOKS)) {
      await p.ev(async s => { await T.scene(s); }, String(fn));
      const r = await p.ev(() => T.looks()), text = /g\.disabled = false/.test(fn);
      if (text) delete r['画質 0.25']; // グリッチのざらつきは画素ごとの乱れなので、大きさが違えばそろわない。濃さが同じことだけを見る
      R.is(name, Object.values(r).every(([a, m]) => (name === 'グリッチ' ? a < 3 && m < 15 : a < 1 && m < (text ? 17 : 10))) && r.書き出し同じ[0] === 0, r); if (process.env.V) console.log('  ', name, JSON.stringify(r));
    }
  },
};
