// TAB だけの楽譜・変則チューニングとカポ・ギターの奏法を、マウスとキーで
import { ready, score, text, menu, pick, press, at, wait } from '../lib.mjs';
const frets = (p, pi = 0) => p.ev(pi => { const pos = tabPos(E.S, E.ix, pi), T = strOf(E.S.parts[pi]); return E.ix.seq[pi + '.0.0'].filter(o => o.e.n).map(o => o.e.n.map(n => { const q = pos.get(n); if (!q) return '?'; if (!n.hm && T[q[0]] + q[1] !== midiOf(n)) throw new Error('高さが合わない'); return (q[0] + 1) + '-' + q[1]; }).join('+')).join(' '); }, pi);
const parts = async (p, ...L) => { const c = await p.ev(() => { E.tab = 'parts'; refreshLeft(true); const r = document.querySelector('.part .ib.sm:last-child').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await p.click(...c); return pick(p, ...L); };
// 段の、弦 s・拍 b の画面での位置
const spot = (p, s, mi, t) => p.ev((s, mi, t) => { const x = xAt(E.L, mi, t * PPQ), r = pageEls[x.page].box.getBoundingClientRect(), k = pxmm(); return [r.x + (x.x + .6 * E.L.sp) * k, r.y + (x.sys.ys[0] + (s - 1) * TG * E.L.sp) * k]; }, s, mi, t);
export default {
  async TABだけの楽譜に数字キーで入れる(R, open) {
    const p = await ready(open); await score(p, () => newScore({ insts: ['guitar'], bars: 3, bpm: 120 })); await parts(p, 'TAB 譜', 'TAB だけ'); R.eq('段は TAB の 1 つだけ', await p.ev(() => [E.L.F.length, E.L.F[0].str.length]), [1, 6]);
    // 公式のとおり：0〜9 がフレット、Shift+数字が音価、↑↓ が弦
    await p.key('Shift+4'); await p.key('5'); await p.key('Right'); await p.key('7'); await p.key('Right'); await p.key('Down'); await p.key('8'); await p.key('Right'); await p.key('1'); await p.key('2');
    R.eq('数字はカーソルの弦に置き、→ で次へ。続けて打つと 2 桁', await frets(p), '1-5 1-7 2-8 2-12'); R.eq('8 分音符で入る', (await text(p)).split(' | ')[0].split(' ').slice(0, 4).every(x => x.endsWith('/8')), true);
    // 和音：同じ拍の別の弦に打つと、足される
    await p.ev(() => { fGo({ mi: 1, pi: 0, si: 0, vi: 0, t: 0 }); E.str = 5; E.typed = null; }); await p.key('Shift+3'); await p.key('3'); for (const [k, s] of [['2', 4], ['0', 3], ['1', 2], ['0', 1]]) { await p.ev(s => { E.str = s; E.typed = null; }, s); await p.key(k); } R.eq('C の形', (await frets(p)).split(' ')[4], '5-3+4-2+3-0+2-1+1-0');
    // マウス：弦を押して置き、数字で替える
    await p.click(...await spot(p, 3, 2, 0)); await p.key('0'); R.eq('弦を押して数字を打つと、その弦に置く', (await frets(p)).split(' ')[5], '3-0'); await p.key('9'); R.eq('選んだ音のフレットを替える', (await frets(p)).split(' ')[5], '3-9'); await p.key('Ctrl+Down'); R.eq('同じ高さのまま、隣の弦へ', (await frets(p)).split(' ')[5], '4-14');
    await p.shot('tab-only'); await p.ev(() => { while (E.hp) undo(); }); R.eq('最初まで取り消せる', await p.ev(() => [E.S.parts[0].tab ?? 0, E.ix.seq['0.0.0'].some(o => o.e.n)]), [0, false]);
  },
  async チューニングとカポ(R, open) {
    const p = await ready(open); await score(p, () => { const S = newScore({ insts: ['guitar'], bars: 2 }); writeNotes(S, 0, 0, 0, 0, 'd2/4 a2/4 d3/4 f#3/4 | e4/1'); S.parts[0].tab = 1; return S; }); const midi = () => p.ev(() => perform(E.S).notes.map(n => n.m).join()); const m0 = await midi(); R.is('標準では、低い D が弾けないと出る', await p.ev(() => /弾けない音が 1 個/.test(document.querySelector('#lBody').textContent)));
    await parts(p, 'チューニングとカポ…'); await p.ev(() => { const s = document.querySelectorAll('dialog select')[0]; s.value = '4'; s.dispatchEvent(new Event('change')); }); await p.shot('tune'); R.is('変える前に、弾けるかが分かる', await p.ev(() => !/弾けない/.test(document.querySelector('dialog').textContent))); await press(p, '変更する', 'dialog'); R.eq('オープン D なら、すべて弾ける', await frets(p), '6-0 5-0 4-0 3-0 1-2'); R.eq('鳴る高さは変わらない', await midi(), m0);
    await parts(p, 'チューニングとカポ…'); await p.ev(() => { const s = document.querySelectorAll('dialog select')[1]; s.value = '2'; s.dispatchEvent(new Event('change')); }); R.is('弾けない高さを知らせる', await p.ev(() => /弾けない音が 1 個/.test(document.querySelector('dialog').textContent))); await press(p, '変更する', 'dialog'); await wait(100); R.eq('数字はカポから数える', await frets(p), '? 6-5 5-3 4-2 1-0'); R.is('お知らせに出る', await p.ev(() => __said.some(x => /弾けない音が 1 個/.test(x)))); R.eq('鳴る高さは変わらない', await midi(), m0); await p.shot('capo');
  },
  async 奏法を付けて鳴らす(R, open) {
    const p = await ready(open); await score(p, () => { const S = newScore({ insts: ['eguitar'], bars: 3, bpm: 60 }); writeNotes(S, 0, 0, 0, 0, 'a4/4 b4/4 g4/4 a4/4 | e4/4 g4/4 e5/2 | c4/8 c4/8 c4/8 c4/8 r/2'); S.parts[0].tab = 1; return S; }); const id = await p.ev(() => E.ix.seq['0.0.0'].map(o => o.e.id)); await p.ev(() => { E.tab = 'marks'; refreshLeft(true); });
    const chip = async (i, l) => { await p.ev(i => setSel(i.map(id => ({ id }))), i.map(k => id[k])); await press(p, l, '#pn-p-gt'); };
    await chip([0], 'full'); await chip([1], 'full → 戻す'); await chip([2, 3], 'H・P'); await chip([4, 5], 'スライド'); await chip([6], 'ビブラート'); await chip([7, 8, 9, 10], 'P.M.'); await chip([6], 'N.H.');
    const N = await p.ev(() => { const P = perform(E.S); return P.notes.map(n => ({ m: n.m, t: n.t / PPQ, d: n.dur / PPQ, b: n.b && [bendAt(n.b, 0), bendAt(n.b, PPQ * .5), +bendAt(n.b, PPQ * .99).toFixed(2)] })); });
    R.eq('チョーキング：半音 2 つぶん上がる', N[0].b, [0, 2, 2]); R.eq('上げてから戻る', N[1].b, [0, 2, 0]); R.eq('スライド：次の音（3 半音上）へ', N[4].b.map(v => Math.round(v)), [0, 0, 3]); R.is('ビブラート：揺れる', N[6].b != null); R.is('パームミュート：短い', N[7].d < .25, N[7].d); R.is('ハンマリング：つながる', N[2].d === 1, N[2].d); await p.ev(() => setSel([])); await p.shot('techs');
    // 音声の波形で、高さを測る（はじめと、上がり切ったあと）
    const hz = await p.ev(async () => { const S = E.S, [d] = await renderSong(S, perform(S), { sr: 22050, mono: true }), at = t => { const s = Math.round(t * 22050), n = 2200; let best = 0, bl = 1; for (let l = 40; l < 110; l++) { let v = 0; for (let i = 0; i < n; i++) v += d[s + i] * d[s + i + l]; if (v > best) { best = v; bl = l; } } for (let l = 40; l < bl * .6; l++) { /* 倍の長さの周期を、取り違えない */ let v = 0; for (let i = 0; i < n; i++) v += d[s + i] * d[s + i + l]; if (v > best * .85) { bl = l; best = v; while (true) { let w = 0; for (let i = 0; i < n; i++) w += d[s + i] * d[s + i + bl + 1]; if (w <= best) break; best = w; bl++; } break; } } const c = l => { let v = 0; for (let i = 0; i < n; i++) v += d[s + i] * d[s + i + l]; return v; }, x = c(bl - 1), y = c(bl), z = c(bl + 1); return 22050 / (bl + (x - z) / (2 * (x - 2 * y + z))); }; return [at(.02), at(.6)]; });
    R.near('波形でも、はじめは A4', 1200 * Math.log2(hz[0] / 440), 0, 35); R.near('上がり切ると B4', 1200 * Math.log2(hz[1] / 440), 200, 35);
  },
};
