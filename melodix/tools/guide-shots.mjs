// ガイドの画像（guide-img/）を撮り直す（node melodix/tools/guide-shots.mjs）。画面の見た目を変えたら動かす。
// guide.html の「1 曲目を作る」の手順どおりに作品を作り、1440×900 の画面を 2 倍の細かさで撮る
import fs from 'node:fs';
import { start, ready, wait } from '../tests/lib.mjs';
const DIR = new URL('../guide-img/', import.meta.url), B = await start();
try {
  const p = await ready(B.open); await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); await wait(500);
  // part は、下の編集パネルだけ（1440×440）
  const shot = async (name, part) => {
    await p.ev(() => { document.activeElement?.blur?.(); ascr.scrollTop = 0; $('#toasts').replaceChildren(); }); await p.move(700, 2); await wait(700); const y = part ? await p.ev(() => Math.round($('#pb').getBoundingClientRect().top)) : 0, h = part ? 440 : 900;
    const { data } = await p.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y, width: 1440, height: h, scale: 1 } });
    const w = await p.ev(async s => { const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: .82 })).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return [btoa(t), b.width, b.height]; }, data);
    fs.writeFileSync(new URL(name + '.webp', DIR), Buffer.from(w[0], 'base64')); console.log(name, w[1] + '×' + w[2], Math.round(w[0].length * .75 / 1024) + ' KB');
  };
  await shot('home');
  await p.click('#hNew'); await p.fill('dialog [name=n]', 'はじめての曲'); await p.fill('dialog [name=b]', '110'); await shot('new'); await p.click('dialog [type=submit]'); await p.until(() => !!P);
  const vol = (i, v) => p.ev((i, v) => { P.tracks[i].vol = v; }, i, v);
  await p.ev(() => { UI.bh = 440; layout(); P.key.scale = 'major'; commit('スケール'); placeProg(1); P.tracks[0].name = 'コード'; commit('トラックの名前'); fitArr(); }); await shot('chord');
  await p.ev(() => { player.seek(0); placeRhythm(0); P.tracks[1].clips[0].len = 1920 * 8; commit('クリップの長さ'); }); await shot('drums');
  const notes = (L, d) => L.map((p, i) => ({ id: 'g' + p + i, t: i * d, p, d, v: 96 }));
  await p.ev(N => { const q = Engine.PRESETS.find(x => x.name === '指弾きベース'); addInst(q.inst, q.name); const c = addClip(P.tracks[2], 0, 1920 * 8); c.notes = N; UI.grid = 480; openTab('roll'); Roll.ppb = 39.6; Roll.center = true; commit('ノートを入力'); }, notes([36, 43, 45, 40, 41, 36, 41, 43], 1920)); await shot('bass');
  await p.ev(N => { const q = Engine.PRESETS.find(x => x.name === 'ノコギリリード'); addInst(q.inst, 'メロディ'); const c = addClip(P.tracks[3], 0, 1920 * 8); c.notes = N; UI.grid = 480; openTab('roll'); Roll.ppb = 39.6; Roll.center = true; commit('ノートを入力'); }, notes([76, 79, 74, 71, 72, 76, 71, 67, 69, 72, 67, 72, 69, 72, 71, 74], 960)); await shot('roll', true);
  for (const [i, v] of [-8, -4, -4, -10].entries()) await vol(i, v); await p.ev(() => { P.tracks[0].fx.rev.on = P.tracks[3].fx.rev.on = true; S.clips.clear(); S.track = P.tracks[3].id; commit('音量'); openTab('mix'); }); await shot('mixer', true);
  await p.ev(() => openTab('fx')); await shot('fx', true); await p.ev(() => { S.track = P.tracks[1].id; S.clip = P.tracks[1].clips[0].id; openTab('step'); }); await shot('step', true);
  await p.ev(() => { S.track = P.tracks[3].id; S.clip = null; S.clips.clear(); openTab('mix'); return save(); });
  // 再生しているところ。1 小節目の終わりで撮る
  await p.ev(async () => { ascr.scrollTop = 0; player.play({ from: 0 }); syncBar(); loop(); while (player.now() < 1500) await __wait(10); }); const { data } = await p.send('Page.captureScreenshot', { format: 'png' }); await p.ev(() => { player.stop(); });
  { const w = await p.ev(async s => { const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: .82 })).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }, data); fs.writeFileSync(new URL('playing.webp', DIR), Buffer.from(w, 'base64')); console.log('playing'); }
  await p.ev(() => { player.seek(0); store.set('export', { fmt: 'mp3', range: 'all', bits: 16, sr: 44100, mp3: 192, ogg: 160, tail: 2, norm: true }); exportDialog(); }); await p.until(() => !!document.querySelector('dialog[open]')); await shot('export'); await p.key('Escape');
  await p.ev(() => { S.focus = 'arr'; selAll(); dup(); S.clips.clear(); S.track = P.tracks[0].id; S.clip = P.tracks[0].clips[0].id; fitArr(); openTab('mix'); }); await shot('longer');
  // 歌に似せた音で、音程の画面。2 つ目までを直したところ
  await p.ev(async () => {
    await window.Melodix.openProject(window.Melodix.newProject({ name: '歌', bpm: 110, key: { root: 0, scale: 'major' } })); const sr = 48000, L = [[60.3, .5], [62.35, .5], [63.7, 1], [null, .15], [67.25, .5], [65.3, .5], [64.4, 1], [null, .15], [62.3, .5], [59.7, .5], [60.35, 1.2]], n = Math.round(L.reduce((s, x) => s + x[1], 0) * sr), a = new Float32Array(n); let ph = 0, i = 0;
    for (const [m, sec] of L) { const s = i, e = Math.min(n, i + Math.round(sec * sr)); for (; i < e; i++) { if (m === null) continue; const t = (i - s) / sr, h = 440 * 2 ** ((m + .25 * Math.min(1, t * 3) * Math.sin(2 * Math.PI * 5.5 * t) - 69) / 12); ph += 2 * Math.PI * h / sr; let y = 0; for (let k = 1; k <= 12; k++) y += Math.sin(ph * k + k) / k; a[i] = y * .2 * Math.min(1, t / .05, (sec - t) / .08) * (.7 + .3 * Math.sin(Math.PI * t / sec)); } }
    await window.Melodix.importFiles([new File([Core.encodeWav([a], sr, 24)], '歌.wav')], { at: 0 }); UI.bh = 440; layout(); S.clips = new Set([P.tracks[0].clips[0].id]); openTab('pit'); await pitScan(); const N = pitNotes(); PI.sel = new Set(N.slice(0, 5).map(q => q.id)); pitSnap(1); PI.sel = new Set([N[5].id]); PI.ppb = 130; sizePit(); refresh(true);
  }); await shot('pitch', true);
  console.log('エラー', p.errors);
} finally { await B.stop(); }
process.exit(0);
