// トーンカーブ・カラーホイール・シャープ・.cube・クロマキー
import { ready, reopen, menu, spot } from './lib.mjs';
const near = (a, b, tol = 2) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);
const setup = async () => {
  // 左から、色の並んだ絵。T.sw(i) は i 番目の色
  await T.fresh(); window.COL = ['#000000', '#404040', '#808080', '#c0c0c0', '#ffffff', '#c04020', '#20a040', '#3050c0'];
  const c = new OffscreenCanvas(640, 360), x = c.getContext('2d'); COL.forEach((k, i) => { x.fillStyle = k; x.fillRect(i * 80, 0, 80, 360); });
  addClip(await T.add(new File([await c.convertToBlob()], 'sw.png', { type: 'image/png' })), 0); window.vv = ensureMotion(selClips()[0]); zoomFit(); seekTo(1); renderInspector();
  T.sw = async (i, t) => [...(await T.still(t)).getContext('2d').getImageData(i * 80 + 40, 180, 1, 1).data].slice(0, 3); T.all8 = async () => { const o = []; for (let i = 0; i < 8; i++) o.push(await T.sw(i)); return o; };
};
export default {
  async カーブとホイール(R, open) {
    const p = await ready(open); await p.ev(setup);
    const base = await p.ev(() => T.all8()), set = g => p.ev(async g => { vv.grade = g; return T.all8(); }, g);
    let r = await set({ curve: { m: [[0, 0], [.5, .75], [1, 1]] } }); R.is('全体のカーブ：中間が明るくなり、両端は同じ', near(r[0], [0, 0, 0]) && near(r[4], [255, 255, 255]) && near(r[2], [191, 191, 191], 3) && r[1][0] > 80 && r[3][0] > 210, r);
    r = await set({ curve: { r: [[0, 0], [1, .5]] } }); R.is('赤のカーブは、赤だけに効く', near(r[4], [128, 255, 255], 2) && near(r[7], [24, 80, 192], 2), [r[4], r[7]]);
    r = await set({ curve: { m: [[0, 1], [1, 0]] } }); R.is('逆さの線で、明暗が反転する', near(r[0], [255, 255, 255]) && near(r[4], [0, 0, 0]) && near(r[5], [63, 191, 223], 2), r);
    r = await set({ wheel: { lift: [0, 0, .3] } }); R.is('シャドウを上げると、黒が明るくなり、白は変わらない', r[0][0] > 15 && near(r[4], [255, 255, 255], 1), r);
    r = await set({ wheel: { gain: [0, 0, -.5] } }); R.is('ハイライトを下げると、白が暗くなり、黒は変わらない', near(r[0], [0, 0, 0], 1) && near(r[4], [179, 179, 179], 3), r);
    r = await set({ wheel: { gamma: [0, 0, .5] } }); R.is('ミッドトーンは、両端を変えずに中間を明るくする', near(r[0], [0, 0, 0], 1) && near(r[4], [255, 255, 255], 1) && r[2][0] > 160, r);
    r = await set({ wheel: { gamma: [0, .5, 0] } }); R.is('上（赤の向き）に引くと、中間が赤くなる', r[2][0] > r[2][1] + 30 && r[2][0] > r[2][2] + 20, r[2]); r = await set({ wheel: { gamma: [.5, 0, 0] } }); R.is('右（青の向き）に引くと、中間が青くなる', r[2][2] > r[2][0] + 20 && r[2][2] > r[2][1] + 20, r[2]);
    R.is('何もしなければ、もとのまま', JSON.stringify(await set({ wheel: { lift: [0, 0, 0] }, curve: { m: [[0, 0], [.5, .5], [1, 1]] } })) === JSON.stringify(base));
    // 画面で操作する
    await p.ev(() => { delete vv.grade; S.sel = new Set([vv.id]); renderInspector(); T.still(); });
    const b = await p.box('#curveCv'), at = (u, v) => [b.x + 8 + u * (b.w - 16), b.y + b.h - 8 - v * (b.h - 16)];
    await p.drag(at(.5, .5), at(.5, .75)); R.near('線を押してドラッグすると、点ができて動く', await p.ev(() => vv.grade.curve.m[1]), [.5, .75], .02); R.is('絵も変わる', near(await p.ev(() => T.sw(2)), [191, 191, 191], 5)); await p.shot('curve');
    const b2 = await p.box('#curveCv'), at2 = (u, v) => [b2.x + 8 + u * (b2.w - 16), b2.y + b2.h - 8 - v * (b2.h - 16)]; await p.dbl(...at2(.5, .75)); R.eq('点のダブルクリックで消え、何も残らない', await p.ev(() => vv.grade ?? null), null);
    await p.key('Ctrl+Z'); R.is('取り消すと戻る', await p.ev(() => { window.vv = clipById(vv.id); return vv.grade.curve.m.length === 3; })); await p.ev(() => { edit('t', () => { delete vv.grade; }); });
    const w = await p.box('.wheel[data-wheel="gain"]'); await p.drag([w.x + w.w / 2, w.y + w.h / 2], [w.x + w.w / 2, w.y + w.h * .1]); const g = await p.ev(() => vv.grade.wheel.gain); R.is('丸の中のドラッグで、赤の向きに足される', g[1] > .15 && Math.abs(g[0]) < .02, g); await p.ev(() => T.still()); await p.shot('wheel');
    const w2 = await p.box('.wheel[data-wheel="gain"]'); await p.dbl(w2.x + w2.w / 2, w2.y + w2.h / 2); R.eq('ダブルクリックで戻る', await p.ev(() => vv.grade ?? null), null);
    // 書き出し・保存・分割・効果の貼り付け・複合クリップ
    await p.ev(() => edit('t', () => { vv.grade = { curve: { m: [[0, .1], [.5, .7], [1, .9]] }, wheel: { lift: [.2, 0, .1] } }; })); const now = await p.ev(() => T.all8());
    const ex = await p.ev(async () => { const f = await T.export({ mbps: 20 }), [c] = await T.frames(f, [1]), k = c.getContext('2d'); return COL.map((_, i) => [...k.getImageData(i * 80 + 40, 180, 1, 1).data].slice(0, 3)); }); R.is('書き出しても同じ', ex.every((c, i) => near(c, now[i], 6)), [ex, now]);
    R.is('PNG・複合クリップでも同じ', await p.ev(async now => { __made.length = 0; await exportFramePng(); const b = await createImageBitmap(__made[0]), k = new OffscreenCanvas(640, 360).getContext('2d'); k.drawImage(b, 0, 0); const png = COL.map((_, i) => [...k.getImageData(i * 80 + 40, 180, 1, 1).data].slice(0, 3)); S.sel = new Set([vv.id]); makeCompound('n'); const nest = await T.all8(); undo(); window.vv = clipById(vv.id); return JSON.stringify([png, nest]) === JSON.stringify([now, now]); }, now));
    R.eq('効果だけを貼り付け', await p.ev(() => { const n = cloneClip(vv, { start: 6 }); delete n.grade; pasteAttrsTo(vv, n, new Set(['grade'])); return JSON.stringify(n.grade) === JSON.stringify(vv.grade); }), true);
    await reopen(p); R.eq('開き直しても同じ', await p.ev(async () => { const o = []; const k = (await T.still(1)).getContext('2d'); for (let i = 0; i < 8; i++) o.push([...k.getImageData(i * 80 + 40, 180, 1, 1).data].slice(0, 3)); return o; }), now);
  },

  async シャープ(R, open) {
    const p = await ready(open);
    const r = await p.ev(async () => {
      await T.fresh(); const c = new OffscreenCanvas(640, 360), x = c.getContext('2d'); x.fillStyle = '#606060'; x.fillRect(0, 0, 320, 360); x.fillStyle = '#a0a0a0'; x.fillRect(320, 0, 320, 360); addClip(await T.add(new File([await c.convertToBlob()], 'e.png', { type: 'image/png' })), 0); const v = ensureMotion(selClips()[0]); renderInspector();
      const row = async () => { const d = (await T.still(1)).getContext('2d').getImageData(310, 100, 20, 1).data; return Array.from({ length: 20 }, (_, i) => d[i * 4]); }, a = await row(); v.grade = { sharp: 100, sharpR: 3 }; const b = await row(); v.grade.sharp = 200; const d = await row(); return { a, b, d };
    });
    R.is('境目の明るい側がより明るく、暗い側がより暗くなる', r.b[9] < r.a[9] - 8 && r.b[10] > r.a[10] + 8 && r.b[0] === r.a[0] && r.b[19] === r.a[19], r); R.is('強くするほど差が開く', r.d[9] < r.b[9] - 5 && r.d[10] > r.b[10] + 5, r);
    await p.fill('[data-k="grade.sharp"]', 0); R.eq('0 にすると、項目が残らない', await p.ev(() => S.project.clips[0].grade ?? null), null); await p.fill('[data-k="grade.sharp"]', 80); R.eq('欄から入れる', await p.ev(() => S.project.clips[0].grade.sharp), 80);
  },

  async cubeファイル(R, open) {
    const p = await ready(open); await p.ev(setup); const base = await p.ev(() => T.all8());
    const cube = (n, f, head = '') => p.ev(async (n, src, head) => { const f = (0, eval)(src); let s = head + `LUT_3D_SIZE ${n}\n`; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) s += f(r / (n - 1), g / (n - 1), b / (n - 1)).map(v => v.toFixed(6)).join(' ') + '\n'; await importFiles([new File([s], 'look.cube')]); const l = S.project.luts.at(-1); vv.filters.lut = l.id; vv.filters.lutAmount = 100; return { name: l.name, size: lutRt.get(l.file).size, got: await T.all8() }; }, n, String(f), head);
    let r = await cube(17, (r, g, b) => [r, g, b], 'TITLE "そのまま"\n# 注\n\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n'); R.is('何も変えない表なら、色は変わらない', r.got.every((c, i) => near(c, base[i], 1)) && r.name === 'look' && r.size === 17, r);
    r = await cube(33, (r, g, b) => [b, r, g]); R.is('色の入れ替え', r.got.every((c, i) => near(c, [base[i][2], base[i][0], base[i][1]], 1)), r.got);
    r = await cube(2, (r, g, b) => [r / 2, g / 2, b / 2]); R.is('いちばん小さい表', near(r.got[4], [128, 128, 128], 1), r.got);
    r = await cube(9, (r, g, b) => [r, g, b], 'DOMAIN_MAX 2 2 2\n'); R.is('入力の範囲（DOMAIN）が 0〜2 の表', near(r.got[4], [128, 128, 128], 1) && near(r.got[2], [64, 64, 64], 1), r.got);
    const one = await p.ev(async () => { const n = 256; let s = `LUT_1D_SIZE ${n}\n`; for (let i = 0; i < n; i++) { const v = i / (n - 1); s += `${1 - v} ${v * v} ${v}\n`; } await importFiles([new File([s], 'one.CUBE')]); vv.filters.lut = S.project.luts.at(-1).id; return T.all8(); }); R.is('1 本ずつの表（1D）', near(one[4], [0, 255, 255], 2) && near(one[2], [127, 64, 128], 2), one);
    const n = await p.ev(() => S.project.luts.length), bad = await p.ev(async () => { const o = []; for (const s of ['', 'LUT_3D_SIZE 3\n0 0 0\n', 'LUT_3D_SIZE 2\n' + '0 0 x\n'.repeat(8), 'LUT_3D_SIZE 9999\n', 'こんにちは']) { $('#toasts').textContent = ''; await importFiles([new File([s], 'bad.cube')]); o.push($('#toasts').textContent.includes('読めませんでした')); } return o; }); R.eq('壊れたファイルは、理由を出して入れない', [bad, await p.ev(() => S.project.luts.length)], [[true, true, true, true, true], n]);
    await p.ev(() => { $('[data-tab="fx"]').click(); }); await p.shot('cube'); R.is('「エフェクト」に並ぶ', await p.ev(() => $$('#binFx [data-fx^="lut:"]').length === S.project.luts.length && !!$('#binFx [data-act="importCube"]')));
    // ファイルに入れて、開き直しても同じ色
    const now = await p.ev(() => T.all8()); R.is('プロジェクトファイルに入り、開いても同じ色', JSON.stringify(await p.ev(async () => { __made.length = 0; saveProjectFile(); const f = __made[0], m = S.project.media[0], file = mediaRt.get(m.id).file; clearLuts(); await openProjectFile(f); await relinkFiles([file]); if (dlg.open) dlg.close(); return T.all8(); })) === JSON.stringify(now));
  },

  async クロマキー(R, open) {
    const p = await ready(open);
    // 緑の背景（右へ行くほど暗い）に、人の代わりの肌色の四角と、背景の緑が少し映った灰色の四角。下には赤い絵
    await p.ev(async () => {
      await T.fresh(); const c = new OffscreenCanvas(640, 360), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 640, 0); g.addColorStop(0, '#10c040'); g.addColorStop(1, '#0a7828'); x.fillStyle = g; x.fillRect(0, 0, 640, 360); x.fillStyle = '#d8a080'; x.fillRect(200, 100, 100, 260); x.fillStyle = '#88a88c'; x.fillRect(340, 100, 100, 260); x.fillStyle = '#ffffff'; x.fillRect(480, 200, 60, 60); x.fillStyle = '#101010'; x.fillRect(560, 200, 60, 60);
      const G = await T.add(new File([await c.convertToBlob()], 'green.png', { type: 'image/png' })), U = await T.add(await T.image('#ff0000', 'red', 640, 360)); addClip(U, 0, 'v1'); addClip(G, 0, addTrack('video').id); window.kk = ensureMotion(selClips()[0]); zoomFit(); seekTo(1); renderInspector(); T.px3 = async (x, y) => [...(await T.still(1)).getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3); T.many = async () => { const o = {}; for (const [k, x, y] of [['左', 30, 40], ['右', 620, 40], ['肌', 250, 200], ['灰', 390, 200], ['白', 510, 230], ['黒', 590, 230]]) o[k] = await T.px3(x, y); return o; }; await T.still();
    });
    await p.click('[data-keyon]'); await p.until(() => !!clipById(kk.id).key); const col = await p.ev(() => { window.kk = clipById(kk.id); return kk.key.color; }); R.is('はじめに、端に多い緑を選ぶ', parseInt(col.slice(3, 5), 16) > 130 && parseInt(col.slice(1, 3), 16) < 40, col);
    let r = await p.ev(() => T.many()); R.is('背景が抜けて、下の赤が見える（暗い右側も）', near(r.左, [255, 0, 0], 3) && near(r.右, [255, 0, 0], 3), r); R.is('肌・白・黒は残る', near(r.肌, [216, 160, 128], 10) && near(r.白, [255, 255, 255], 4) && near(r.黒, [16, 16, 16], 6), r); R.is('映り込んだ緑が取れて、灰色に近づく', r.灰[1] - (r.灰[0] + r.灰[2]) / 2 < 12 && r.灰[1] > 120, r.灰); await p.shot('key');
    // 影も抜く を 0 にすると、暗い所が残る
    await p.fill('[data-k="key.shade"]', 0); await p.fill('[data-k="key.tol"]', 8); await p.fill('[data-k="key.soft"]', 2); r = await p.ev(() => T.many()); R.is('「影も抜く」と「範囲」を下げると、背景の暗い所が残る', !near(r.右, [255, 0, 0], 40), r);
    await p.ev(() => { edit('t', () => { Object.assign(kk.key, { shade: 40, tol: 25, soft: 15 }); }); });
    // 白黒の表示は、画面だけ
    await p.click('[data-keyview]'); r = await p.ev(() => T.many()); R.is('抜け具合を白黒で見る', near(r.左, [0, 0, 0], 3) && near(r.肌, [255, 255, 255], 3), r); const ex = await p.ev(async () => { const f = await T.export({ mbps: 20 }), [c] = await T.frames(f, [1]), k = c.getContext('2d'); return [[30, 40], [250, 200]].map(([x, y]) => [...k.getImageData(x, y, 1, 1).data].slice(0, 3)); }); R.is('書き出しには出ず、抜けた絵になる', near(ex[0], [255, 0, 0], 8) && near(ex[1], [216, 160, 128], 14), ex); await p.click('[data-keyview]');
    // プレビューから選ぶ
    await p.ev(() => edit('t', () => { kk.key.color = '#0000ff'; })); await p.click('[data-keypick]'); const b = await p.box('#pv'); await p.ev(() => T.still()); await p.click(b.x + b.w * .1, b.y + b.h * .1); const c2 = await p.ev(() => { window.kk = clipById(kk.id); return kk.key.color; }); R.is('押した所の色になる', near([1, 3, 5].map(i => parseInt(c2.slice(i, i + 2), 16)), [15, 185, 62], 6), c2); r = await p.ev(() => T.many()); R.is('選んだ色で抜ける', near(r.左, [255, 0, 0], 3), r);
    // 色の補正は、抜いたあとの絵にかかる
    await p.ev(() => { kk.filters.hue = 120; kk.filters.temperature = 40; }); r = await p.ev(() => T.many()); R.is('色を変えても、抜け方は変わらない', near(r.左, [255, 0, 0], 3) && !near(r.肌, [216, 160, 128], 10), r); await p.ev(() => { kk.filters.hue = 0; kk.filters.temperature = 0; });
    // 動画・複合クリップ・トランジション・貼り付け
    R.is('複合クリップにしても同じ', await p.ev(async () => { const a = JSON.stringify(await T.many()); S.sel = new Set([kk.id]); makeCompound('n'); const b = JSON.stringify(await T.many()); undo(); window.kk = clipById(kk.id); return a === b; }));
    R.is('トランジションの途中でも、背景は抜けたまま', near(await p.ev(async () => { putTransition(kk.trackId, null, kk, 'crossfade', 3); const c = await T.px3(30, 40); S.project.transitions = []; return c; }), [255, 0, 0], 3));
    await p.ev(() => { S.sel = new Set([kk.id]); renderInspector(); }); await p.click('[data-keyoff]'); R.eq('外すと、もとに戻る', [await p.ev(() => clipById(kk.id).key ?? null), near(await p.ev(() => T.px3(30, 40)), [16, 188, 63], 5)], [null, true]);
  },
};
