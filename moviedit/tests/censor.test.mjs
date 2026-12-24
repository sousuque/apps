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
  async トランジションの間も隠す(R, open) {
    const p = await ready(open);
    // 下には、細かい白黒のしま。leak は、範囲の中に残っているしま（4px ごとに入れ替わる明暗）の強さ（0〜255。隠れていなければ 255）。モザイクのます目どうしの明るさの差は数えない
    await p.ev(async () => {
      T.setup = async () => {
        await T.fresh(); const c = new OffscreenCanvas(640, 360), x = c.getContext('2d'); for (let i = 0; i < 640; i += 4) { x.fillStyle = i % 8 ? '#fff' : '#000'; x.fillRect(i, 0, 4, 360); }
        window.im = await T.add(new File([await c.convertToBlob()], 'stripe.png', { type: 'image/png' })); addClip(im, 0); clipsOn('v1')[0].out = 10; S.sel = new Set(); renderTimeline();
      };
      T.z = (start, len, o = {}, tid = null) => { const c = addGen('censor', { mode: o.mode || 'mosaic' }, tid, start); c.out = c.in + len; c.start = start; Object.assign(c.censor, { form: 'rect', strength: 40, color: '#ff0000', x: 320, y: 180, w: 240, h: 160 }, o); return c; };
      T.grab = async t => { const c = await T.still(t); return c.getContext('2d').getImageData(0, 0, 640, 360).data; };
      T.leakIn = (d, { x, y, w, h, form }, W = 640) => { let m = 0; const e = form === 'ellipse' ? .3 : .46; for (let v = Math.ceil(y - h * e); v < y + h * e; v += 3) for (let u = Math.ceil(x - w * e); u < x + w * e - 8; u++) { const i = (v * W + u) * 4 + 2, p = d[i] - d[i + 16], q = d[i + 16] - d[i + 32]; if (p * q < 0) m = Math.max(m, Math.min(Math.abs(p), Math.abs(q))); } return m; };
      T.leak = async (t, c) => T.leakIn(await T.grab(t), c.censor);
      T.diff = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
      await T.setup();
    });
    // 頭と尻：どの種類でも、付けていないときと同じ絵になる
    const ends = await p.ev(async () => {
      const bad = [], c = T.z(1, 3), ts = [1, 1.03, 1.3, 1.5, 1.97, 3.03, 3.4, 3.7, 3.97];
      for (const [mode, form, feather] of [['mosaic', 'rect', 0], ['blur', 'ellipse', 0], ['fill', 'rect', 0], ['mosaic', 'rect', 24], ['blur', 'rect', 24], ['fill', 'ellipse', 24]]) {
        Object.assign(c.censor, { mode, form, feather }); S.project.transitions = []; const plain = []; for (const t of ts) plain.push(await T.grab(t));
        if (plain.some(d => T.leakIn(d, c.censor) > 24)) bad.push(['もともと隠れていない', mode, form, feather]);
        for (const [type] of TR_TYPES) { S.project.transitions = []; putTransition(c.trackId, null, c, type, 1, false); putTransition(c.trackId, c, null, type, 1, false); for (const [i, t] of ts.entries()) { const m = T.diff(await T.grab(t), plain[i]); if (m) bad.push([mode, form, feather, type, t, m]); } }
      }
      window.c1 = c; return { bad: bad.length, first: bad.slice(0, 4) };
    });
    R.is('頭と尻に付けても、はじめから終わりまで隠れる', ends.bad === 0, ends);
    await p.ev(() => { Object.assign(c1.censor, { mode: 'mosaic', form: 'rect', feather: 0 }); S.project.transitions = []; putTransition(c1.trackId, null, c1, 'crossfade', 1, false); selectClip(c1, { altKey: true }); renderTimeline(); }); await p.ev(() => T.still(1.2)); await p.shot('censor-trans-head');
    R.is('フェードの間も、範囲の枠が出る', await p.ev(async () => { await T.still(1.2); return pvBoxes.some(b => b.id === c1.id); }));
    R.is('設定欄に、どの種類でも隠すことを出す', await p.ev(() => { S.selTr = S.project.transitions[0].id; renderInspector(); const has = $('#insp').textContent.includes('切り替わる間も 100% 隠します'); S.selTr = null; return has; }));
    // 続く 2 つの間：どちらの範囲も、自分の時間の間は隠れたまま。向こう側では、だんだん変わる
    const two = await p.ev(async () => {
      const bad = [], ramp = {};
      for (const [m1, m2, f] of [['mosaic', 'mosaic', 0], ['mosaic', 'blur', 20], ['blur', 'fill', 0], ['fill', 'mosaic', 20]]) for (const [type] of TR_TYPES) for (const ease of type === 'crossfade' ? ['linear', 'easeIn', 'easeOut'] : ['linear']) {
        S.project.clips = S.project.clips.filter(c => c.kind !== 'censor'); S.project.transitions = [];
        const a = T.z(1, 2, { mode: m1, feather: f, x: 160 }), b = T.z(3, 2, { mode: m2, feather: f, x: 480 }, a.trackId), tr = putTransition(a.trackId, a, b, type, 1, false); tr.ease = ease;
        for (const t of [2.4, 2.53, 2.7, 2.97, 3, 3.03, 3.3, 3.47, 3.6]) { const d = await T.grab(t), la = T.leakIn(d, a.censor), lb = T.leakIn(d, b.censor); if ((t < 3 ? la : lb) > 24) bad.push([m1, m2, type, ease, t, la, lb]); if (type === 'crossfade' && ease === 'linear' && m1 === m2) ramp[t] = [la, lb]; }
      }
      return { bad: bad.length, first: bad.slice(0, 4), ramp };
    });
    R.is('続く 2 つのどちらも、自分の時間の間は隠れたまま', two.bad === 0, two);
    R.is('向こう側の範囲は、だんだん変わる', two.ramp[2.4][1] === 255 && two.ramp[2.53][1] > two.ramp[2.7][1] && two.ramp[2.7][1] > two.ramp[2.97][1] && two.ramp[2.97][1] < 24 && two.ramp[3.03][0] < two.ramp[3.3][0] && two.ramp[3.3][0] < two.ramp[3.47][0] && two.ramp[3.6][0] === 255, two.ramp);
    R.is('同じ場所の 2 つは、境目でも隠れたまま', await p.ev(async () => { S.project.clips = S.project.clips.filter(c => c.kind !== 'censor'); S.project.transitions = []; const a = T.z(1, 2), b = T.z(3, 2, {}, a.trackId); putTransition(a.trackId, a, b, 'crossfade', 1, false); for (let t = 2.4; t < 3.7; t += 1 / 30) if (await T.leak(t, a) > 24) return false; return true; }));
    // となりが、ほかの種類のクリップのとき
    const side = await p.ev(async () => {
      const bad = [], seen = []; let n0 = 0;
      const mk = { テキスト: (t, tid) => addGen('text', { preset: 'title', content: 'あ' }, tid, t), カラー: (t, tid) => addGen('color', {}, tid, t), 調整レイヤー: (t, tid) => addGen('adjust', {}, tid, t), 画像: (t, tid) => { addClip(im, t, tid); return selClips()[0]; } };
      for (const name of Object.keys(mk)) for (const first of [true, false]) for (const type of ['crossfade', 'wipeLeft', 'slideUp', 'zoom', 'blur', 'fadeBlack']) {
        S.project.clips = S.project.clips.filter(c => c.trackId === 'v1'); S.project.transitions = [];
        const tid = (vtracks()[1] || addTrack('video')).id, z0 = first && T.z(1, 2, {}, tid), n = mk[name](first ? 3 : 1, tid); n.out = n.in + 2; const z = z0 || T.z(3, 2, {}, tid); if (n.kind === 'color') n.color = '#2040c0'; // 5 秒の長さで置かれて、あとのものを上書きするので、左から順に置く
        const tr = first ? putTransition(z.trackId, z, n, type, 1, false) : putTransition(z.trackId, n, z, type, 1, false); if (!tr) { bad.push([name, first, '置けない']); continue; } if (clipsOn(tid).length === 2 && clipsOn(tid).includes(z) && clipsOn(tid).includes(n)) n0++;
        for (const t of first ? [2.53, 2.75, 2.97] : [3, 3.03, 3.25, 3.47]) { const l = await T.leak(t, z); if (l > 24) bad.push([name, first, type, t, l]); }
        if (name === 'カラー' && type === 'crossfade') { const d = await T.grab(first ? 3.3 : 2.7); seen.push(d[(20 * 640 + 20) * 4 + 2] - d[(20 * 640 + 20) * 4]); }
      }
      return { bad: bad.length, first: bad.slice(0, 5), seen, n0 };
    });
    R.eq('2 つのクリップが並んでいる', side.n0, 48); R.is('となりがほかのクリップでも隠れる', side.bad === 0, side); R.is('となりのクリップは、今までどおりに切り替わる', side.seen.every(v => v > 40 && v < 200), side.seen);
    // 複合クリップの中、別のタイムライン、速度ランプ、取り消し
    const deep = await p.ev(async () => {
      const o = {}; await T.setup(); const a = T.z(1, 2), b = T.z(3, 2, { mode: 'blur' }, a.trackId); putTransition(a.trackId, a, b, 'zoom', 1, false); putTransition(a.trackId, null, a, 'crossfade', 1, false); afterEdit();
      const box = { x: 320, y: 180, w: 240, h: 160 }, all = async ts => { let m = 0; for (const t of ts) m = Math.max(m, T.leakIn(await T.grab(t), box)); return m; }, ts = [1, 1.3, 1.7, 2.53, 2.8, 3, 3.2, 3.47, 4.5];
      o.flat = await all(ts); S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('中'); o.nest = await all(ts);
      const n = clipsOn(vtracks()[0].id)[0] || S.project.clips[0]; ensureMotion(n); edit('t', () => setRamp(n, [{ s: 0, v: 1, e: 'smooth' }, { s: 6, v: 2, e: 'smooth' }])); const inn = ts.map(s => localOf(n, s)); o.ramp = await all(inn);
      undo(); undo(); o.undo = await all(ts); redo(); o.redo = await all(ts); return o;
    });
    R.is('複合クリップの中・速度ランプ・取り消しのあとも隠れる', Object.values(deep).every(v => v <= 24), deep);
    // 書き出しと再生
    const out = await p.ev(async () => {
      await T.setup(); const a = T.z(.5, 1), b = T.z(1.5, 1, { mode: 'fill' }, a.trackId); clipsOn('v1')[0].out = 3; putTransition(a.trackId, null, a, 'fadeWhite', .5, false); putTransition(a.trackId, a, b, 'crossfade', .8, false); afterEdit();
      const ts = [.5, .6, .9, 1.13, 1.4, 1.5, 1.7, 1.87, 2.3], f = await T.export({ mbps: 20 }), cs = await T.frames(f, ts.map(t => t + .01)), diff = [], leak = [];
      for (const [i, c] of cs.entries()) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, e = await T.grab(ts[i]); leak.push(T.leakIn(d, a.censor)); let m = 0, n = 0; for (let y = 110; y < 250; y += 2) for (let x = 210; x < 430; x += 2) for (let k = 0; k < 3; k++) { m += Math.abs(d[(y * 640 + x) * 4 + k] - e[(y * 640 + x) * 4 + k]); n++; } diff.push(+(m / n).toFixed(1)); }
      seekTo(.4); const live = []; play(); const t0 = performance.now(); while (performance.now() - t0 < 2100) { await new Promise(r => requestAnimationFrame(r)); if (P.playing && S.t > .52 && S.t < 2.4) { const g = new OffscreenCanvas(640, 360).getContext('2d'); g.drawImage(cv, 0, 0, 640, 360); live.push(T.leakIn(g.getImageData(0, 0, 640, 360).data, a.censor)); } } pause();
      return { leak, diff, n: live.length, live: Math.max(...live) };
    });
    R.is('書き出した動画でも隠れ、画面と同じ', out.leak.every(v => v <= 24) && out.diff.every(v => v < 6), out); R.is('再生中も隠れる', out.n > 5 && out.live <= 24, [out.n, out.live]);
    await p.ev(() => T.still(1.3)); await p.shot('censor-trans-two');
  },
  async 以前の作品のトランジションは変えない(R, open) {
    const p = await ready(open);
    const o = await p.ev(async () => {
      const o = { made: PROJ.censorHold }; await T.fresh(); o.fresh = PROJ.censorHold; const m = await T.add(await T.image('#40c060', 'g')); addClip(m, 0); const z = addGen('censor', { mode: 'fill' }, null, 0); Object.assign(z.censor, { color: '#ff0000', x: 320, y: 180, w: 200, h: 120 }); putTransition(z.trackId, null, z, 'crossfade', 1, false); afterEdit();
      T.mid = async () => { const c = await T.still(.2); return c.getContext('2d').getImageData(320, 180, 1, 1).data[0]; }; o.now = await T.mid();
      let e = null; edit('t', () => { e = addSeq('2', {}); }); openSeq(e.id); await flushSave(); o.saved = JSON.parse(projectJson()).censorHold; openSeq('main'); while (pendingWrites) await __wait(10); await flushSave(); return o; // 素材を書き終わる前に閉じると、アプリは確認を出す。ここでは待つ
    });
    R.eq('新しく作った作品に、印が付く', [o.fresh, o.saved], [true, true]); R.is('新しい作品は隠れる', o.now > 250, o.now);
    await reopen(p); R.eq('開き直しても、印が残る', await p.ev(() => PROJ.censorHold), true);
    // 印のない作品（以前に作ったもの）は、開いても、保存しても、複製しても、印が付かない
    const old = await p.ev(async () => {
      const d = JSON.parse(projectJson()), file = x => new File([JSON.stringify({ app: 'moviedit', format: 1, project: x })], 'a.moviedit.json'), o = {}, mid = async () => { const c = await T.still(.2); return c.getContext('2d').getImageData(320, 180, 1, 1).data[0]; };
      await openProjectFile(file(d)); o.file = [PROJ.censorHold, await mid()]; delete d.censorHold; await openProjectFile(file(d)); o.old = ['censorHold' in PROJ, await mid()];
      edit('t', () => { addSeq('3', {}); }); undo(); await flushSave(); const id = CUR; o.saved = 'censorHold' in JSON.parse((await dbGet(id)).data); await newProject(); o.next = PROJ.censorHold; await openProject(id); o.again = 'censorHold' in PROJ; await showHome(); return { ...o, id };
    });
    R.is('ファイルから開いても、新しい作品は隠れる', old.file[0] === true && old.file[1] > 250, old.file); R.is('以前の作品には印が付かず、今までの見た目のまま', !old.old[0] && old.old[1] < 200 && !old.saved && !old.again && old.next === true, old);
    await p.click(`[data-dup="${old.id}"]`); await p.until(() => T.toast().includes('複製しました')); R.eq('複製しても、印は付かない', await p.ev(async () => (await dbAll()).filter(r => r.name.endsWith('のコピー')).map(r => 'censorHold' in JSON.parse(r.data))), [false]);
  },
  async 複合クリップの中が透明でも隠す(R, open) {
    for (const url of ['/moviedit/', '/moviedit/?lack=filter,spacing']) {
      const p = await ready(open, url), w = url.includes('lack') ? '（フィルターを補う版）' : '';
      // 複合クリップの中は、背景の抜けた白いしまだけ。外には、緑の絵を敷く。白と黒で測ると透けが分からないので、緑の上に残るしまの強さを見る
      const r = await p.ev(async () => {
        const o = { leak: {}, out: {}, hole: {}, trans: {} };
        const strip = async () => { const c = new OffscreenCanvas(640, 360), x = c.getContext('2d'); x.fillStyle = '#fff'; for (let i = 0; i < 640; i += 8) x.fillRect(i, 0, 4, 360); return new File([await c.convertToBlob()], 's.png', { type: 'image/png' }); };
        const px = async t => (await T.still(t)).getContext('2d').getImageData(0, 0, 640, 360).data;
        const alt = (d, x0, x1, y0, y1) => { let m = 0; for (let y = y0; y < y1; y += 4) for (let x = x0; x < x1 - 8; x++) for (const k of [0, 2]) { const i = (y * 640 + x) * 4 + k, a = d[i] - d[i + 16], b = d[i + 16] - d[i + 32]; if (a * b < 0) m = Math.max(m, Math.min(Math.abs(a), Math.abs(b))); } return m; };
        const make = async () => { await T.fresh(); const s = await T.add(await strip()), g = await T.add(await T.image('#20a040', 'g')); addClip(s, 0); clipsOn('v1')[0].out = 6; const z = addGen('censor', { mode: 'mosaic' }, null, 0); z.out = 3; z.start = 0; Object.assign(z.censor, { strength: 40, x: 320, y: 180, w: 240, h: 160, color: '#c02040' });
          const y = addGen('censor', { mode: 'blur' }, z.trackId, 3); y.out = y.in + 3; Object.assign(y.censor, { strength: 40, x: 320, y: 180, w: 240, h: 160 }); afterEdit(); S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('中'); const id = S.project.clips[0].mediaId;
          { const n = S.project.clips[0], t = addTrack('video'); const l = vtracks(); if (l.indexOf(track(n.trackId)) === 0) n.trackId = t.id; const low = vtracks()[0]; addClip(g, 0, low.id); S.project.clips.find(c => c.mediaId === g).out = 6; afterEdit(); } return id; };
        const set = (id, fn) => { const e = seqById(id), d = JSON.parse(JSON.stringify(e.data)); fn(d.clips.filter(c => c.kind === 'censor').sort((a, b) => a.start - b.start), d); e.data = d; };
        const id = await make();
        for (const mode of ['mosaic', 'blur', 'fill']) for (const form of ['rect', 'ellipse']) for (const feather of [0, 24]) { set(id, cs => cs.forEach(c => Object.assign(c.censor, { mode, form, feather }))); const d = await px(1), k = [mode, form, feather].join(); o.leak[k] = form === 'rect' ? alt(d, 206, 434, 106, 254) : alt(d, 250, 390, 140, 220); o.out[k] = alt(d, 20, 160, 20, 340); const i = (180 * 640 + 320) * 4; o.hole[k] = [d[i], d[i + 1], d[i + 2]]; }
        // 切り替わる間・二重の複合クリップ・縮小・書き出し
        set(id, (cs, d) => { cs.forEach((c, i) => Object.assign(c.censor, { mode: ['mosaic', 'blur'][i], form: 'rect', feather: 0 })); d.transitions = [{ id: 't1', trackId: cs[0].trackId, fromClipId: cs[0].id, toClipId: cs[1].id, type: 'crossfade', duration: 1, ease: 'linear' }, { id: 't2', trackId: cs[0].trackId, fromClipId: null, toClipId: cs[0].id, type: 'wipeLeft', duration: 1, ease: 'linear' }]; });
        for (const t of [0, .3, .8, 2.6, 2.9, 3, 3.2, 3.45, 5]) o.trans[t] = alt(await px(t), 206, 434, 106, 254);
        const f = await T.export({ mbps: 20 }), cs = await T.frames(f, [.31, 1, 3.21, 5]); o.file = cs.map(c => alt(c.getContext('2d').getImageData(0, 0, 640, 360).data, 206, 434, 106, 254));
        S.sel = new Set(S.project.clips.filter(isSeqClip).map(c => c.id)); makeCompound('外'); o.twice = alt(await px(1), 206, 434, 106, 254);
        return o;
      });
      R.is('中のしまが残らない' + w, Object.values(r.leak).every(v => v <= 12), r.leak); R.is('外のしまはそのまま' + w, Object.values(r.out).every(v => v > 100), r.out);
      R.is('透けた分は、外の絵が見える' + w, ['mosaic', 'blur'].every(m => { const h = r.hole[m + ',rect,0']; return h[0] > 110 && h[0] < 180 && h[1] > 180 && h[1] < 235; }), r.hole);
      R.is('切り替わる間も残らない' + w, Object.values(r.trans).every(v => v <= 12), r.trans); R.is('書き出した動画・二重の複合クリップでも残らない' + w, r.file.every(v => v <= 24) && r.twice <= 12, [r.file, r.twice]);
      await p.ev(() => T.still(1)); await p.shot('censor-nest' + (w ? '-lack' : ''));
      // 不透明な絵の上：複合クリップにしても同じ絵。画面の端にかけても、元のしま（横じま）が残らず、暗くもならない
      const edge = await p.ev(async () => {
        const o = {}, c = new OffscreenCanvas(640, 360), g = c.getContext('2d'); for (let i = 0; i < 360; i += 4) { g.fillStyle = i % 8 ? '#fff' : '#000'; g.fillRect(0, i, 640, 4); } const file = new File([await c.convertToBlob()], 'h.png', { type: 'image/png' });
        const px = async () => (await T.still(1)).getContext('2d').getImageData(0, 0, 640, 360).data;
        for (const mode of ['mosaic', 'blur']) for (const feather of [0, 24]) for (const [x, y] of [[320, 180], [60, 180], [580, 60], [320, 300]]) {
          await T.fresh(); addClip(await T.add(file), 0); const z = addGen('censor', { mode }, null, 0); Object.assign(z.censor, { strength: 40, x, y, w: 240, h: 160, feather }); afterEdit(); const a = await px(); S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('中'); const b = await px();
          const X0 = Math.max(0, x - 117), X1 = Math.min(640, x + 117), Y0 = Math.max(0, y - 77), Y1 = Math.min(360, y + 77); let same = 0, leak = 0; for (let i = 0; i < a.length; i++) same = Math.max(same, Math.abs(a[i] - b[i]));
          for (const d of [a, b]) for (let v = Y0; v < Y1 - 8; v++) for (let u = X0; u < X1; u += 3) { const f = k => d[(k * 640 + u) * 4 + 1], p = f(v) - f(v + 4), q = f(v + 4) - f(v + 8); if (p * q < 0) leak = Math.max(leak, Math.min(Math.abs(p), Math.abs(q))); }
          o[[mode, feather, x, y].join()] = [same, leak];
        } return o; });
      R.is('不透明な絵の上では、複合クリップにしても同じ絵' + w, Object.values(edge).every(v => v[0] <= 2), edge); R.is('画面の端にかけても、しまが残らない' + w, Object.values(edge).every(v => v[1] <= 12), edge);
      const flat = await p.ev(async () => { const o = {}; for (const nest of [false, true]) for (const feather of [0, 24]) for (const [x, y] of [[60, 180], [580, 60], [320, 300], [40, 330]]) { await T.fresh(); addClip(await T.add(await T.image('#c8a050', 'f', 640, 360)), 0); const z = addGen('censor', { mode: 'blur' }, null, 0); Object.assign(z.censor, { strength: 40, x, y, w: 240, h: 160, feather }); afterEdit(); if (nest) { S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('中'); } const d = (await T.still(1)).getContext('2d').getImageData(0, 0, 640, 360).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, Math.abs(d[i] - 200), Math.abs(d[i + 1] - 160), Math.abs(d[i + 2] - 80)); o[[nest, feather, x, y].join()] = m; } return o; });
      R.is('1 色の絵は、画面の端でぼかしても 1 色のまま（暗く抜けない）' + w, Object.values(flat).every(v => v <= 2), flat);
    }
    const p = await ready(open), o = await p.ev(async () => { await T.fresh(); const d = JSON.parse(projectJson()), o = { made: d.censorSolid }; delete d.censorSolid; await openProjectFile(new File([JSON.stringify({ app: 'moviedit', format: 1, project: d })], 'a.moviedit.json')); o.old = 'censorSolid' in PROJ; o.hold = PROJ.censorHold; return o; });
    R.eq('印は新しい作品だけに付き、前の印だけの作品には付かない', o, { made: true, old: false, hold: true });
  },
};
