// 負荷を、第 6 回の前の版と続けて測る。かかった時間はほかのソフトの負荷で何倍も変わるので、Chrome の CPU 時間で比べる。名前を付けて頼んだときだけ動かす（node melodix/tests/run.mjs load）
import { ready, wait } from '../lib.mjs';
export const manual = true;
// トラックとエフェクトの多い曲：10 トラック、どれも EQ・コンプ・ディレイ・リバーブを入れる。24 トラックだと、前の版でも再生が追いつかない
const heavy = () => { const E = Engine, M = window.Melodix, T = []; for (let i = 0; i < 10; i++) { const f = E.FX(); f.eq.on = f.comp.on = f.delay.on = f.rev.on = true; f.rev.size = 1.8 + i % 3; T.push(M.newTrack(i % 6 ? 'midi' : 'drum', { name: 't' + i, vol: -14, ...(i % 6 ? { inst: E.synth(['エレピ', 'シンセベース', 'ノコギリリード', 'プラック', 'ベル'][i % 5]) } : {}), fx: f, clips: [M.newClip(0, 1920 * 8, { loop: 1920, notes: Array.from({ length: 8 }, (_, k) => ({ id: 'n' + i + '-' + k, t: k * 240, p: i % 6 ? 40 + i + k * 2 : [36, 42, 38, 42][k % 4], d: 220, v: 90 })) })] })); } return M.newProject({ id: 'heavy', name: '重い曲', tracks: T }); };
export default {
  async 直す前との負荷(R, open, B) {
    const cpu = async () => (await B.send('SystemInfo.getProcessInfo')).processInfo.filter(x => x.type === 'renderer').reduce((s, x) => s + x.cpuTime, 0);
    const P = [['前', await ready(open, '/__base/melodix/')], ['今', await ready(open)]], T = { 前: [], 今: [] };
    for (let k = 0; k < 4; k++) for (const [n, p] of k % 2 ? [...P].reverse() : P) { await p.front(); const c0 = await cpu(); await p.ev(`(async()=>{const p=(${heavy})(),b=window.__bank??=new Engine.Bank(),t=performance.now();await Engine.render(p,b,{from:0,to:1920*2,tail:.5});return performance.now()-t})()`); T[n].push((await cpu() - c0) * 1000); }
    const mid = L => [...L].sort((a, b) => a - b)[1]; R.note(`10 トラックの 4.5 秒を書き出す CPU 時間：前 ${T.前.map(Math.round)} ms、今 ${T.今.map(Math.round)} ms`); R.is('重くなっていない（2 割まで）', mid(T.今) < mid(T.前) * 1.2, [mid(T.前), mid(T.今)]);
    // 再生して、音の時計が止まらないか（currentTime の進みと、本当の時間を比べる）を見る
    for (const [n, p] of P) { await p.front(); await p.ev(`(async()=>{await window.Melodix.openProject((${heavy})())})()`); await wait(1500); const r = await p.ev(async () => { const pl = window.Melodix.player; pl.play({ from: 0 }); await new Promise(r => setTimeout(r, 1500)); const c0 = pl.ctx.currentTime, t0 = performance.now(), s0 = pl.ctx.playbackStats ? [pl.ctx.playbackStats.underrunEvents, pl.ctx.playbackStats.underrunDuration] : null; await new Promise(r => setTimeout(r, 6000)); const s1 = pl.ctx.playbackStats ? [pl.ctx.playbackStats.underrunEvents, pl.ctx.playbackStats.underrunDuration] : null, o = { rate: (pl.ctx.currentTime - c0) / ((performance.now() - t0) / 1000), s0, s1 }; pl.stop(); return o; }); R.note(`${n}：再生の進み ${(r.rate * 100).toFixed(1)}%、音切れの記録 ${JSON.stringify([r.s0, r.s1])}`); }
  },
  async 送りにまとめると軽くなるか(R, open) {
    const p = await ready(open); const r = await p.ev(`(async()=>{const mk=${heavy},b=new Engine.Bank(),run=async p=>{const t=performance.now();await Engine.render(p,b,{from:0,to:1920*2,tail:.5});return Math.round(performance.now()-t)},a=mk(),q=mk();const f=Engine.FX();Object.assign(f.rev,{on:true,mix:100});q.buses=[{id:'R',name:'r',kind:'ret',vol:0,pan:0,mute:false,solo:false,fx:f}];for(const t of q.tracks){t.fx.rev.on=false;t.sends=[{to:'R',amt:-14}]}const o=[];for(let i=0;i<3;i++)o.push([await run(a),await run(q)]);return o})()`);
    R.note('リバーブをトラックごと・リターン 1 つ：' + JSON.stringify(r));
  },
};
