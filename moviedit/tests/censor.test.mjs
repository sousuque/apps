// モザイク・ぼかしの「角のぼかし」
import { ready, reopen } from './lib.mjs';
export default {
  async 角のぼかし(R, open) {
    const p = await ready(open);
    // 下には、細かい白黒のしま（隠れていなければ、となりの画素との差が大きい）
    await p.ev(async () => {
      await T.fresh(); const c = new OffscreenCanvas(640, 360), x = c.getContext('2d'); for (let i = 0; i < 640; i += 4) { x.fillStyle = i % 8 ? '#fff' : '#000'; x.fillRect(i, 0, 4, 360); }
      const m = await T.add(new File([await c.convertToBlob()], 'stripe.png', { type: 'image/png' })); addClip(m, 0); zoomFit();
      const z = addGen('censor', { mode: 'fill' }, null, 0); Object.assign(z.censor, { color: '#ff0000', x: 320, y: 180, w: 200, h: 120, strength: 20 }); seekTo(1);
      T.row = async (y, x0, x1) => { const c = await T.still(1); return [...c.getContext('2d').getImageData(x0, y, x1 - x0, 1).data].filter((_, i) => i % 4 < 3); };
      T.all = async () => { const c = await T.still(1); return c.getContext('2d').getImageData(0, 0, 640, 360).data; };
    });
    const set = o => p.ev(o => { Object.assign(selClips()[0].censor, o); }, o);
    await set({ feather: 0 }); const hard = await p.ev(async () => { window.__a = await T.all(); const r = await T.row(180, 0, 640); return [r[219 * 3], r[219 * 3 + 1], r[221 * 3], r[221 * 3 + 1], r[419 * 3 + 1], r[421 * 3 + 1]]; });
    R.eq('0 のときは、今までどおり縁がくっきり', [hard[2], hard[3], hard[4]], [255, 0, 0]);
    // 欄から入れる
    await p.fill('[data-k="censor.feather"]', 40);
    const soft = await p.ev(async () => { const r = await T.row(180, 0, 640), a = x => { const s = []; for (let i = -4; i < 4; i++) s.push(r[(x + i) * 3 + 1]); return Math.round(100 - (Math.max(...s) - Math.min(...s)) / 2.55); }; return { fe: selClips()[0].censor.feather, at: [181, 190, 200, 210, 219, 230, 320, 420, 440, 459].map(a), out: a(170) }; });
    R.eq('値が入る', soft.fe, 40);
    R.is('外側へ向かって、だんだん薄くなる', [0, 1, 2, 3].every(i => soft.at[i] < soft.at[i + 1]) && soft.at[0] <= 3 && soft.at[9] <= 3 && Math.abs((soft.at[2] + soft.at[8]) / 2 - 45) < 15, soft); // 8px の窓で見るので、真ん中の値は左右で少しずれる
    R.is('範囲の中は、角まで隠れたまま', await p.ev(async () => { const d = await T.all(); let bad = 0; for (let y = 120; y < 240; y++) for (let x = 220; x < 420; x++) { const i = (y * 640 + x) * 4; if (d[i] < 250 || d[i + 1] > 5) bad++; } return bad === 0; }));
    R.is('ぼかしの外は変わらない', await p.ev(async () => { const d = await T.all(); for (let y = 0; y < 360; y++) for (let x = 0; x < 640; x++) if (x < 176 || x > 464 || y < 76 || y > 284) { const i = (y * 640 + x) * 4; if (d[i] !== __a[i] || d[i + 1] !== __a[i + 1]) return false; } return true; }));
    await p.shot('censor-fill');
    // モザイク・ぼかし・楕円でも、中は元の模様が見えない
    for (const [mode, form] of [['mosaic', 'rect'], ['blur', 'rect'], ['mosaic', 'ellipse'], ['blur', 'ellipse']]) {
      await set({ mode, form });
      R.is(`${mode}・${form}：中は隠れ、外は見える`, await p.ev(async () => { const r = await T.row(180, 0, 640), sw = (a, b) => { let m = 0; for (let x = a; x < b - 4; x++) m = Math.max(m, Math.abs(r[x * 3 + 1] - r[(x + 4) * 3 + 1])); return m; }; return sw(225, 415) < 40 && sw(100, 150) > 240 && sw(185, 200) > 60; }), await p.ev(() => T.row(180, 180, 230)));
    }
    await p.shot('censor-soft');
    // 画面の端にかかっても透けない
    await set({ mode: 'mosaic', form: 'rect', x: 30, y: 180, w: 100, h: 120, strength: 33 });
    R.is('画面の端のます目も透けない', await p.ev(async () => { const r = await T.row(180, 0, 78); let m = 0; for (let x = 0; x < 70; x++) m = Math.max(m, Math.abs(r[x * 3] - r[(x + 4) * 3])); return m < 60; }), await p.ev(() => T.row(180, 0, 78)));
    // 分割・保存・書き出し
    await set({ mode: 'fill', x: 320, w: 200 });
    await p.ev(() => { seekTo(2); splitAtPlayhead(); }); R.eq('分割した両方に残る', await p.ev(() => S.project.clips.filter(c => c.kind === 'censor').map(c => c.censor.feather)), [40, 40]);
    await reopen(p); R.eq('開き直しても残る', await p.ev(() => S.project.clips.filter(c => c.kind === 'censor').map(c => c.censor.feather)), [40, 40]);
    R.is('書き出した動画でも同じ', await p.ev(async () => { const c = await T.still(1), a = c.getContext('2d').getImageData(0, 180, 640, 1).data, f = await T.export({ mbps: 20 }), [o] = await T.frames(f, [1]), b = o.getContext('2d').getImageData(0, 180, 640, 1).data; let bad = 0; for (let x = 215; x < 425; x++) if (Math.abs(a[x * 4] - b[x * 4]) > 24 || Math.abs(a[x * 4 + 1] - b[x * 4 + 1]) > 24) bad++; return bad < 12; }));
  },
};
