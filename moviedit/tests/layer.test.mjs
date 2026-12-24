// 描画モードとマスク
import { ready, reopen, spot } from './lib.mjs';
// 下に 1 色、上に 1 色の絵を置く。T.pix(x, y) は、停止中の絵の画素
const setup = async (a, b) => {
  await T.fresh(); const A = await T.add(await T.image(a, 'under', 640, 360)), B = await T.add(await T.image(b, 'over', 640, 360));
  addClip(A, 0, 'v1'); addClip(B, 0, addTrack('video').id); window.top1 = ensureMotion(selClips()[0]); zoomFit(); seekTo(1); T.pix = async (x, y, t) => { const c = await T.still(t); return [...c.getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3); };
  T.out = async (t, x, y) => { const f = await T.export({ mbps: 20 }), [c] = await T.frames(f, [t]); return [...c.getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3); };
};
const near = (a, b, tol) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);
export default {
  async 描画モード(R, open) {
    const p = await ready(open); await p.ev(setup, '#c86432', '#64c896');
    const U = [200, 100, 50], O = [100, 200, 150], f = { multiply: (a, b) => a * b / 255, screen: (a, b) => 255 - (255 - a) * (255 - b) / 255, darken: Math.min, lighten: Math.max, difference: (a, b) => Math.abs(a - b), lighter: (a, b) => Math.min(255, a + b), overlay: (a, b) => (a < 128 ? 2 * a * b / 255 : 255 - 2 * (255 - a) * (255 - b) / 255), exclusion: (a, b) => a + b - 2 * a * b / 255, 'color-dodge': (a, b) => Math.min(255, a / (1 - b / 255)), 'color-burn': (a, b) => 255 - Math.min(255, (255 - a) / (b / 255)) };
    for (const [m, fn] of Object.entries(f)) { const got = await p.ev(async m => { top1.blend = m; return T.pix(320, 180); }, m); R.is(`${m} の色`, near(got, U.map((u, i) => fn(u, O[i])), 3), [got, U.map((u, i) => fn(u, O[i]))]); }
    // 不透明度と一緒に使う
    R.is('不透明度 50% の乗算', near(await p.ev(async () => { top1.blend = 'multiply'; top1.transform.opacity = 50; return T.pix(320, 180); }), U.map((u, i) => (u + u * O[i] / 255) / 2), 3));
    // インスペクターで選ぶ
    await p.ev(() => { delete top1.blend; top1.transform.opacity = 100; S.sel = new Set([top1.id]); renderSelection(); renderInspector(); });
    await p.ev(() => { const s = $('[data-k="blend"]'); s.scrollIntoView({ block: 'center' }); s.dispatchEvent(new Event('focus')); s.value = 'screen'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
    R.is('選ぶと変わる', near(await p.ev(() => T.pix(320, 180)), U.map((u, i) => f.screen(u, O[i])), 3)); await p.shot('blend');
    await p.key('Ctrl+Z'); R.eq('取り消すと標準に戻る', await p.ev(async () => [clipById(top1.id).blend ?? null, await T.pix(320, 180)]), [null, O]);
    // 書き出し・複合クリップ・トランジション
    await p.ev(() => { window.top1 = clipById(top1.id); top1.blend = 'multiply'; }); const mul = U.map((u, i) => f.multiply(u, O[i])); R.is('書き出しても同じ', near(await p.ev(() => T.out(1, 320, 180)), mul, 6));
    R.is('トランジションの始まりと終わりがつながる', await p.ev(async mul => {
      const near = (a, b, t) => a.every((v, i) => Math.abs(v - b[i]) <= t), out = [];
      for (const type of ['crossfade', 'wipeLeft', 'slideUp', 'zoom', 'blur', 'fadeBlack']) { S.project.transitions = []; const B2 = top1.B2 ||= (() => { const n = cloneClip(top1, { start: 5, blend: 'screen' }); S.project.clips.push(n); return n.id; })(), b = clipById(B2), under = clipsOn('v1')[0]; under.out = 10; putTransition(top1.trackId, top1, b, type, 1); const a0 = await T.pix(320, 180, 4.4), a1 = await T.pix(320, 180, 4.51), z1 = await T.pix(320, 180, 5.48), z0 = await T.pix(320, 180, 5.6); out.push([type, near(a0, a1, 14), near(z1, z0, 14), near(a0, mul, 3), a0, a1, z1, z0]); }
      window.__tr = out; S.project.transitions = []; removeClip(top1.B2); delete top1.B2; seekTo(1); return out.every(o => o[1] && o[2] && o[3]);
    }, mul), await p.ev(() => __tr));
    await p.ev(() => { S.sel = new Set([top1.id]); makeCompound('n'); }); R.is('複合クリップの中では、下がないのでそのままの色', near(await p.ev(() => T.pix(320, 180)), O, 2));
    await p.ev(() => { const c = S.project.clips.find(isSeqClip); ensureMotion(c); c.blend = 'multiply'; }); R.is('複合クリップそのものにも使える', near(await p.ev(() => T.pix(320, 180)), mul, 3));
    await reopen(p); R.is('開き直しても同じ', near(await p.ev(async () => { const c = await T.still(1); return [...c.getContext('2d').getImageData(320, 180, 1, 1).data].slice(0, 3); }), mul, 3));
  },

  async マスク(R, open) {
    const p = await ready(open), A = [255, 0, 0], B = [0, 0, 255]; await p.ev(setup, '#ff0000', '#0000ff');
    await p.ev(() => { S.sel = new Set([top1.id]); renderSelection(); renderInspector(); });
    await p.click('[data-maskadd="rect"]'); R.eq('はじめは、画面の半分の四角', await p.ev(() => { const m = clipById(top1.id).masks[0]; window.top1 = clipById(top1.id); return [m.form, m.x, m.y, m.w, m.h, !!maskSel]; }), ['rect', 0, 0, 320, 180, true]);
    await p.ev(() => { top1.masks[0].feather = 0; }); const row = xy => p.ev(async xy => { const o = []; for (const [x, y] of xy) o.push(await T.pix(x, y)); return o; }, xy);
    R.eq('中だけが見える', await row([[320, 180], [162, 180], [158, 180], [320, 92], [320, 88]]), [B, B, A, B, A]);
    await p.ev(() => T.still()); await p.shot('mask-rect');
    // プレビューの形を動かす
    const g = await p.box('#pv'), at = (x, y) => [g.x + x / 640 * g.w, g.y + y / 360 * g.h];
    await p.drag(at(320, 180), at(400, 180)); R.near('中をドラッグすると動く', await p.ev(() => [top1.masks[0].x, top1.masks[0].y]), [80, 0], 2); R.near('クリップは動かない', await p.ev(() => top1.transform.x), 320);
    await p.drag(at(560, 270), at(600, 300)); R.near('四隅で大きさが変わる', await p.ev(() => [top1.masks[0].w, top1.masks[0].h]), [400, 240], 4);
    await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); R.eq('取り消せる', await p.ev(() => { window.top1 = clipById(top1.id); return [top1.masks[0].x, top1.masks[0].w]; }), [0, 320]);
    // クリップと一緒に動く・回る・拡大する
    await p.ev(() => { Object.assign(top1.masks[0], { x: 0, y: 0, w: 200, h: 100, feather: 0 }); Object.assign(top1.transform, { x: 200, y: 180, rotation: 90, scale: 100 }); });
    R.eq('位置と回転に付いていく', await row([[200, 180], [200, 275], [200, 285], [245, 180], [255, 180]]), [B, B, A, B, A]);
    await p.ev(() => { Object.assign(top1.transform, { x: 320, y: 180, rotation: 0, scale: 200 }); }); R.eq('拡大すると、マスクも大きくなる', await row([[320, 180], [515, 180], [525, 180], [320, 275], [320, 285]]), [B, B, A, B, A]);
    // ぼかし・反転・いくつか重ねる
    await p.ev(() => { top1.transform.scale = 100; top1.masks[0].feather = 60; }); const soft = await row([[320, 180], [220, 180], [190, 180], [150, 180]]); R.is('境界のぼかしは、縁で半分', near(soft[0], B, 6) && near(soft[1], [128, 0, 128], 14) && soft[2][2] < 60 && soft[2][2] > 2 && near(soft[3], A, 2), soft);
    await p.ev(() => { Object.assign(top1.masks[0], { feather: 0, invert: true }); }); R.eq('反転すると、くり抜く', await row([[320, 180], [100, 100]]), [A, B]);
    await p.ev(() => { top1.masks[0].invert = false; top1.masks.push({ id: 'm2', form: 'ellipse', x: 200, y: 0, w: 100, h: 100, r: 0, feather: 0, expand: 0, opacity: 100 }, { id: 'm3', form: 'ellipse', x: 0, y: 0, w: 40, h: 40, r: 0, feather: 0, expand: 0, opacity: 100, invert: true }); });
    R.eq('足し合わせと、くり抜き', await row([[320, 180], [360, 180], [520, 180], [565, 225], [440, 180]]), [A, B, B, A, A]);
    await p.ev(() => { top1.masks = [{ id: 'q', form: 'path', x: 0, y: 0, w: 200, h: 200, r: 0, feather: 0, expand: 0, opacity: 100, pts: [[0, -.5], [.5, .5], [-.5, .5]] }]; }); R.eq('自由な形（三角）', await row([[320, 200], [320, 90], [240, 100], [400, 100], [250, 270]]), [B, B, A, A, B]);
    await p.ev(() => { top1.masks[0].expand = 20; }); R.eq('広げる', (await row([[320, 292], [320, 305]])), [B, A]); await p.ev(() => { top1.masks[0].expand = -20; }); R.eq('縮める', (await row([[320, 265], [320, 255]])), [A, B]);
    // 点を足す・動かす
    await p.ev(() => { top1.masks[0].expand = 0; maskSel = { id: top1.id, i: 0 }; S.sel = new Set([top1.id]); renderInspector(); renderSelection(); return T.still(); });
    await p.dbl(...at(320, 280)); R.eq('線の上のダブルクリックで点が増える', await p.ev(() => top1.masks[0].pts.length), 4);
    await p.drag(at(320, 280), at(320, 220)); R.near('点を動かすと、形がへこむ', await p.ev(() => top1.masks[0].pts[2]), [0, .2], .03); R.eq('へこんだ所は見えない', await row([[320, 260], [320, 200]]), [A, B]); await p.shot('mask-path');
    await p.dbl(...at(320, 220)); R.eq('点のダブルクリックで消える', await p.ev(() => top1.masks[0].pts.length), 3);
    // キーフレームと、マスクを消したときの番号
    await p.ev(() => { top1.masks = [{ id: 'a', form: 'rect', x: 0, y: 0, w: 60, h: 60, r: 0, feather: 0, opacity: 100 }, { id: 'b', form: 'rect', x: 0, y: 0, w: 100, h: 100, r: 0, feather: 0, opacity: 100 }]; top1.keyframes = { 'masks.1.x': [{ s: 0, v: -200, ease: 'linear' }, { s: 2, v: 200, ease: 'linear' }] }; });
    R.eq('キーフレームで動く', [await p.ev(() => T.pix(130, 180, 0)), await p.ev(() => T.pix(130, 180, 1)), await p.ev(() => T.pix(520, 180, 2))], [B, A, B]);
    await p.ev(() => dropMask(top1, 0)); R.eq('前のマスクを消しても、動きが付いていく', [await p.ev(() => Object.keys(top1.keyframes)), await p.ev(() => T.pix(520, 180, 2)), await p.ev(() => T.pix(320, 180, 2))], [['masks.0.x'], B, A]);
    await p.ev(() => { seekTo(1); S.sel = new Set([top1.id]); splitAtPlayhead(); }); R.eq('分割しても、続きから動く', [await p.ev(() => T.pix(320, 180, 1)), await p.ev(() => T.pix(520, 180, 2))], [B, B]);
    // 効果だけの貼り付け・保存・書き出し・文字
    R.eq('効果だけを貼り付け', await p.ev(() => { const [a, b] = clipsOn(top1.trackId); delete b.masks; b.keyframes = {}; pasteAttrsTo({ ...JSON.parse(JSON.stringify(a)) }, b, new Set(['masks'])); return [b.masks.length, Object.keys(b.keyframes)]; }), [1, ['masks.0.x']]);
    await p.ev(() => { undo(); }); R.is('書き出しても同じ', near(await p.ev(() => T.out(0, 130, 180)), B, 12) && near(await p.ev(() => T.out(0, 320, 180)), A, 12));
    await reopen(p); R.eq('開き直しても残る', await p.ev(() => S.project.clips.filter(c => c.masks).length), 1);
    await p.ev(async () => { S.project.clips = S.project.clips.filter(c => c.trackId === 'v1'); addGen('text', { preset: 'title', content: '■■■' }, null, 0); const g = selClips()[0]; g.anim.in.type = g.anim.out.type = 'none'; g.masks = [{ id: 'z', form: 'rect', x: -100, y: 0, w: 200, h: 400, r: 0, feather: 0, opacity: 100 }]; g.text.color = '#ffffff'; T.pix = async (x, y, t) => [...(await T.still(t)).getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3); });
    R.eq('文字にも使える', [await p.ev(() => T.pix(310, 185, 1)), await p.ev(() => T.pix(330, 185, 1))], [[255, 255, 255], A]);
  },
};
