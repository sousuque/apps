// 画面録画とカメラ録画。カメラ・マイク・画面は、ブラウザが作る見本の映像と音を使う（本物の機器では確かめていない）
import { ready, reopen, menu, wait } from './lib.mjs';
const done = p => p.until(() => !REC && S.project.clips.some(c => isMedia(c) && !isAudioClip(c)) && S.project.media.every(m => mediaRt.get(m.id)?.status === 'ready' && mediaRt.get(m.id).audio !== 'loading'));
export default {
  async カメラ録画(R, open) {
    const p = await ready(open); await p.ev(async () => { await T.fresh(1280, 720); seekTo(2); });
    await p.click('#capBtn'); await wait(480); await p.click('#ctx [data-ci="1"]'); await p.until(() => $('#cpView')?.videoWidth > 0); R.is('カメラとマイクを選べる', await p.ev(() => $('#cpCamId').options.length > 0 && $('#cpMicId').options.length > 0)); await p.shot('camera');
    await p.click('[data-cpsize="720"]'); await p.until(() => !$('#cpGo').disabled); await p.click('#cpGo'); await p.until(() => !!REC); R.eq('録画中の表示が出る', await p.ev(() => [$('#recBar').classList.contains('on'), $('#recWhat').textContent, REC.kind]), [true, '録画中', 'camera']);
    await wait(2500); await p.key('Space'); await done(p);
    const r = await p.ev(async () => { const m = S.project.media[0], c = T.clips(); const a = await T.still(2.5), k = a.getContext('2d').getImageData(0, 0, a.width, a.height).data; let s = new Set(); for (let i = 0; i < k.length; i += 401 * 4) s.add((k[i] >> 5) * 64 + (k[i + 1] >> 5) * 8 + (k[i + 2] >> 5)); return { name: m.name, w: m.width, h: m.height, d: m.duration, au: m.hasAudio, clips: c, t: S.t, colors: s.size, input: !!mediaRt.get(m.id).sink, first: mediaRt.get(m.id).firstTs }; });
    R.is('素材ビンに入り、録り始めた位置に、映像と音声がリンクして並ぶ', /^カメラ 1\./.test(r.name) && r.au && r.w >= 640 && r.clips.length === 2 && r.clips.every(c => c.s === 2), r); R.is('長さが合う', r.d > 1.8 && r.d < 4.5 && Math.abs(r.clips[0].e - r.clips[0].s - r.d) < .1, r); R.is('絵が入っていて、頭から読める', r.colors > 2 && r.input && r.first < .1, r);
    // 時間の情報が付いているので、途中へ飛んで再生できる
    R.is('途中へ飛べて、再生できる', await p.ev(async () => { const m = S.project.media[0], v = loadVideoEl(mediaRt.get(m.id).url); await waitEvent(v, 'loadedmetadata'); const ok = isFinite(v.duration) && Math.abs(v.duration - m.duration) < .3; await seekVideo(v, 1); return ok && Math.abs(v.currentTime - 1) < .1; }));
    R.is('音が入っている', await p.ev(() => { const d = mediaRt.get(S.project.media[0].id).abuf.getChannelData(0); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); return m > .01; }));
    await p.key('Ctrl+Z'); R.eq('取り消すと、置いたものが消え、素材は残る', await p.ev(() => [S.project.clips.length, S.project.media.length]), [0, 1]); await p.key('Ctrl+Shift+Z');
    R.is('書き出せる', await p.ev(async () => { const f = await T.export({ mbps: 4 }); return f.size > 1e4; })); await reopen(p); R.eq('開き直しても残る', await p.ev(() => S.project.clips.length), 2);
    // タイムラインを再生しながら録る。ふさがっているトラックは避ける
    await p.ev(() => { seekTo(2.2); captureCamera(); }); await p.until(() => !!$('#cpPlay')); await p.click('#cpGo'); await p.until(() => !!REC && P.playing); await wait(900); await p.ev(() => stopRecording()); await p.until(() => !REC && S.project.clips.length === 4); R.eq('空いている上のトラックに置く', await p.ev(() => T.clips().filter(c => c.s === 2.2).map(c => c.t)), ['V2', 'A2']);
    R.eq('終わると、カメラとマイクを放す', await p.ev(async () => { const s = await navigator.mediaDevices.getUserMedia({ video: true }); const n = s.getTracks().length; s.getTracks().forEach(t => t.stop()); return [n, REC]; }), [1, null]);
  },

  async 画面録画(R, open) {
    const p = await ready(open); await p.ev(async () => { await T.fresh(1280, 720); });
    // 本物の画面の代わりに、動く絵と音を渡す（選ぶ画面はブラウザのものなので、ここでは出ない）
    await p.ev(() => {
      window.__fake = (w = 800, h = 600, sound = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); let i = 0; const t = setInterval(() => { x.fillStyle = '#2060c0'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(i++ * 5 % w, 100, 60, 60); }, 33); const s = c.captureStream(30); if (sound) { const o = actx.createOscillator(), d = actx.createMediaStreamDestination(); o.frequency.value = 700; o.connect(d); o.start(); s.addTrack(d.stream.getAudioTracks()[0]); } window.__stop = () => clearInterval(t); return s; };
      navigator.mediaDevices.getDisplayMedia = async o => { window.__ask = o; return window.__scr = __fake(); };
    });
    await p.ev(() => captureScreen()); await p.shot('screenrec'); await p.click('#cpCam'); await p.click('#cpMic'); await p.click('#cpGo'); await p.until(() => !!REC); R.eq('音も頼む', await p.ev(() => [__ask.audio, REC.parts.length]), [true, 2]); await wait(2200);
    await p.ev(() => { const t = __scr.getVideoTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); }); await done(p); await p.until(() => S.project.media.length === 2 && S.project.clips.length >= 3);
    const r = await p.ev(async () => { const c = S.project.clips.filter(c => !isAudioClip(c)); return { t: T.clips(), m: S.project.media.map(m => [m.name.replace(/\..*/, ''), m.width, m.height, m.hasAudio, +m.duration.toFixed(1)]), small: c[1].transform, px: await T.px(.8, .1, .9) }; });
    R.eq('画面とカメラが、別々の素材とトラックになる', [r.m.map(m => m[0]), r.t.map(c => c.t)], [['画面 1', 'カメラ 1'], ['V1', 'A1', 'V2']]); R.is('カメラは右下に小さく重なる', r.small.scale === 26 && r.small.x > 1000 && r.small.y > 560, r.small); R.is('画面の色と大きさが合う', r.m[0][1] === 800 && r.m[0][2] === 600 && r.m[0][3] && r.m[0][4] > 1.5 && r.m[0][4] < 4, r); await p.ev(() => T.still(1)); await p.shot('screenrec-done');
    R.is('パソコンの音とマイクが混ざって入る', await p.ev(() => { const d = mediaRt.get(S.project.media[0].id).abuf.getChannelData(0); let re = 0, im = 0; for (let i = 24000; i < 48000; i++) { re += d[i] * Math.cos(2 * Math.PI * 700 * i / 48000); im += d[i] * Math.sin(2 * Math.PI * 700 * i / 48000); } return Math.hypot(re, im) / 24000 > .1; }));
    // 選ばなかったとき・許可がないとき・途中で録画をやめて一覧に戻ったとき
    const no = await p.ev(async () => { navigator.mediaDevices.getDisplayMedia = async () => { throw new DOMException('x', 'NotAllowedError'); }; captureScreen(); $('#cpGo').click(); await __wait(200); const a = T.toast(); navigator.mediaDevices.getDisplayMedia = undefined; captureScreen(); return [a, T.toast(), dlg.open, REC]; }); R.is('やめたとき・使えないときは、理由を出す', no[0].includes('録画をやめました') && no[1].includes('録画できません') && !no[2] && !no[3], no);
    await p.ev(async () => { navigator.mediaDevices.getDisplayMedia = async () => __fake(640, 480, false); captureScreen(); $('#cpCam').checked = false; $('#cpMic').checked = false; $('#cpGo').click(); }); await p.until(() => !!REC); await wait(1200); await p.ev(() => showHome()); R.is('録画中に一覧へ戻っても、止めて保存する', await p.ev(async () => { const r = await dbGet(CUR), d = JSON.parse(r.data); return !REC && d.media.length === 3 && d.media[2].name.startsWith('画面 2') && !d.media[2].hasAudio; }));
  },
};
