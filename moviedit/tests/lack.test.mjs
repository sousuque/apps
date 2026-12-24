// Safari にない機能を Chrome からわざと外し、補った版が本物と同じ結果になるかを確かめる（Safari そのものでは確かめていない）
import { ready, reopen, kit } from './lib.mjs';
import { LOOKS, setup } from './scale.test.mjs';
import { build } from './compat.test.mjs';
const MORE = { 色のフィルター: () => { Object.assign(v.filters, { brightness: 130, contrast: 80, saturate: 160, hue: 70 }); }, 色のフィルター2: () => { Object.assign(v.filters, { grayscale: 40, sepia: 60, invert: 30 }); }, 回したぼかし: () => { v.filters.blur = 20; v.transform.rotation = 25; v.transform.scale = 60; }, 字間: () => { g.disabled = false; g.text.letterSpacing = 9; g.text.align = 'left'; g.text.content = 'あいう<b>AB</b>\n字間'; g.text.stroke = { color: '#ff0000', width: 3 }; }, 楕円のぼかし: () => { addGen('censor', { mode: 'blur' }, null, 0); Object.assign(selClips()[0].censor, { form: 'ellipse', strength: 16, x: 60, y: 60 }); } };
export default {
  async 絵の補い(R, open) {
    const looks = { ...LOOKS, ...MORE }, shots = {};
    for (const [who, url] of [['ある', '/moviedit/'], ['ない', '/moviedit/?lack=filter,spacing']]) {
      const p = await ready(open, url); await p.ev(setup); if (who === 'ない') R.eq('フィルターが、足したものになっている', await p.ev(() => /native code/.test(String(Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'filter').set))), false);
      for (const [name, fn] of Object.entries(looks)) { await p.ev(async s => { await T.scene(s); }, String(fn)); (shots[name] ||= []).push(await p.ev(async () => { const b = new Uint8Array(T.small(await T.still()).buffer); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); })); }
      if (who === 'ない') await p.shot('lack');
    }
    for (const [name, [a, b]] of Object.entries(shots)) { const A = Buffer.from(a, 'base64'), B = Buffer.from(b, 'base64'); let s = 0, m = 0; for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); s += d; m = Math.max(m, d); } R.is(name, s / A.length < .8 && m < (name === '字間' ? 40 : 16), [+(s / A.length).toFixed(2), m]); }
  },
  async 保存と書き出しの補い(R, open) {
    const p = await ready(open, '/moviedit/?lack=filter,spacing,opfs'); R.eq('Worker の中で書く', await p.ev(() => CAN_WRITE), false);
    await p.ev(async () => { await T.fresh(); addClip(await T.add(await T.video({ name: 'a', sec: 2 })), 0); for (let i = 0; i < 200 && pendingWrites; i++) await __wait(50); await flushSave(); }); R.is('素材が、同じ中身で保存される', await p.ev(async () => { const m = S.project.media[0], a = new Uint8Array(await mediaRt.get(m.id).file.arrayBuffer()), b = new Uint8Array(await (await loadMediaFile(m.id)).arrayBuffer()); return a.length === b.length && a.every((v, i) => v === b[i]); }));
    await p.goto('/moviedit/?lack=filter,spacing,opfs&project=' + await p.ev(() => CUR)); await p.until(() => CUR && !loadingProject && mediaRt.get(S.project.media[0].id)?.status === 'ready'); await kit(p); R.near('開き直しても読める', (await p.ev(() => T.at(1))).n, 30, 1);
    // プロキシ（書きながら、前へ戻って書き直す）
    await p.ev(async () => { const m = S.project.media[0]; m.width *= 1; const job = { id: m.id, size: [90, '', 5e5], done: 0, token: PX.token }; window.__ok = await makeProxy(m, job); }); R.is('前へ戻って書き直すファイルも作れる', await p.ev(() => __ok && !!mediaRt.get(S.project.media[0].id).px));
    // 音声の符号化がないとき
    const r = await p.ev(async () => { const real = MB.canEncodeAudio, d = detectFormat; const src = String(d); formatInfo = null; const no = { ...MB }; Object.setPrototypeOf(no, Object.getPrototypeOf(MB)); no.canEncodeAudio = async c => c === 'pcm-s16'; const keep = MB; MB = no; const fi = await detectFormat(640, 360, 4e6), f = await T.export({ mbps: 4 }); MB = keep; formatInfo = null; const fr = await T.frames(f, [1.02]), s = await T.sound(f); return { fi: [fi.container, fi.acodec], name: f.name, n: T.read(fr[0]).n, hits: T.hits(s, 48000, .2).length }; });
    R.is('MOV に、圧縮しない音声で書き出す', r.fi.join() === 'mov,pcm-s16' && r.name === 'out.mov' && Math.abs(r.n - 30) <= 1 && r.hits >= 3, r);
  },
  async WebMと色の補い(R, open) { // Firefox で使う道（WebM・自分で直した色）を、Chrome で通す
    const p = await ready(open); const r = await p.ev(async () => {
      const cols = ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#808080', '#db7261', '#38b585', '#101010'], make = async (yuv, w, h) => {
        const out = new MB.Output({ format: new MB.WebMOutputFormat(), target: new MB.BufferTarget() }), pic = frameSource(w, h, 'vp9', { bitrate: 6e6, yuv, ms: true }), x = pic.x; out.addVideoTrack(pic.src, pic.rate(30)); await out.start();
        for (let i = 0; i < 40; i++) { if (yuv) cols.forEach((c, k) => { x.fillStyle = c; x.fillRect(k * w / 8, 0, w / 8 + 1, h); }); else for (let b = 0; b < 12; b++) { x.fillStyle = i >> b & 1 ? '#fff' : '#000'; x.fillRect(b % 4 * w / 5, Math.floor(b / 4) * h / 3, w / 5, h / 3); } await pic.add(i / 30, 1 / 30); }
        await out.finalize(); return new File([out.target.buffer], 'x.webm', { type: 'video/webm' });
      };
      await T.fresh(); const m = await T.add(await make(false, 320, 180)); addClip(m, 0); const ns = []; for (let i = 5; i < 25; i++) ns.push((await T.at(i / 30)).n - i);
      const px = []; for (const [w, h] of [[640, 360], [646, 362]]) { const [c] = await T.frames(await make(true, w, h), [.5]); px.push(cols.map((_, k) => [...c.getContext('2d').getImageData(Math.round((k + .5) * w / 8), h / 2, 1, 1).data].slice(0, 3))); } return { ns, m: [S.project.media[0].duration, S.project.media[0].fps], px, want: cols.map(hexOf => [1, 3, 5].map(i => parseInt(hexOf.slice(i, i + 2), 16))) };
    });
    R.eq('WebM でも、コマがずれない', r.ns, r.ns.map(() => 0)); R.is('長さとフレームレートも合う', Math.abs(r.m[0] - 4 / 3) < .002 && Math.abs(r.m[1] - 30) < .05, r.m); R.is('自分で直した色が、元と合う（幅が 4 の倍数でなくても）', r.px.every(l => l.every((c, k) => c.every((v, i) => Math.abs(v - r.want[k][i]) < 16))), r.px); R.eq('Chrome では、色を調べない', await p.ev(() => needsYuv('avc')), false);
  },
  async 書き終わる前に開く(R, open) { // 素材を書いている間に、同じ素材を別の作品として開いても、空のファイルを読まない
    const p = await ready(open); const r = await p.ev(async () => {
      await T.fresh(); const cw = FileSystemFileHandle.prototype.createWritable; FileSystemFileHandle.prototype.createWritable = async function () { await __wait(500); return cw.apply(this, arguments); };
      await addMedia(await T.image('#8a6', 'late')); const id = S.project.media[0].id, d = JSON.parse(projectJson()), busy = pendingWrites; await loadProjectData(d, uid(), 1, true); FileSystemFileHandle.prototype.createWritable = cw; return [busy > 0, mediaRt.get(id).status, S.project.media[0].width];
    }); R.eq('書き終わりを待って、正しく読む', r, [true, 'ready', 320]);
  },
  async 環境の案内(R, open) {
    const p = await ready(open); R.eq('足りない機能がなければ、何も出さない', await p.ev(() => dlg.open), false);
    const t = await p.ev(() => { localStorage.removeItem('moviedit.env'); const v = window.VideoEncoder; delete window.VideoEncoder; checkEnvironment(); const a = [dlg.open, dlg.textContent.includes('動画の書き出し')]; dlg.close(); checkEnvironment(); const b = dlg.open; window.VideoEncoder = v; localStorage.removeItem('moviedit.env'); return [...a, b]; }); R.eq('足りなければ、できないことを 1 度だけ知らせる', t, [true, true, false]);
  },
};
