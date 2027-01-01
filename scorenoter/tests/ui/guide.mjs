// ガイド（guide.html）の手順どおりに打つと、書いてあるとおりの曲になる
import { ready, score, text, at, wait } from '../lib.mjs';
const keys = async (p, s) => { for (const k of s.split(' ')) await p.key(k); }, A = 'c4/4 c4/4 g4/4 g4/4 | a4/4 a4/4 g4/2 | f4/4 f4/4 e4/4 e4/4 | d4/4 d4/4 c4/2', B = 'g4/4 g4/4 f4/4 f4/4 | e4/4 e4/4 d4/2';
const bar = (p, mi, si = 0) => p.ev((mi, si) => { const s = E.L.sys.find(s => mi >= s.a && mi <= s.b), b = s.bars[mi - s.a], r = pageEls[s.page].box.getBoundingClientRect(), k = pxmm(); return [r.left + (b.xe - 1) * k, r.top + (s.ys[si] + 1.5 * E.L.sp) * k]; }, mi, si), rest = (p, mi, si = 0) => p.ev((mi, si) => E.ix.seq['0.' + si + '.0'].find(o => o.mi === mi).e.id, mi, si).then(id => at(p, id));
const TUNE = '3 C Ctrl+Down C G Ctrl+Up G A A 2 G 3 F F E E D D 2 C';
export default {
  async きらきら星(R, open) {
    const p = await ready(open); await score(p, () => newScore({ insts: ['voice'], bars: 12 })); await keys(p, TUNE); R.eq('最初の 4 小節', (await text(p)).split(' | ').slice(0, 4).join(' | '), A);
    await p.key('Home'); await p.click(...await rest(p, 4)); await keys(p, '3 G Ctrl+Up G F F E E 2 D'); R.eq('5・6 小節目', (await text(p)).split(' | ').slice(4, 6).join(' | '), B);
    await wait(600); await p.dbl(...await bar(p, 4)); await p.click(...await bar(p, 5), { mods: 8 }); R.eq('ダブルクリックと Shift+クリックで 2 小節', await p.ev(() => E.bar && [E.bar.m0, E.bar.m1]), [4, 5]); await p.key('R');
    await wait(600); await p.dbl(...await bar(p, 0)); await p.click(...await bar(p, 3), { mods: 8 }); await p.key('Ctrl+C'); await p.click(...await rest(p, 8)); await p.key('Ctrl+V'); R.eq('くり返しとコピーで、全部できる', await text(p), [A, B, B, A].join(' | '));
  },
  async ピアノ(R, open) {
    const p = await ready(open); await score(p, () => newScore({ insts: ['piano'], bars: 4 })); await p.click(...await rest(p, 0, 1)); await p.ev(() => { window.__n = E.S.measures.length; }); const C = 'C Ctrl+Down Shift+E Shift+G', F = `F Shift+A Shift+C ${C}`; await keys(p, `1 C Shift+E Shift+G 2 ${F} ${F} G Shift+B Shift+D ${C}`);
    R.eq('左手', (await text(p, 0, 1)).split(' | ').slice(0, 4).join(' | '), 'c3+e3+g3/1 | f3+a3+c4/2 c3+e3+g3/2 | f3+a3+c4/2 c3+e3+g3/2 | g3+b3+d4/2 c3+e3+g3/2'); await p.click(...await rest(p, 0, 0)); await keys(p, TUNE); await p.click('.barb[data-bar="-1"]'); R.eq('右手（増えた小節は − で消せる）', await text(p), A);
  },
  async 書き方の例(R, open) {
    const p = await ready(open), go = async s => { await score(p, () => newScore({ insts: ['flute'], bars: 2 })); await keys(p, s); return (await text(p)).split(' | ')[0]; };
    R.is('付点', (await go('3 . C 4 D')).startsWith('c5/4. d5/8 ')); R.is('3 連符', (await go('4 Shift+3 C D E')).startsWith('c5/8T d5/8T e5/8T ')); R.is('和音', (await go('3 C Shift+E Shift+G')).startsWith('c5+e5+g5/4 ')); R.is('♯', (await go('3 C = F')).startsWith('c5/4 f#5/4 ')); R.is('空の小節の途中から', (await go('3 Right C')).startsWith('r/4 c5/4 '));
  },
};
