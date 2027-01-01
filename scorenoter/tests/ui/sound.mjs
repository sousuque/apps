// 録音した楽器の音：必要な楽器だけを読み、届かないときは計算した音で鳴らす
import { ready, score, wait } from '../lib.mjs';
const S0 = () => { const S = newScore({ insts: ['piano', 'violin', 'drums'], bars: 1, bpm: 240 }); writeNotes(S, 0, 0, 0, 0, 'c4+e4+g4/1'); writeNotes(S, 1, 0, 0, 0, 'a4/2 b5/2'); putEvent(S, { mi: 0, pi: 2, si: 0, vi: 0, t: 0 }, { d: 4, n: [{ p: 31, a: 0 }] }); return S; };
const watch = p => p.ev(() => { window.__smp = []; const f = PL.sample; PL.sample = function (i, m, ...a) { const r = f.call(this, i, m, ...a); __smp.push([i, m, !!r]); return r; }; });
export default {
  async 録音で鳴らす(R, open) {
    const p = await ready(open); await score(p, S0); await p.until(() => SND.files.size && [...SND.files.values()].every(f => f.ok)); R.eq('使う楽器のファイルだけを読む', await p.ev(() => [...SND.files.keys()].sort()), ['drums', 'piano12', 'piano4', 'piano8', 'violin']); await watch(p); await p.key('Space'); await p.until(() => __smp.length >= 6);
    R.eq('どの音も録音で鳴る', (await p.ev(() => __smp)).sort((a, b) => a[1] - b[1]), [['drums', 36, true], ['piano', 60, true], ['piano', 64, true], ['piano', 67, true], ['violin', 69, true], ['violin', 83, true]]); await p.until(() => !PL.on); R.is('失敗の知らせは出ない', await p.ev(() => !__said.some(s => /読み込めません/.test(s))));
    const e = await p.ev(async () => { const P = perform(E.S), f = d => Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length), top = (d, g) => { let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, g(d[i], i)); return m; }, a = await renderSong(E.S, P, { sr: 22050 }), b = await renderSong(E.S, P, { sr: 22050 }); return [f(a[0]), top(a[0], (v, i) => Math.abs(v - b[0][i])), top(a[0], Math.abs)]; }); R.is('書き出しも同じ録音で、何度でも同じ。割れない', e[0] > .01 && e[1] < 1e-3 && e[2] <= .98, e);
  },
  async 強さで録音が変わる(R, open) {
    const p = await ready(open); await score(p, () => newScore({ insts: ['piano'], bars: 1 })); await p.ev(async () => { await Promise.all(sndFiles('piano').map(n => SND.load(n))); return 1; }); R.eq('弱い・ふつう・強いで、別の録音を使う', await p.ev(() => [.3, .66, .95].map(v => SND.zones('piano', 60, v)[0][0].name)), ['piano4', 'piano8', 'piano12']);
    const q = await p.ev(async () => { const go = async v => { await SND.decode([['piano', 60, v]]); const cx = new OfflineAudioContext(1, 22050, 44100), pl = new Player(); pl.cx = cx; pl.sample('piano', 60, 0, .5, v, cx.destination); const d = (await cx.startRendering()).getChannelData(0); let e = 0, h = 0; for (let i = 1; i < d.length; i++) { e += d[i] ** 2; h += (d[i] - d[i - 1]) ** 2; } return [e, h / e]; }; return [await go(.3), await go(.66), await go(.95)]; }); R.is('強いほど大きく、明るい', q[0][0] < q[1][0] && q[1][0] < q[2][0] && q[0][1] < q[2][1], q);
  },
  async 届かないとき(R, open) {
    const p = await ready(open); await p.ev(() => { SND.url = n => 'sounds/none-' + n + '.bin'; }); await score(p, S0); await wait(300); await watch(p); await p.key('Space'); await p.until(() => __smp.length >= 6); R.is('計算した音で鳴り、知らせが出る', await p.ev(() => __smp.every(x => !x[2]) && __said.some(s => /録音を読み込めませんでした/.test(s)))); await p.ev(() => stopPlay(true)); p.errors.length = 0;
    await p.ev(() => { SND.url = n => 'sounds/' + n + '.bin'; __smp.length = 0; }); await p.key('Home'); await p.key('Space'); await p.until(() => __smp.length >= 6); R.is('つながったら、次の再生から録音に戻る', await p.ev(() => __smp.every(x => x[2])), await p.ev(() => __smp)); await p.until(() => !PL.on);
    await p.ev(() => { SND.files.clear(); SND.load = () => new Promise(() => { }); }); await p.key('Space'); await wait(60); R.is('読み込みの途中でもう一度押すと、やめる', await p.ev(() => !!WAIT && !PL.on)); await p.key('Space'); R.is('止まる', await p.ev(() => !WAIT && !PL.on));
  },
};
