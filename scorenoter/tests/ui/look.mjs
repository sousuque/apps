// 位置の手直しと、休みの段を隠す
import { ready, score, text, menu, press, at, wait } from '../lib.mjs';
const markBox = (p, sel) => p.ev(s => { const r = document.querySelector('#pages ' + s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
export default {
  async 印と音符と線をAltで動かす(R, open) {
    const p = await ready(open); await score(p, () => { const S = newScore({ insts: ['flute'], bars: 3 }), a = writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4 e5/4 r/4 | c5/2 g5/2'); const E = i => buildIndex(S).map.get(a[i]).e; E(0).dy = 'mf'; E(1).tx = 'dolce'; E(1).ch = 'G7'; E(2).ly = [{ t: 'ら' }]; addSpan(S, 'slur', a.slice(0, 3)); return S; });
    const id = await p.ev(() => E.ix.seq['0.0.0'].map(o => o.e.id)), k = await p.ev(() => E.L.sp * pxmm()), drag = async (from, dx, dy) => p.drag(from, [from[0] + dx * k, from[1] + dy * k], { mods: 1 });
    await drag(await markBox(p, 'g[data-k="dy"]'), 1, 2); const a = await p.ev(i => E.ix.map.get(i).e.adj, id[0]); R.near('強弱を右へ 1、下へ 2', a.dy[0], 1, .1); R.near('下', a.dy[1], 2, .1);
    await drag(await markBox(p, 'g[data-k="tx"]'), -1, -1.5); R.near('文字', (await p.ev(i => E.ix.map.get(i).e.adj.tx, id[1]))[1], -1.5, .1); { const c = await p.ev(() => { const r = document.querySelector('#pages g[data-sl]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + 2]; }); await drag(c, 0, -2); } R.near('スラー', (await p.ev(() => E.S.spans[0].adj))[1], -2, .1);
    const x0 = await p.ev(i => E.L.ev.get(i).x, id[2]); await drag(await at(p, id[2]), 1.5, 3); const n = await p.ev(i => [E.L.ev.get(i).x / E.L.sp, E.ix.map.get(i).e.n[0].p, E.ix.map.get(i).e.adj], id[2]); R.near('音符は横だけ動く', n[0] - x0 / await p.ev(() => E.L.sp), 1.5, .1); R.is('高さは変わらない', n[1] === 37 && n[2].y === undefined, n); await p.shot('adjust');
    // 前の音を足し引きしても、別の音符に付かない
    const keep = () => p.ev(id => id.map(i => JSON.stringify(E.ix.map.get(i)?.e.adj ?? null)), id.slice(0, 3)), was = await keep(); await p.ev(() => selectBars(0, 0, 0, 0)); await p.ev(() => insertBars('before')); R.eq('前に小節を足しても、同じ音符に付いている', await keep(), was); await p.ev(i => { setSel([{ id: i }]); }, id[0]); await p.key('4'); R.eq('前の音の長さを変えても、同じ音符に付いている', (await keep()).slice(1), was.slice(1)); await p.ev(() => { E.S.layout.perSys = 1; relayout(); }); R.eq('段が変わっても付いている', (await keep()).slice(1), was.slice(1));
    await p.ev(i => setSel([{ id: i }]), id[1]); await p.key('Delete'); R.is('音を消すと、手直しも消える', await p.ev(i => !E.ix.map.get(i).e.adj, id[1])); await p.key('Ctrl+Z'); R.is('取り消すと戻る', await p.ev(i => !!E.ix.map.get(i).e.adj, id[1]));
    // 数字で直す・戻す
    await p.ev(i => { E.adjK = 'st'; secOpen['i-lay'] = true; setSel([{ id: i }]); }, id[4]); await p.fill('#pn-i-lay .nf input', '2'); R.eq('棒の長さを数字で', await p.ev(i => E.ix.map.get(i).e.adj, id[4]), { st: 2 }); await press(p, '戻す', '#pn-i-lay'); R.is('選んだものだけ戻る', await p.ev(i => !E.ix.map.get(i).e.adj && E.S.spans[0].adj != null, id[4])); await p.ev(() => setSel([])); await menu(p, '表示', '手直しした位置をすべて戻す'); R.eq('曲全体を戻せる', await p.ev(() => JSON.stringify(E.S).includes('"adj"')), false);
  },
  async 休みの段を隠す(R, open) {
    const p = await ready(open); await score(p, () => { const S = newScore({ insts: ['flute', 'violin', 'piano'], bars: 9 }); S.layout.perSys = 3; writeNotes(S, 0, 0, 0, 0, Array(9).fill('c5/4 d5/4 e5/2').join('|')); writeNotes(S, 1, 0, 0, 0, 'c5/1'); writeNotes(S, 2, 1, 0, 6, 'c3/1'); return S; });
    const notes = await p.ev(() => perform(E.S).notes.length), data = await p.ev(() => JSON.stringify(E.S.measures)); await menu(p, '表示', '休みの段を隠す'); R.eq('組段ごとに、休みのパートが隠れる', await p.ev(() => E.L.sys.map(s => s.hid)), [null, ['ヴァイオリン', 'ピアノ'], ['ヴァイオリン']]); R.eq('データは変わらない', await p.ev(() => JSON.stringify(E.S.measures)), data); R.eq('鳴る音も変わらない', await p.ev(() => perform(E.S).notes.length), notes);
    R.eq('隠れた数が画面に出る', await p.ev(() => [...document.querySelectorAll('.ov .hid text')].map(t => t.textContent)), ['＋3 段', '＋1 段']); R.is('状態の帯にも出る', await p.ev(() => /休みの段を隠しています/.test(document.querySelector('#sView').textContent))); R.is('書き出す絵には、印が入らない', await p.ev(() => !fileSVG(E.L.pages[0], 'mincho', 'x', true).includes('段'))); await p.shot('hide');
    // 隠れたパートに入力を始めると、そのパートが出る
    await p.ev(() => fGo({ mi: 4, pi: 1, si: 0, vi: 0, t: 0 })); R.eq('カーソルのあるパートは隠さない', await p.ev(() => E.L.sys[1].hid), ['ピアノ']); await p.key('C'); await p.ev(() => fGo({ mi: 4, pi: 0, si: 0, vi: 0, t: 0 })); R.eq('音を入れたら、そのまま出ている', await p.ev(() => E.L.sys[1].hid), ['ピアノ']);
    await p.ev(() => setSel([])); await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); R.eq('取り消すと、段が戻る', await p.ev(() => E.L.sys.map(s => s.hid)), [null, null, null]);
  },
};
