// 画面の動きを測る：手ぶれ補正と、モザイクの自動追跡
import { ready, reopen } from './lib.mjs';
const setup = async () => {
  // 模様のある大きな絵（決まった乱数で作る）。T.film(関数) は、コマごとに描いて動画にする
  T.rnd = s => () => { s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0; return (s >>> 0) / 4294967296; };
  T.tex = (w, h, seed, n = 260) => { const c = new OffscreenCanvas(w, h), x = c.getContext('2d'), r = T.rnd(seed); x.fillStyle = '#6a7a6a'; x.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { x.fillStyle = `hsl(${r() * 360} ${20 + r() * 50}% ${20 + r() * 60}%)`; const z = 8 + r() * 46; r() < .5 ? x.fillRect(r() * w, r() * h, z, z * (.4 + r())) : (x.beginPath(), x.arc(r() * w, r() * h, z / 2, 0, 7), x.fill()); } return c; };
  T.film = async (sec, draw, { w = 640, h = 360, f = 30, name = 'film' } = {}) => {
    const out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() }), pic = frameSource(w, h, 'avc', { bitrate: 6e6, keyFrameInterval: 1 }); out.addVideoTrack(pic.src, { frameRate: f }); await out.start();
    for (let i = 0; i < Math.round(sec * f); i++) { pic.x.setTransform(1, 0, 0, 1, 0, 0); draw(pic.x, i); await pic.add(i / f, 1 / f); } await out.finalize(); return new File([out.target.buffer], name + '.mp4', { type: 'video/mp4' });
  };
  // 出ている絵の動きを、同じしくみとは別の方法（位置を総当たりで合わせる）で測る。真ん中の 160×100 を、前のコマの中で探す
  T.shift = (a, b, w, r = 14) => { let best = Infinity, at = [0, 0]; const h = a.length / w, x0 = (w - 160) >> 1, y0 = (h - 100) >> 1; for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { let s = 0; for (let y = 0; y < 100; y += 4) for (let x = 0; x < 160; x += 4) s += Math.abs(a[(y0 + y) * w + x0 + x] - b[(y0 + y + v) * w + x0 + x + u]); if (s < best) { best = s; at = [u, v]; } } return at; };
  T.gray = async t => grayOf((await T.still(t)).getContext('2d')).g;
};
export default {
  async 手ぶれ補正(R, open) {
    const p = await ready(open); await p.ev(setup);
    // ゆっくり右へ動くカメラに、細かい揺れ（位置と傾き）を足した動画
    await p.ev(async () => {
      await T.fresh(); const tex = T.tex(1100, 700, 5), r = T.rnd(9); window.JIT = Array.from({ length: 90 }, () => [(r() - .5) * 14, (r() - .5) * 14, (r() - .5) * .02]);
      const m = await T.add(await T.film(3, (x, i) => { const [a, b, c] = JIT[i]; x.translate(320, 180); x.rotate(c); x.translate(-320 - 120 - i * 1.5 + a, -180 - 170 + b); x.drawImage(tex, 0, 0); })); addClip(m, 0); zoomFit(); window.sv = clipsOn('v1')[0]; S.sel = new Set([sv.id]); renderInspector();
      T.wob = async () => { const o = []; let q = await T.gray(.5); for (let i = 1; i < 30; i++) { const n = await T.gray(.5 + i / 30); o.push(T.shift(q, n, 640)); q = n; } const mx = o.reduce((s, v) => s + v[0], 0) / o.length, my = o.reduce((s, v) => s + v[1], 0) / o.length; return { rms: Math.sqrt(o.reduce((s, v) => s + (v[0] - mx) ** 2 + (v[1] - my) ** 2, 0) / o.length), mx, my }; };
    });
    const w0 = await p.ev(() => T.wob()); await p.click('[data-sec="stab"] + .pn [data-act="stab"]'); await p.until(() => !EXJ && !!clipById(sv.id).stab); await p.ev(() => { window.sv = clipById(sv.id); });
    const w1 = await p.ev(() => T.wob()); R.is('細かい揺れが、4 分の 1 より小さくなる', w0.rms > 5 && w1.rms < w0.rms / 4, [w0, w1]); R.is('カメラのゆっくりした動きは残る', Math.abs(w1.mx - w0.mx) < 1.2, [w0.mx, w1.mx]);
    const st = await p.ev(() => { const T2 = stabTable(sv.stab); return { zoom: T2.zoom, n: T2.n, stab: sv.stab }; }); R.is('隠すための拡大は、要る分だけ', st.zoom > 1.02 && st.zoom <= 1.3 && st.n === 90, st); await p.shot('stab');
    // 画面の端に、背景の色が出ない
    R.is('端に背景が出ない', await p.ev(async () => { // 背景の色を変えても、縁の画素が変わらなければ、背景は見えていない
      const rim = async col => { S.project.settings.background = col; const o = []; for (let i = 0; i < 90; i += 3) { const d = (await T.still(i / 30)).getContext('2d').getImageData(0, 0, 640, 360).data; for (let x = 0; x < 640; x += 5) for (const y of [0, 359]) o.push(...d.slice((y * 640 + x) * 4, (y * 640 + x) * 4 + 3)); for (let y = 0; y < 360; y += 5) for (const x of [0, 639]) o.push(...d.slice((y * 640 + x) * 4, (y * 640 + x) * 4 + 3)); } return o; };
      const u = await rim('#ff00ff'), v = await rim('#00ff00'); S.project.settings.background = '#000000'; return u.length > 1000 && u.every((x, i) => Math.abs(x - v[i]) <= 1);
    }));
    // 三脚・なめらかさ
    const fix = await p.ev(async () => { sv.stab = { ...sv.stab, fix: true, limit: 200 }; return T.wob(); }); R.is('「動かさない」で、カメラの動きも止まる', Math.abs(fix.mx) < .4 && fix.rms < w0.rms / 3, fix); await p.ev(() => { sv.stab = { ...sv.stab, fix: false, limit: 130 }; });
    // 速度ランプ・分割・書き出し・保存・逆再生・フリーズフレーム
    const same = (t, f) => p.ev(async (t, f) => { const a = T.small3(await T.still(t)); const b = T.small3(await f2(f)); return a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length; }, t, f);
    await p.ev(() => { T.small3 = c => { const n = new OffscreenCanvas(160, 90), x = n.getContext('2d'); x.drawImage(c, 0, 0, 160, 90); return [...x.getImageData(0, 0, 160, 90).data]; }; window.f2 = async f => (await T.frames(await T.export({ mbps: 30 }), [f]))[0]; });
    R.is('書き出しと同じ絵', (await same(1.2, 1.2 + 1 / 90)) < 3); const js = await p.ev(async () => T.small3(await T.still(1.2)));
    const avg = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
    R.is('分割しても同じ', avg(await p.ev(async () => { seekTo(1); S.sel = new Set([sv.id]); splitAtPlayhead(); const r = T.small3(await T.still(1.2)); undo(); window.sv = clipsOn('v1')[0]; return r; }), js) < .01);
    R.is('2 倍速でも、同じコマは同じ絵', avg(await p.ev(async () => { edit('t', () => { sv.speed = 2; }); const r = T.small3(await T.still(.6)); undo(); window.sv = clipsOn('v1')[0]; return r; }), js) < .01);
    R.is('フリーズフレームは、直した絵になる', avg(await p.ev(async () => { seekTo(1.2); S.sel = new Set([sv.id]); await freezeFrame(); const r = T.small3(await T.still(2)); undo(); window.sv = clipsOn('v1')[0]; return r; }), js) < 2);
    R.is('複合クリップにしても同じ', avg(await p.ev(async () => { S.sel = new Set([sv.id]); makeCompound('n'); const r = T.small3(await T.still(1.2)); undo(); window.sv = clipsOn('v1')[0]; return r; }), js) < .5);
    R.is('逆再生の素材に替わっても効く', await p.ev(async () => { S.sel = new Set([sv.id]); await reverseClips(); const w = await T.wob(); const m = mediaById(clipsOn('v1')[0].mediaId); undo(); window.sv = clipsOn('v1')[0]; return [w.rms, w.mx, !!m.rev]; }).then(r => { R.is('  揺れは小さいまま、向きは逆', r[0] < w0.rms / 3 && Math.abs(r[1] + w0.mx) < 1.2 && r[2], r); return true; }));
    // ファイルに入れて、記録のない端末で開く
    R.is('プロジェクトファイルに記録が入り、開いても同じ', avg(await p.ev(async () => { __made.length = 0; saveProjectFile(); const f = __made[0], file = mediaRt.get(sv.mediaId).file, key = sv.stab.file; stabRt.clear(); stabTab.clear(); await (await opfsDir('media')).removeEntry(key); await openProjectFile(f); await relinkFiles([file]); if (dlg.open) dlg.close(); window.sv = clipsOn('v1')[0]; return T.small3(await T.still(1.2)); }), js) < .01); R.eq('開いたあとの作品に、記録そのものは残らない', await p.ev(() => PROJ.stabs ?? null), null);
    await p.ev(async () => { await flushSave(); await gcMedia(); }); await reopen(p); R.eq('保存して開き直しても、記録が残る', await p.ev(() => !!stabTable(clipsOn('v1')[0].stab)), true);
    await p.ev(() => { S.sel = new Set([clipsOn('v1')[0].id]); renderInspector(); }); await p.click('[data-staboff]'); R.eq('外せる', await p.ev(() => clipsOn('v1')[0].stab ?? null), null);
    R.eq('取り消すと戻り、片付けても記録は消えない', await p.ev(async () => { await flushSave(); await gcMedia(); undo(); return !!stabTable(clipsOn('v1')[0].stab) && !!await loadMediaFile(clipsOn('v1')[0].stab.file); }), true);
  },

  async モザイクの自動追跡(R, open) {
    const p = await ready(open); await p.ev(setup);
    // 模様のある背景の前を、模様のある丸が、曲がりながら大きさを変えて動く
    await p.ev(async () => {
      await T.fresh(); const bg = T.tex(640, 360, 21), ob = T.tex(120, 120, 77, 60); window.WAY = i => ({ x: 120 + i * 4.2, y: 180 + Math.sin(i / 14) * 70, k: 1 + i / 160 });
      const m = await T.add(await T.film(3, (x, i) => { const o = WAY(i); x.drawImage(bg, 0, 0); x.save(); x.translate(o.x, o.y); x.scale(o.k, o.k); x.beginPath(); x.arc(0, 0, 40, 0, 7); x.clip(); x.drawImage(ob, -60, -60); x.restore(); })); addClip(m, 0); zoomFit();
      seekTo(0); const z = addGen('censor', { mode: 'mosaic' }, null, 0); z.out = 3; Object.assign(z.censor, { ...WAY(0), w: 80, h: 80 }); delete z.censor.k; window.zz = z; S.sel = new Set([z.id]); renderInspector();
      T.err = (a = 0, b = 88) => { let e = 0, s = 0; for (let i = a; i <= b; i++) { const r = censorRect(zz, i / 30), o = WAY(i); e = Math.max(e, Math.hypot(r.x - o.x, r.y - o.y)); s = Math.max(s, Math.abs(r.w / 80 - o.k)); } return [+e.toFixed(1), +s.toFixed(2)]; };
    });
    await p.click('[data-track="1"]'); await p.until(() => !EXJ && !!clipById(zz.id).keyframes?.['censor.x']); const e1 = await p.ev(() => { window.zz = clipById(zz.id); return [T.err(), zz.keyframes['censor.x'].length, S.t]; });
    R.is('動く丸を、ずれ 6px より小さく追う', e1[0][0] < 6, e1); R.is('大きさの変化も追う', e1[0][1] < .15, e1); R.is('キーフレームは、要る所だけに打つ', e1[1] < 60 && e1[1] > 3, e1); R.near('追いかけた終わりへ進む', e1[2], 89 / 30, .04); await p.shot('track');
    // 途中から前と後ろへ
    await p.ev(() => { undo(); window.zz = clipById(zz.id); seekTo(1.5); Object.assign(zz.censor, { x: WAY(45).x, y: WAY(45).y, w: 80 * WAY(45).k, h: 80 * WAY(45).k }); S.sel = new Set([zz.id]); renderInspector(); });
    await p.click('[data-track="-1"]'); await p.until(() => !EXJ && !!clipById(zz.id).keyframes?.['censor.x']); const e2 = await p.ev(() => { window.zz = clipById(zz.id); return T.err(0, 45); }); R.is('前へも追える', e2[0] < 6 && e2[1] < .15, e2);
    await p.ev(() => { seekTo(1.5); renderInspector(); }); await p.click('[data-track="1"]'); await p.until(() => !EXJ && zz && clipById(zz.id).keyframes['censor.x'].at(-1).s > 2.8); const e3 = await p.ev(() => { window.zz = clipById(zz.id); return T.err(0, 88); }); R.is('続けて後ろへ追うと、前の分も残る', e3[0] < 7 && e3[1] < .2, e3);
    R.is('書き出した動画でも隠れている', await p.ev(async () => { const f = await T.export({ mbps: 20 }), fr = await T.frames(f, [.51, 2.01]), chk = (c, i) => { const o = WAY(i), k = c.getContext('2d').getImageData(Math.round(o.x - 20), Math.round(o.y - 20), 40, 40).data, set = new Set(); for (let j = 0; j < k.length; j += 4) set.add((k[j] >> 5) * 64 + (k[j + 1] >> 5) * 8 + (k[j + 2] >> 5)); return set.size; }; zz.disabled = true; const g = await T.frames(await T.export({ mbps: 20 }), [.51, 2.01]); zz.disabled = false; return [chk(fr[0], 15) < chk(g[0], 15) * .7, chk(fr[1], 60) < chk(g[1], 60) * .7]; }).then(r => r.every(Boolean)));
    // 見失ったとき・模様がないとき・やめたとき
    await p.ev(async () => { await T.fresh(); const bg = T.tex(640, 360, 21), ob = T.tex(120, 120, 77, 60); const m = await T.add(await T.film(2, (x, i) => { x.fillStyle = '#506050'; x.fillRect(0, 0, 640, 360); if (i < 30) { x.save(); x.beginPath(); x.arc(150 + i * 4, 180, 40, 0, 7); x.clip(); x.drawImage(ob, 90 + i * 4, 120); x.restore(); } })); addClip(m, 0); const z = addGen('censor', { mode: 'fill' }, null, 0); z.out = 2; Object.assign(z.censor, { x: 150, y: 180, w: 80, h: 80 }); window.zz = z; seekTo(0); S.sel = new Set([z.id]); renderInspector(); });
    await p.click('[data-track="1"]'); await p.until(() => !EXJ && !!clipById(zz.id).keyframes?.['censor.x']); const l = await p.ev(() => { window.zz = clipById(zz.id); return [S.t, T.toast(), zz.keyframes['censor.x'].at(-1).s]; }); R.is('消えた所で止まり、知らせる', l[0] > .8 && l[0] < 1.1 && l[1].includes('見失いました'), l);
    const n = await p.ev(async () => { undo(); window.zz = clipById(zz.id); Object.assign(zz.censor, { x: 500, y: 80, w: 60, h: 60 }); seekTo(0); await runTrack(zz, 1); return [clipById(zz.id).keyframes ?? null, T.toast()]; }); R.is('模様がなければ、理由を出して何もしない', !Object.keys(n[0] || {}).length && n[1].includes('模様がありません'), n);
    p.errors.length = 0; // 追えなかった理由は、コンソールにも残る
  },
};
