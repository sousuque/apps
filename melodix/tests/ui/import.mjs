// 音声ファイルを読み込んだときの置き場所。サンプラーのトラックを選んでいても、段の上に落としたときだけ音源になる
import { ready, wait } from '../lib.mjs';
// 起動画面から新しい作品を開き、サンプラーとオーディオのトラックを置く。sel は選んでおくトラック
const setup = (p, sel) => p.ev(async sel => {
  const M = window.Melodix, a = Float32Array.from({ length: 44100 }, (_, i) => Math.sin(i / 20) * .3); window.F = n => new File([Core.encodeWav([a], 44100, 16)], n, { type: 'audio/wav' });
  await M.openProject(M.newProject({ name: '読み込み', tracks: [] }), true); addInst(Engine.samplerInst(null), 'サンプラー'); P.tracks.push(M.newTrack('audio', { name: '音声' })); commit('用意'); S.track = P.tracks[sel].id; __said.length = 0;
}, sel);
// 本物と同じ dragover・drop を、アレンジメントの row 段目（none は空いた所）に送る
const drop = async (p, row, ...names) => {
  await p.ev((row, names) => { const b = lanesBox.getBoundingClientRect(); let y = 1; while (y < b.height && clamp(rowAt(y), 0, P.tracks.length) !== (row === 'none' ? P.tracks.length : row)) y += 4; const d = new DataTransfer(); for (const x of names) d.items.add(F(x)); for (const type of ['dragover', 'drop']) lanesBox.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, clientX: b.left + 200, clientY: b.top + y, dataTransfer: d })); }, row, names);
  await p.until(k => Object.values(P.assets).length === k && ['読み込み', 'サンプラーの素材'].includes(H.list[H.i].label), names.length); await wait(200);
};
const look = p => p.ev(() => P.tracks.map(t => [t.type, P.assets[t.inst?.asset]?.name || '', t.clips.map(c => c.kind + ':' + c.name).join()]));
export default {
  async 空いた所に落とす(R, open) {
    const p = await ready(open);
    await setup(p, 0); await drop(p, 'none', 'a.wav', 'b.wav'); const r = await look(p);
    R.eq('サンプラーを選んでいても、音源は替わらない', r[0], ['midi', '', '']);
    R.eq('新しいオーディオのトラックに、順に並ぶ', [r.length, r[2]], [3, ['audio', '', 'audio:a,audio:b']]);
    R.is('2 つ目は、1 つ目の後ろから始まる', await p.ev(() => { const [a, b] = P.tracks[2]?.clips || []; return !!b && b.start >= C.clipEnd(a, P); }));
    await p.key('Ctrl+Z'); R.eq('1 回で取り消せる', (await look(p)).length, 2);
    await setup(p, 1); await drop(p, 'none', 'a.wav'); R.eq('オーディオのトラックを選んでいても、新しいトラックに置く', await look(p), [['midi', '', ''], ['audio', '', ''], ['audio', '', 'audio:a']]);
  },
  async 段に落とす(R, open) {
    const p = await ready(open);
    await setup(p, 1); await drop(p, 0, 'a.wav'); R.eq('サンプラーの段に落とすと、音源になる', await look(p), [['midi', 'a.wav', ''], ['audio', '', '']]);
    await setup(p, 0); await drop(p, 1, 'a.wav'); R.eq('オーディオの段に落とすと、その段に置く', await look(p), [['midi', '', ''], ['audio', '', 'audio:a']]);
  },
  async メニューから読み込む(R, open) {
    const p = await ready(open); await setup(p, 0);
    await p.ev(() => { const d = new DataTransfer(), i = document.querySelector('#fimp'); d.items.add(F('a.wav')); i.files = d.files; i.dispatchEvent(new Event('change')); }); await p.until(() => Object.keys(P.assets).length === 1); await wait(200);
    R.eq('素材の一覧に足すだけで、トラックは変わらない', await look(p), [['midi', '', ''], ['audio', '', '']]);
    R.is('サンプルの一覧を開いて、知らせる', await p.ev(() => UI.ltab === 'smp' && __said.some(s => /1 件の素材/.test(s))));
  },
};
