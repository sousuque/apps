// 新しい機能を全部重ねた作品：プレビューと書き出し、編集、画面
import { ready, reopen, wait } from './lib.mjs';
const build = async () => {
  await T.fresh({ w: 640, h: 360, dur: 90, bg: [20, 30, 45] }); S.p.name = '全部';
  const K = (...a) => ({ v: a[0][1], k: a.map(([t, v, h = 0]) => ({ t, v, o: [1 / 3, 0], i: [2 / 3, 1], h })) }), X = (p, s, seed = 7) => Object.assign(p, { x: { s, on: true, seed } });
  const v = await T.add(await T.video({ sec: 3, hue: 20, gop: 10 })), c = comp(), add = (t, o) => { const l = newLayer(t, o, c); c.layers.unshift(l); return l; };
  c.shut = 200; const m = mediaLayer(v); c.layers.unshift(m); m.tr.scale = P(150, 150); m.time = { rm: K([0, [0]], [40, [2.5]], [55, [2.5]], [80, [0.5]]) }; m.audio.vol = X(P(0), 'time < 2 ? 0 : -12'); m.fx = [newFx('color')]; m.fx[0].p.sat = P(-50);
  const pt = add('particle', {}); partSet(pt.pt, 'paper'); pt.pt.seed = 3; pt.pt.pos = X(P(320, -10), '[320 + Math.sin(time * 3) * 200, -10]');
  const nl = add('null', { name: '軸' }); nl.tr.pos = K([0, [200, 180]], [80, [440, 180]]); X(nl.tr.rot, 'wiggle(2, 15)', 9);
  const bx = add('shape', { shape: { kind: 'rect', size: P(260, 120), round: P(20) } }); setGrad(bx.shape, 'lin'); bx.shape.gc = K([0, [0, 255, 80, 80, 100, 100, 80, 80, 255, 60]], [80, [0, 80, 255, 80, 100, 100, 255, 255, 80, 60]]); bx.shape.ge = K([0, [100, 0]], [80, [0, 100]]); bx.fx = [newFx('shadow')]; bx.parent = nl.id; bx.tr.pos = P(0, 0); bx.mb = true; bx.masks = [newMask(bx, rectPath(-120, -60, 240, 110))];
  const tx = add('text', { text: { s: '折り返す文章を、縦に。', size: P(26), wrapOn: true, bw: K([0, [90]], [80, [200]]), strokeOn: true, stroke: P(0, 0, 0), sw: P(3) }, tr: { pos: P(120, 90) } }); setGrad(tx.text, 'rad'); tx.fx = [newFx('shadow')]; tx.ta = Object.assign(newTa(), { prog: K([0, [0]], [40, [100]]) });
  const vt = add('text', { text: { s: '縦書き「Moxion」\n12月、', size: P(30), vert: true }, tr: { pos: P(560, 180) } }); X(vt.tr.pos, 'thisComp.layer("軸").position.valueAtTime(time - .2) + [150, 0]'); vt.mb = true;
  const mt = add('text', { text: { s: '粒', size: P(150), weight: 900 }, tr: { pos: P(480, 100) } }), st = add('particle', { name: '星' }); partSet(st.pt, 'glow'); st.pt.rate = P(300); st.matte = { src: mt.id, mode: 'alpha' }; mt.on = false;
  const aj = add('adjust', { in: 50, out: 80 }); aj.fx = [newFx('blur')]; X(aj.fx[0].p.r, 'linear(time, 1.7, 2.6, 0, 20)');
  const n = newComp({ name: '中', w: 320, h: 180, fps: 24, dur: 48 }); S.p.comps.push(n); { const q = newLayer('particle', {}, n); partSet(q.pt, 'spark'); q.pt.seed = 4; const u = newLayer('shape', { shape: { kind: 'ellipse', size: P(60, 60) } }, n); X(u.tr.pos, 'wiggle(3, 40)'); n.layers = [q, u]; }
  const ne = nestLayer(n, { tr: { pos: P(200, 280) } }, c); ne.time = { rm: X(K([0, [0]], [20, [1.6]]), 'loopOut("pingpong")') }; ne.out = 90; ne.blend = 'screen'; c.layers.unshift(ne);
  S.sel.clear(); commit('全部'); await allFonts(); return c.layers.map(l => l.id);
};
export default {
  async 'プレビューと書き出しが同じ'(R, open) {
    const p = await ready(open); await p.ev(build);
    const r = await p.ev(async () => {
      const F = [0, 13, 30, 47, 60, 89], ref = {}, out = {}; for (const f of F) ref[f] = await T.pix(f, { hq: true }); const D = {};
      const png = await T.export({ fmt: 'png' }), z = await unzip(png), n = [...z.keys()]; out.n = n.length; out.png = 0; for (const f of F) { const b = await createImageBitmap(new Blob([await z.get(n[f]).arrayBuffer()], { type: 'image/png' })), v = new OffscreenCanvas(640, 360), x = v.getContext('2d'); x.drawImage(b, 0, 0); out.png = Math.max(out.png, T.diff(x.getImageData(0, 0, 640, 360), ref[f]).max); }
      for (const [k, o] of [['mp4', { fmt: 'mp4' }], ['webm', { fmt: 'webm' }]]) { const b = await T.export(o), fr = await T.frames(b, F.map(f => (f + .5) / 30)); out[k] = Math.max(...fr.map((d, i) => T.diff(d, ref[F[i]]).mean)); D[k] = b; }
      const wrong = T.diff(ref[30], ref[47]).mean; out.wrong = wrong;
      // 透過 WebM：背景なしのプレビューと、アルファまで近い
      const wa = await T.export({ fmt: 'webm', trans: true }), fa = await T.frames(wa, [30.5 / 30], true), pa = await T.pix(30, { hq: true, trans: true }); let a = 0; for (let i = 3; i < pa.data.length; i += 4) a += Math.abs(pa.data[i] - fa[0].data[i]); out.alpha = a / (pa.data.length / 4);
      const g = await T.export({ fmt: 'gif', gfps: 10 }), dec = new ImageDecoder({ data: await g.arrayBuffer(), type: 'image/gif' }); await dec.completed; await dec.tracks.ready; out.gifN = dec.tracks.selectedTrack.frameCount; const gi = (await dec.decode({ frameIndex: 10 })).image, v = new OffscreenCanvas(640, 360), x = v.getContext('2d'); x.drawImage(gi, 0, 0); out.gif = T.diff(x.getImageData(0, 0, 640, 360), ref[30]).mean;
      // 音：プレビューの混ぜ方と、書き出したもの
      const mix = await T.mix(), snd = await T.sound(D.mp4); out.hits = [T.hits(mix, 48000, .1), T.hits(snd, 48000, .1)];
      // プレビュー（8bit・1/2）も、同じ絵を小さくしたもの
      const lo = await T.pix(30, { s: .5 }), q = new OffscreenCanvas(320, 180), y = q.getContext('2d'); y.imageSmoothingQuality = 'high'; const full = new OffscreenCanvas(640, 360); full.getContext('2d').putImageData(ref[30], 0, 0); y.drawImage(full, 0, 0, 320, 180); out.half = T.diff(y.getImageData(0, 0, 320, 180), lo).mean;
      return out;
    });
    R.eq('コマ数', r.n, 90); R.eq('連番 PNG は、プレビューと 1 画素も違わない', r.png, 0); R.is('MP4・WebM・GIF・透過 WebM が同じ絵', r.mp4 < 4 && r.webm < 4 && r.gif < 6 && r.alpha < 4 && r.wrong > r.mp4 * 2.5, r); R.eq('GIF のコマ数', r.gifN, 30); R.is('音の時刻', r.hits[0].length > 3 && r.hits[0].every(t => r.hits[1].some(u => Math.abs(u - t) < .04)), r.hits); R.is('1/2 の画質も同じ絵', r.half < 4, r.half);
  },
  async '編集しても失われない'(R, open) {
    const p = await ready(open); await p.ev(build); const F = [0, 30, 60, 89];
    const shot = () => p.ev(async F => { const o = []; for (const f of F) o.push(T.sum(await T.pix(f))); return o; }, F), a = await shot(), j = await p.ev(() => JSON.stringify(S.p.comps));
    await p.ev(async () => { S.sel = new Set(comp().layers.map(l => l.id)); run('dup'); run('del'); }); R.eq('複製して消すと同じ絵', await shot(), a);
    /* マットの相手は分けない。相手も一緒に分割すると、後ろ半分が前半分の相手を見たままになる（以前の版からの動き） */ await p.ev(() => { S.sel = new Set(comp().layers.filter(l => !comp().layers.some(x => x.matte?.src === l.id)).map(l => l.id)); S.f = 45; split(); }); R.eq('分割しても同じ絵', await shot(), a);
    await p.ev(() => { for (let i = 0; i < 3; i++) undo(-1); }); R.eq('取り消すと同じ中身', await p.ev(() => JSON.stringify(S.p.comps)), j); await p.ev(() => { for (let i = 0; i < 3; i++) undo(1); }); R.eq('やり直しても同じ絵', await shot(), a);
    await p.ev(() => { for (let i = 0; i < 3; i++) undo(-1); }); await p.ev(() => { S.sel = new Set(comp().layers.map(l => l.id)); copy(true); paste(); }); R.eq('切り取って貼っても同じ絵', await shot(), a);
    await reopen(p); R.eq('開き直しても同じ絵', await shot(), a);
    await p.ev(async () => { await T.idle(); await openFile(new File([await packProject()], 'a.moxion')); }); R.eq('作品ファイルから開いても同じ絵', await shot(), a);
    R.eq('開くときの確かめで、中身が変わらない', await p.ev(() => { const a = JSON.stringify(S.p), q = checkProject(JSON.parse(a)); return JSON.stringify(q) === a; }), true);
    // 版の履歴
    await p.ev(async () => { Save.dirty = true; await Save.now(); await Keep.snap?.(); }); R.is('版にする中身に、新しい項目が入る', await p.ev(() => { const s = JSON.stringify(S.p); return ['"rm":', '"pt":', '"gc":', '"vert":', '"wrapOn":', '"x":{"s"'].every(k => s.includes(k)); }));
    // コンポジションを複製・まとめる・フレームレートを変える
    await p.ev(() => run('compDup')); R.eq('コンポジションを複製しても同じ絵', await shot(), a);
    const e = await p.ev(async F => { const out = []; for (const f of F) out.push(await T.pix(f)); const c = comp(), k = 2; const q = x => Math.round(x * k); c.fps = 60; c.dur *= 2; c.work = c.work.map(q); for (const l of c.layers) { l.start = q(l.start); l.in = q(l.in); l.out = q(l.out); for (const z of listProps(l, true)) z.p.k?.forEach(x => { x.t = q(x.t); }); } S.rev++; let m = 0; for (const [i, f] of F.entries()) if (f && f < 89) m = Math.max(m, T.diff(out[i], await T.pix(f * 2)).mean); return m; }, F); R.is('フレームレートを 2 倍にしても、同じ時刻の絵がほぼ同じ', e < 3, e);
  },
  async '画面の写真'(R, open) {
    const p = await ready(open); const ids = await p.ev(build);
    await p.ev(async () => { theme = 'dark'; applyTheme(); const l = comp().layers.find(l => l.name === '長方形 1'); select(l.id); S.open.set(l.id, { mode: 'all', shut: new Set }); setFrame(30); await T.idle(); }); await wait(300); await p.shot('mix-dark');
    await p.ev(async () => { const l = comp().layers.find(l => l.pt); select(l.id); await T.idle(); }); await wait(200); await p.shot('mix-dark-part');
    await p.ev(async () => { theme = 'light'; applyTheme(); const l = comp().layers.find(l => l.type === 'video'); select(l.id); edit(l.id, addTrack, '点'); await T.idle(); $('#pn-time').scrollIntoView({ block: 'center' }); }); await wait(200); await p.shot('mix-light');
    for (const w of [900, 390]) { await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: 844, deviceScaleFactor: 1, mobile: false }); await wait(300); await p.ev(async () => { const l = comp().layers.find(l => l.name === '長方形 1'); select(l.id); $('#ed').classList.add('dR'); await T.idle(); }); await wait(600); await p.shot('mix-' + w); R.is(`幅 ${w}px で、設定パネルが横にはみ出さない`, await p.ev(() => { const b = $('#bodyR'); return b.scrollWidth <= b.clientWidth + 1; })); }
  },
};
