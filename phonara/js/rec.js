/* マイクの録音と再生。録音中の音は、閉じても残るように 1 秒ごとに端末へ書く */
import { live } from './store.js';
import { toInt16 } from './model.js';
let ctx = null;
export function audio() { if (!ctx || ctx.state === 'closed') ctx = new AudioContext(); ctx.resume().catch(() => { }); return ctx; }
const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch { } };
export const LIMIT = 600;
const WHY = { NotAllowedError: 'マイクを使えませんでした（ブラウザの設定でマイクを許可してください）', SecurityError: 'マイクを使えませんでした（ブラウザの設定でマイクを許可してください）', NotFoundError: 'マイクが見つかりません（つないでから、もう一度押してください）', NotReadableError: 'マイクを使えませんでした（ほかのアプリを閉じてください）', AbortError: 'マイクを使えませんでした（ほかのアプリを閉じてください）' };
const PROC = { echoCancellation: '反響の除去', noiseSuppression: '雑音の抑制', autoGainControl: '音量の自動調整' };
/* 補正が切れたかどうかを、つながったマイクの設定で確かめる。{ on: 切れなかったもの, dim: 確かめられないもの } */
export function processed(set) { const k = Object.keys(PROC); return { on: k.filter(x => set[x] && set[x] !== 'none').map(x => PROC[x]), dim: k.filter(x => set[x] === undefined).map(x => PROC[x]) }; }
/* 始める。返すのは { fs, note, warn, stop() → Float32Array }。onData は届いた音ごと、onEnd はマイクが外れたとき */
export async function record({ id, onData, onEnd }) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('このブラウザか、この開き方では録音できません（https のアドレスで開いてください）');
  const c = audio(); let st; session('play-and-record');
  try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 1 } } }); }
  catch (e) { session('auto'); throw new Error(WHY[e.name] || 'マイクを使えませんでした（つなぎ直して、もう一度押してください）'); }
  try {
    await (c.rec ??= c.audioWorklet.addModule('js/rec-worklet.js'));
    const track = st.getAudioTracks()[0], p = processed(track.getSettings?.() || {}), src = c.createMediaStreamSource(st), node = new AudioWorkletNode(c, 'phonara-rec', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] }), fs = c.sampleRate;
    const parts = []; let n = 0, kept = 0, done = null, wake = null;
    const note = p.on.length ? `${p.on.join('・')}が入ったままの録音` : p.dim.length ? `${p.dim.join('・')}を切れたか確かめられない録音` : '', at = Date.now(), join = from => { let m = 0; for (let i = from; i < parts.length; i++) m += parts[i].length; const o = new Float32Array(m); let q = 0; for (let i = from; i < parts.length; i++) { o.set(parts[i], q); q += parts[i].length; } return o; };
    let from = 0; const keep = () => { const x = join(from); from = parts.length; kept = n; if (x.length) live.add({ id, fs, at, note, pcm: toInt16(x) }).catch(e => console.warn('途中の録音を残せません', e)); };
    node.port.onmessage = ({ data }) => { if (!data) return done?.(); parts.push(data); n += data.length; onData(data, n / fs); if (n - kept >= fs) keep(); };
    src.connect(node).connect(c.destination); track.onended = () => onEnd(); navigator.wakeLock?.request('screen').then(w => { wake = w; if (done) w.release(); }).catch(() => { });
    return {
      fs, note, at, warn: p.on.length ? `${p.on.join('・')}を切れませんでした。測定値が変わることがあります` : p.dim.length ? `${p.dim.join('・')}を切れたか、確かめられません` : '', bad: p.on.length > 0,
      async stop() { track.onended = null; await Promise.race([new Promise(r => { done = r; node.port.postMessage(0); }), new Promise(r => setTimeout(r, 400))]); done ??= () => { }; src.disconnect(); node.disconnect(); st.getTracks().forEach(t => t.stop()); wake?.release().catch(() => { }); session('auto'); return join(0); },
    };
  } catch (e) { st.getTracks().forEach(t => t.stop()); session('auto'); console.warn(e); throw new Error('録音を始められませんでした（ページを開き直してください）'); }
}

/* ---------- 再生 ---------- */
let on = null;
export const playing = () => on && { key: on.key, t: Math.min(on.b, on.a + Math.max(0, ctx.currentTime - on.at)) };
export function stopPlay() { if (!on) return; const p = on; on = null; p.src.onended = null; try { p.src.stop(); } catch { } p.end(); }
export function play(key, x, fs, a, b, end) {
  stopPlay(); const c = audio(), i = Math.max(0, Math.round(a * fs)), j = Math.min(x.length, Math.round(b * fs)); if (j - i < 2) return end();
  /* 切り口でプツッと鳴らないように、両端 2 ミリ秒だけならす */
  const d = x.slice(i, j), f = Math.min(d.length >> 1, Math.round(fs * .002)); for (let k = 0; k < f; k++) { d[k] *= k / f; d[d.length - 1 - k] *= k / f; }
  const buf = c.createBuffer(1, d.length, fs); buf.copyToChannel(d, 0); const src = c.createBufferSource(); src.buffer = buf; src.connect(c.destination); src.start();
  on = { key, a, b, src, at: c.currentTime + (c.baseLatency || 0), end }; src.onended = () => { if (on?.src === src) { on = null; end(); } };
}
