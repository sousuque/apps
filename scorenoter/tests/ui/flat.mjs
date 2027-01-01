// Flat.io 式の入力：カーソルはいつも 1 つの音符か休符にあり、キーとクリックで書くと次へ進む（決まりは Flat.io のヘルプ）
import { ready, score, text, at, wait } from '../lib.mjs';
const cur = p => p.ev(() => { const c = fCur(); return c && [c.mi, +(c.t / PPQ).toFixed(2), c.vi, c.o ? (c.o.e.n ? 'n' : 'r') : '-', E.dur]; }), keys = async (p, ...L) => { for (const k of L) await p.key(k); };
/** 小節 mi・位置 t（4 分音符いくつ目か）の列で、五線の上の線から step 下がった所の、画面の点 */
const spot = (p, mi, t, step, pi = 0, si = 0) => p.ev((mi, t, step, pi, si) => { const x = xAt(E.L, mi, t * PPQ), st = E.L.F.findIndex(f => f.pi === pi && f.si === si), r = pageEls[x.page].box.getBoundingClientRect(), k = pxmm(); return [r.left + (x.x + .6 * E.L.sp) * k, r.top + (x.sys.ys[st] + step / 2 * E.L.sp) * k]; }, mi, t, step, pi, si);
const fresh = (p, o = {}) => score(p, o => { openScore(newScore({ insts: ['flute'], bars: 3, bpm: 120, ...o })); return E.S; }, o);
export default {
  async キーで書く(R, open) {
    const p = await ready(open); await fresh(p); R.eq('開いたときから、カーソルは曲の頭の休符にある', await cur(p), [0, 0, 0, 'r', 4]); R.is('しずくの印が 1 つ出る', await p.ev(() => document.querySelectorAll('.fcur').length === 1)); R.eq('入力モードはない', await p.ev(() => [E.input, !!document.querySelector('#tIn'), keyList('flat', 'input').length]), [false, false, 0]);
    await keys(p, 'C', 'D', 'E'); R.eq('音名のキーで置いて、次へ進む', [await text(p), await cur(p)], ['c5/4 d5/4 e5/4 r/4 | R | R', [0, 3, 0, 'r', 4]]);
    await keys(p, '4', 'F', 'G'); R.eq('音価のキーは、カーソルの休符の長さを変える', [(await text(p)).split(' | ')[0], await cur(p)], ['c5/4 d5/4 e5/4 f5/8 g5/8', [1, 0, 0, 'r', 8]]); await p.shot('flat-keys');
    await keys(p, 'Left', 'Up'); R.eq('← で前の音へ、↑ で 1 度上げる', (await text(p)).split(' | ')[0], 'c5/4 d5/4 e5/4 f5/8 a5/8'); await keys(p, '3'); R.eq('音価のキーは、カーソルの音符の長さを変える（はみ出す分は次の小節へ）', (await text(p)).split(' | ').slice(0, 2), ['c5/4 d5/4 e5/4 f5/8 a5/8~', 'a5/8 r/8 r/4 r/2']);
    await p.key('Ctrl+Z'); await keys(p, 'Home', 'Delete'); R.eq('Delete は同じ長さの休符にして、動かない', [(await text(p)).split(' | ')[0], await cur(p)], ['r/4 d5/4 e5/4 f5/8 a5/8', [0, 0, 0, 'r', 4]]);
    await keys(p, 'Right', 'Right', 'Backspace'); R.eq('Backspace は休符にして、前へ戻る', [(await text(p)).split(' | ')[0], await cur(p)], ['r/4 d5/4 r/4 f5/8 a5/8', [0, 1, 0, 'n', 4]]); await p.key('G'); R.eq('音符の上で打つと、その音を書き替えて進む', [(await text(p)).split(' | ')[0], await cur(p)], ['r/4 g4/4 r/4 f5/8 a5/8', [0, 2, 0, 'r', 4]]);
  },
  async 和音と臨時記号と付点とタイ(R, open) {
    const p = await ready(open); await fresh(p); await keys(p, 'C', 'Shift+E', 'Shift+G'); R.eq('Shift+音名は、置いたばかりの音に重ねる（進んだ先は動かない）', [(await text(p)).split(' | ')[0], await cur(p)], ['c5+e5+g5/4 r/4 r/2', [0, 1, 0, 'r', 4]]);
    await p.key('Alt+Shift+3'); R.eq('Alt+Shift+3 で 3 度下', (await text(p)).split(' ')[0], 'a4+c5+e5+g5/4'); await p.key('='); R.is('休符の上の ♯ は、次に置く音に付く', await p.ev(() => E.acc === 1)); await keys(p, 'F', 'G'); R.eq('1 つの音だけに効く', (await text(p)).split(' | ')[0], 'a4+c5+e5+g5/4 f#5/4 g5/4 r/4');
    await p.key('Left'); const acc = () => p.ev(() => { const n = fCur().o.e.n[0]; return [n.a, n.ac || '']; }), L = []; for (let i = 0; i < 5; i++) { await p.key('='); L.push(await acc()); } R.eq('音符の上の ♯ は、♯ → 𝄪 → なし → 念のため → なし', L, [[1, ''], [2, ''], [0, ''], [0, 'show'], [0, '']]);
    await p.key('.'); R.eq('付点は 1 つ、2 つ、なしと変わる', await p.ev(() => fCur().o.e.dots), 1); await p.key('.'); R.eq('2 つ', await p.ev(() => fCur().o.e.dots), 2); await p.key('.'); R.eq('なし', await p.ev(() => fCur().o.e.dots || 0), 0);
    await fresh(p); await keys(p, '2', 'C', ','); R.eq('休符の上のタイは、同じ音を続けて書く', (await text(p)).split(' | ')[0], 'c5/2~ c5/2'); await keys(p, 'Home', ','); R.eq('音符の上のタイは、付け外し', (await text(p)).split(' | ')[0], 'c5/2 c5/2');
  },
  async クリックで書く(R, open) {
    const p = await ready(open); await fresh(p); const c = async (...a) => p.click(...await spot(p, ...a));
    await p.move(...await spot(p, 0, 0, 8)); R.is('カーソルの列に重ねると、青い符頭が出る', await p.ev(() => !!ghost && document.querySelectorAll('.ghost').length === 1)); await c(0, 0, 8); R.eq('クリックで置いて進む', [(await text(p)).split(' | ')[0], await cur(p)], ['e4/4 r/4 r/2', [0, 1, 0, 'r', 4]]);
    await c(0, 0, 6); await c(0, 0, 4); R.eq('左の音の列をクリックすると、和音になる', [(await text(p)).split(' | ')[0], await cur(p)], ['e4+g4+b4/4 r/4 r/2', [0, 1, 0, 'r', 4]]); await p.shot('flat-chord');
    await p.move(...await spot(p, 0, 2, 8)); R.is('ほかの列には、符頭が出ない', await p.ev(() => !ghost)); await c(0, 2, 8); R.eq('ほかの列のクリックは、カーソルを移すだけ', [(await text(p)).split(' | ')[0], await cur(p)], ['e4+g4+b4/4 r/4 r/2', [0, 2, 0, 'r', 2]]); await wait(600); await c(0, 2, 7); R.eq('そこでもう一度押すと、その長さで書ける', (await text(p)).split(' | ')[0], 'e4+g4+b4/4 r/4 f4/2');
    const id = await p.ev(() => E.ix.seq['0.0.0'][2].e.id), q = await at(p, id); await wait(600); await p.drag(q, [q[0], q[1] - await p.ev(() => E.L.sp * pxmm())]); R.eq('符頭を引くと、高さが変わる', (await text(p)).split(' | ')[0], 'e4+g4+b4/4 r/4 a4/2');
    await p.click(20, 890); await p.key('Escape'); R.is('カーソルはなくならない', !!await cur(p)); const a = await spot(p, 1, 2.5, 4); await p.click(...a); await p.click(...a); R.eq('続けて 2 回で、小節を選ぶ', await p.ev(() => E.bar), { m0: 1, m1: 1, s0: 0, s1: 0 }); await p.key('Escape'); R.eq('Esc で 1 つに戻る', (await cur(p)).slice(0, 4), [1, 0, 0, 'r']);
    const n = await p.ev(() => E.S.measures.length); await p.click('.barb[data-bar="1"]'); R.eq('＋ で小節が増える', await p.ev(() => E.S.measures.length), n + 1); await p.click('.barb[data-bar="-1"]'); R.eq('− で減る', await p.ev(() => E.S.measures.length), n);
  },
  async 和音モードと挿入モード(R, open) {
    const p = await ready(open); await fresh(p); await p.key('I'); await keys(p, 'C', 'E', 'G'); R.eq('和音モードでは進まずに重なる', [(await text(p)).split(' | ')[0], await cur(p)], ['c5+e5+g5/4 r/4 r/2', [0, 0, 0, 'n', 4]]); await keys(p, 'Right', 'F'); await p.key('I'); R.eq('もう一度 I で挿入モード', await p.ev(() => FL.mode), 'insert');
    await keys(p, 'Home', '4', 'A'); R.eq('挿入すると、後ろが右へずれる', [(await text(p)).split(' | ')[0], (await cur(p)).slice(0, 4)], ['a4/8 c5+e5+g5/4 f5/4 r/8 r/4', [0, .5, 0, 'n']]); await keys(p, 'Left', 'Delete'); R.eq('消すと、後ろが詰まる', (await text(p)).split(' | ')[0], 'c5+e5+g5/4 f5/4 r/2'); await p.key('I'); R.eq('3 回で元に戻る', await p.ev(() => FL.mode), 'melody');
    await fresh(p); await keys(p, 'C', 'D', 'E', 'F', 'G', 'Home', '8'); R.eq('8 は休符を入れて、後ろをずらす（小節線を越えて）', (await text(p)).split(' | ').slice(0, 2), ['r/4 c5/4 d5/4 e5/4', 'f5/4 g5/4 r/2']); R.eq('1 回で取り消せる', [await p.ev(() => { undo(); return 0; }), (await text(p)).split(' | ')[0]], [0, 'c5/4 d5/4 e5/4 f5/4']);
    await fresh(p); await p.ev(() => { writeNotes(E.S, 0, 0, 0, 0, 'c5/4 d5/4 e5/4 f5/4 | g5/1'); commit('x'); }); await p.ev(() => { const q = E.ix.seq['0.0.0']; addSpan(E.S, 'slur', [q[1].e.id, q[3].e.id]); commit('s'); FL.mode = 'insert'; setSel([{ id: q[0].e.id }]); }); await keys(p, '3', 'B'); R.eq('小節をまたぐ音はタイで分かれ、スラーは付いたまま', [(await text(p)), await p.ev(() => E.S.spans.length)], ['b4/4 c5/4 d5/4 e5/4 | f5/4 g5/2.~ | g5/4 r/4 r/2', 1]);
  },
  async 連符と声部と段(R, open) {
    const p = await ready(open); await fresh(p, { insts: ['piano'] }); await keys(p, '4', 'Shift+3', 'C', 'D', 'E', 'F'); R.eq('8 分で 3 連符を作り、続けて書く', (await text(p)).split(' | ')[0], 'c5/8T d5/8T e5/8T f5/8 r/8 r/8 r/8 r/8 r/8'); await keys(p, 'Home', 'Shift+3'); R.is('同じ連符をもう一度で、やめる', !(await text(p)).includes('T'));
    await fresh(p, { insts: ['piano'] }); await keys(p, '2', 'C', 'D', 'Home', 'Shift+V'); R.eq('声部 2：何もない所にもカーソルがある', await cur(p), [0, 0, 1, '-', 2]); await p.shot('flat-voice'); await keys(p, '3', 'E', 'F'); R.eq('声部 2 に入る', [await text(p), await text(p, 0, 0, 1)].map(s => s.split(' | ')[0]), ['c5/2 d5/2', 'e4/4 f4/4 r/4 r/4']); await p.key('V'); R.eq('V で、同じ位置の声部 1 に戻る', (await cur(p)).slice(0, 3), [0, 2, 0]);
    await p.key('Ctrl+Shift+Down'); R.eq('下の段へ', await p.ev(() => [fCur().si, fCur().mi]), [1, 0]); await keys(p, 'End', '1', 'C'); R.eq('終わりまで書くと、小節が増える', await p.ev(() => [E.S.measures.length, fCur().mi]), [4, 3]); R.is('小節の長さが合う', await p.ev(() => { const A = attrs(E.S); return E.S.measures.every((m, mi) => Object.values(m.st).every(c => c.every(x => x.v.every(L => !L || Math.abs(L.reduce((a, e) => a + evTicks(e, A[mi].cap), 0) - A[mi].cap) < .01)))); }));
  },
  async 休符の長さ(R, open) {
    const p = await ready(open); await fresh(p); await p.key('3'); R.eq('空の小節で音価を選ぶと、その長さの休符に分かれる', (await text(p)).split(' | ')[0], 'r/4 r/4 r/4 r/4'); await keys(p, 'Right', 'Right', 'C'); R.eq('途中の拍へ移って書ける', (await text(p)).split(' | ')[0], 'r/4 r/4 c5/4 r/4'); await keys(p, 'Home', '1'); R.eq('1 で、全休符に戻る', (await text(p)).split(' | ')[0], 'r/1');
    await fresh(p); await keys(p, 'C', 'D', '4', 'E', 'F', '3'); R.eq('次の小節の音価は、その小節だけに効く', (await text(p)).split(' | ')[0], 'c5/4 d5/4 e5/8 f5/8 r/4'); await fresh(p); await p.ev(() => { E.dur = 8; }); await keys(p, 'C', 'D'); R.eq('進んだ先の休符は、置いた音の長さになる', (await text(p)).split(' | ')[0], 'c5/8 d5/8 r/8 r/8 r/2'); await p.ev(() => { FL.keep = true; }); await keys(p, '3', 'C', '4', 'D'); R.eq('「そのまま」なら変えない', (await cur(p))[3], 'r'); await p.ev(() => { FL.keep = false; });
  },
  async 画面の鍵盤と切り替え(R, open) {
    const p = await ready(open); await fresh(p); await p.click('#tPiano'); await p.shot('flat-piano'); await p.click('.pk[data-m="72"]'); await p.click('.pk[data-m="73"]'); R.eq('鍵盤で書ける', (await text(p)).split(' | ')[0], 'c5/4 c#5/4 r/4 r/4'); await p.key('Left'); R.eq('カーソルの音の鍵が青くなる', await p.ev(() => [...document.querySelectorAll('.pk.on')].map(k => k.dataset.m)), ['73']); await p.click('#tPiano');
    await p.ev(() => setKeys('sibelius')); await p.key('Escape'); R.eq('Sibelius 式では、選ばない状態がある', await p.ev(() => [E.sel.length, !!document.querySelector('#tIn'), document.querySelectorAll('.fcur').length]), [0, true, 0]); await keys(p, 'N'); R.eq('N で入力が始まる', await p.ev(() => E.input), true); await p.ev(() => setKeys('flat')); R.eq('戻すと、カーソルが出る', await p.ev(() => [E.input, document.querySelectorAll('.fcur').length]), [false, 1]);
  },
};
