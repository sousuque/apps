// 鉛筆・ぼかし・シャープ・指先・グラデーション・多角形のなげなわ・色域指定・選択範囲の拡張と縮小
import { ready, at, menu, wait } from '../lib.mjs';

const tool = (p, id) => p.click(`#toolbar [data-tool="${id}"]`);
const px = (p, x, y) => p.ev((x, y) => K.px(K.art(), x, y), x, y);
const sel = (p, x, y) => p.ev((x, y) => { const s = S.psel; return s ? s.canvas.getContext('2d').getImageData(Math.round((x - s.x) * s.k), Math.round((y - s.y) * s.k), 1, 1).data[3] : -1; }, x, y);
const image = p => p.ev(async () => { fitAll(); const a = K.asset(400, 300, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 300); x.fillStyle = '#000'; x.fillRect(200, 0, 200, 300); x.fillStyle = '#e60012'; x.fillRect(40, 40, 80, 80); x.fillStyle = '#f05050'; x.fillRect(40, 180, 80, 80); }); await imagesReady(); return K.add('image', { asset: a, x: 200, y: 150, w: 400, h: 300, ix: 0, iy: 0, iw: 400, ih: 300 }); });

export default {
  '鉛筆で描いた線が、なめらかなパスになる': async (R, open) => {
    const p = await ready(open); await p.ev(() => { fitAll(); Object.assign(PAINT.pencil, { smooth: 40, width: 4, color: '#1f4d5c' }); }); await p.key('N'); R.eq('N で鉛筆', await p.ev(() => S.tool), 'pencil');
    const wave = []; for (let i = 0; i <= 40; i++) wave.push(await at(p, 100 + i * 12, 250 + Math.sin(i / 40 * Math.PI * 2) * 100 + (i % 2 ? 1.5 : -1.5)));
    await p.drag(wave[0], wave[40], { via: wave.slice(1, 40), steps: 2, gap: 2, hold: q => q.shot('pencil-draw') });
    let n = await p.ev(() => { const n = K.sel(), s = n.sub[0]; return { type: n.type, pts: s.pts.length, closed: s.closed, smooth: s.pts.filter(a => a.t === 's').length, sw: n.strokes[0].width, col: n.strokes[0].color, fills: n.fills.length, hist: S.hist[S.hi].label, b: bounds(n), tool: S.tool }; });
    R.is('手ぶれのある 80 点が、少ない点のなめらかな線になる', n.type === 'path' && n.pts <= 9 && n.smooth >= n.pts - 2 && !n.closed, n); R.is('太さと色・位置', n.sw === 4 && n.col === '#1f4d5c' && n.fills === 0 && Math.abs(n.b.x - 100) < 4 && Math.abs(n.b.h - 200) < 12, n.b); R.eq('続けて描ける', n.tool, 'pencil');
    // 端から続きを描く
    const e = await p.ev(() => { const n = K.sel(), s = n.sub[0].pts, q = toDoc(n, s[s.length - 1].x, s[s.length - 1].y); return [q.x, q.y]; }); await p.drag(await at(p, ...e), await at(p, 700, 400), { via: [await at(p, 640, 330)] }); R.is('パスの端から描くと、続きになる', await p.ev(() => artboards()[0].children.length === 1 && S.hist[S.hi].label === 'パスを延長' && bounds(K.sel()).w > 590));
    // 角のある形を閉じる
    await p.key('Ctrl+Shift+A'); await p.key('N'); await p.drag(await at(p, 100, 420), await at(p, 101, 422), { via: [await at(p, 250, 420), await at(p, 250, 550), await at(p, 100, 550)], steps: 12 }); n = await p.ev(() => { const s = K.sel().sub[0]; return { closed: s.closed, pts: s.pts.length, corners: s.pts.filter(a => a.t === 'c').length }; }); R.is('始点の近くで離すと閉じ、四角の角が残る', n.closed && n.corners >= 3 && n.pts <= 8, n);
    // ペンの筆圧
    await p.key('Ctrl+Shift+A'); await p.key('N'); await p.mouse('mouseMoved', ...await at(p, 350, 480), { pen: true }); await p.mouse('mousePressed', ...await at(p, 350, 480), { pen: true, force: .1 }); for (let i = 1; i <= 30; i++) { await p.mouse('mouseMoved', ...await at(p, 350 + i * 10, 480), { pen: true, down: true, force: .1 + Math.sin(i / 30 * Math.PI) * .8 }); await wait(4); } await p.mouse('mouseReleased', ...await at(p, 650, 480), { pen: true });
    await wait(60); const w = await p.ev(() => (K.sel().strokes[0].widths || []).map(w => w.l)); R.is('筆圧が、線の幅の変化になる', w.length === 13 && w[6] > w[0] * 2 && w[6] > w[12] * 2, w); await p.shot('pencil');
    await p.key('Ctrl+Z'); R.eq('取り消し', await p.ev(() => artboards()[0].children.length), 2);
  },
  'ぼかし・シャープ・指先': async (R, open) => {
    const p = await ready(open); await image(p); await p.ev(() => Object.assign(PAINT.focus, { size: 60, hardness: .6, strength: .8, mode: 'blur' })); await tool(p, 'focus');
    await p.drag(await at(p, 400, 200), await at(p, 400, 260)); let a = await px(p, 397, 230), b = await px(p, 403, 230), c = await px(p, 397, 400); R.is('なぞった所だけ、境目がぼける', a[0] < 220 && a[0] > 100 && b[0] > 30 && b[0] < 160 && c[0] === 255, [a, b, c]); await p.shot('focus-blur');
    await p.pick('#ctxOpts select[aria-label="ツールの種類"]', 'sharpen'); await p.drag(await at(p, 400, 200), await at(p, 400, 260)); const d = await px(p, 394, 230), e = await p.ev(() => S.hist[S.hi].label); R.is('シャープで、境目の差が大きくなる', (await px(p, 397, 230))[0] > a[0] && (await px(p, 403, 230))[0] < b[0] && e === 'シャープ', [d, a, await px(p, 397, 230), b, await px(p, 403, 230)]);
    await p.pick('#ctxOpts select[aria-label="ツールの種類"]', 'smudge'); await p.ev(() => { PAINT.focus.size = 40; }); await p.drag(await at(p, 440, 380), await at(p, 340, 380), { steps: 20 }); R.is('指先で、黒が白の側へ引きずられる', (await px(p, 385, 380))[0] < 160 && (await px(p, 385, 430))[0] === 255, [await px(p, 385, 380), await px(p, 360, 380)]); await p.shot('focus-smudge');
    await p.key('7'); R.eq('数字キーで強さ', await p.ev(() => PAINT.focus.strength), .7);
    // 選択範囲の中だけ
    await p.ev(() => { pselApply(artboards()[0], 'new', c => c.fillRect(200, 150, 400, 60)); PAINT.focus.mode = 'blur'; }); await p.drag(await at(p, 240, 190), await at(p, 240, 270)); R.is('選択範囲の外はぼけない', (await px(p, 238, 240)).join() === '255,255,255,255' && (await px(p, 241, 240)).join() === '230,0,18,255', [await px(p, 238, 240), await px(p, 241, 240)]); await p.key('Ctrl+D');
    R.is('透明な所との境目も、黒ずまない', await p.ev(() => { const d = new Uint8ClampedArray(20 * 20 * 4); for (let i = 0; i < 400; i++) if (i % 20 < 10) d.set([255, 0, 0, 255], i * 4); const o = blurPixels(d, 20, 20, 2); return o[10 * 20 * 4 + 11 * 4] > 250 && o[10 * 20 * 4 + 11 * 4 + 3] > 10; }));
  },
  'グラデーションツール': async (R, open) => {
    const p = await ready(open); await image(p); await p.ev(() => Object.assign(PAINT.grad, { type: 'linear', opacity: 1, reverse: false, blend: 'source-over', stops: [{ pos: 0, color: '#ff0000', alpha: 1 }, { pos: 1, color: '#0000ff', alpha: 1 }] })); await tool(p, 'grad');
    await p.drag(await at(p, 250, 300), await at(p, 550, 302), { mods: 8, hold: q => q.shot('grad-drag') }); const L = [await px(p, 210, 300), await px(p, 400, 300), await px(p, 590, 300)]; R.is('ドラッグした向きに、画像全体を塗る（Shift で水平）', L[0][0] === 255 && L[2][2] === 255 && Math.abs(L[1][0] - 128) < 6 && Math.abs(L[1][2] - 128) < 6 && (await px(p, 400, 160)).join() === L[1].join(), L);
    await p.key('Ctrl+Z'); await p.ev(() => pselApply(artboards()[0], 'new', c => c.fillRect(220, 170, 100, 100))); await p.pick('#ctxOpts select[aria-label="グラデーションの種類"]', 'radial'); await p.drag(await at(p, 270, 220), await at(p, 330, 220)); R.is('選択範囲の中だけを、円形に塗る', (await px(p, 270, 220))[0] > 245 && (await px(p, 312, 220))[2] > 150 && (await px(p, 350, 220)).join() === '255,255,255,255', [await px(p, 270, 220), await px(p, 312, 220)]); await p.key('Ctrl+D');
    // マスクに
    await p.pick('#ctxOpts select[aria-label="グラデーションの種類"]', 'linear'); await p.ev(() => { addMask('show'); setTool('grad'); }); await p.drag(await at(p, 200, 300), await at(p, 600, 300)); const m = await p.ev(() => { const c = K.art(1, { transparent: true }); return [210, 400, 590].map(x => K.px(c, x, 430)[3]); }); R.is('マスクに引くと、だんだん見えるようになる', m[0] < 20 && Math.abs(m[1] - 128) < 8 && m[2] > 240, m); await p.shot('grad-mask');
    // 何も選んでいなければ新しいレイヤー
    await p.key('Escape'); await p.ev(() => select([])); await tool(p, 'grad'); await p.drag(await at(p, 0, 300), await at(p, 800, 300)); R.is('何も選んでいなければ、新しいレイヤーに塗る', await p.ev(() => K.sel().pixel && artboards()[0].children.length === 2));
  },
  '多角形のなげなわ・色域指定・拡張と縮小': async (R, open) => {
    const p = await ready(open); await image(p); await p.key('Shift+M'); await p.pick('#ctxOpts select.sel', 'poly');
    for (const q of [[250, 200], [450, 200], [450, 400]]) await p.click(...await at(p, ...q)); await p.move(...await at(p, 300, 420)); await p.shot('poly'); await p.click(...await at(p, 252, 201)); R.is('クリックで角を置き、始点で閉じる', await sel(p, 400, 250) === 255 && await sel(p, 280, 350) === 0, [await sel(p, 400, 250), await sel(p, 280, 350)]);
    for (const q of [[500, 200], [560, 200], [560, 260]]) await p.click(...await at(p, ...q), { mods: 8 }); await p.key('Enter'); R.is('Shift で足し、Enter で閉じる', await sel(p, 550, 220) === 255 && await sel(p, 400, 250) === 255); await p.click(...await at(p, 300, 300)); await p.click(...await at(p, 350, 300)); await p.key('Backspace'); R.eq('Backspace で 1 つ戻る', await p.ev(() => S.poly.pts.length), 1); await p.key('Escape'); R.is('Esc でやめても、前の選択範囲は残る', await p.ev(() => !S.poly && !!S.psel)); await p.key('Ctrl+D');
    // 拡張と縮小
    await p.ev(() => pselApply(artboards()[0], 'new', c => c.fillRect(300, 250, 100, 100)));
    const ask = async (name, v) => { const pr = menu(p, '選択', '選択範囲を変更', name); await pr; await p.until(() => dlg.open); await p.ev(v => { window.__ps = S.psel; dlg.querySelector('input').value = v; dlg.querySelector('.pri').click(); }, v); await p.until(() => S.psel !== window.__ps); };
    await ask('拡張…', '20'); R.is('20 px 広がり、角は丸くなる', await sel(p, 282, 300) === 255 && await sel(p, 278, 300) === 0 && await sel(p, 283, 233) < 20 && await sel(p, 287, 237) > 240, [await sel(p, 282, 300), await sel(p, 278, 300), await sel(p, 283, 233), await sel(p, 287, 237)]);
    await ask('縮小…', '45'); R.is('縮めると、まわりから減る', await sel(p, 350, 300) === 255 && await sel(p, 322, 300) === 0 && await sel(p, 328, 300) === 255, [await sel(p, 322, 300), await sel(p, 328, 300)]);
    const gap = await p.ev(async () => { const c = K.image(3000, 3000, x => { x.fillRect(500, 500, 2000, 2000); }), k = { ab: artboards()[0].id, k: 1, x: 0, y: 0, w: 3000, h: 3000, canvas: c }, old = S.psel, t0 = performance.now(); resizeAlpha(alphaOf(c), 3000, 3000, 30); const full = performance.now() - t0; S.psel = k; let worst = 0, last = performance.now(), on = true; const tick = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; if (on) setTimeout(tick, 0); }; const job = pselResize(1, 30); await __wait(0); last = performance.now(); tick(); await job; on = false; const ok = K.px(S.psel.canvas, 475, 1000)[3] === 255 && K.px(S.psel.canvas, 465, 1000)[3] === 0; S.psel = old; return { ok, worst, full }; }); R.is('4096 px の範囲でも、画面を止めずに計算する', gap.ok && gap.worst < gap.full * .6, gap);
    await p.key('Ctrl+D');
    // 色域指定
    await p.key('V'); await p.click(...await at(p, 500, 300)); const q = menu(p, '選択', '色域指定…'); await q; await p.until(() => dlg.open && !!$('.crange')); await wait(100);
    const spot = await p.ev(() => { const r = $('.crange').getBoundingClientRect(); return [r.left + r.width * .2, r.top + r.height * .27]; }); await p.click(...spot); await p.shot('color-range'); await p.ev(() => $$('.dlg-act .btn').find(b => b.textContent === 'OK').click()); await p.until(() => !!S.psel);
    R.is('赤い四角だけが選ばれ、薄い赤と黒と白は選ばれない', await sel(p, 280, 230) > 240 && await sel(p, 280, 370) < 60 && await sel(p, 500, 300) === 0 && await sel(p, 350, 300) === 0, [await sel(p, 280, 230), await sel(p, 280, 370)]); await p.shot('color-range-sel');
    await p.key('Delete'); R.is('選んだ色の所を消せる', await p.ev(() => K.px(K.art(1, { transparent: true }), 280, 230)[3] === 0));
  },
};
