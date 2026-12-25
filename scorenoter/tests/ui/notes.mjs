// 4 声部・入れ子の連符・64 分音符・段またぎ・トレモロ・グリッサンド・和音記号を、キーとマウスで入れる
import { ready, score, text, menu, pick, press, at, wait } from '../lib.mjs';
const full = p => p.ev(() => { const A = attrs(E.S); return E.S.measures.every((m, mi) => Object.values(m.st).every(c => c.every(x => x.v.every(L => !L || Math.abs(L.reduce((a, e) => a + evTicks(e, A[mi].cap), 0) - A[mi].cap) < .01)))); });
const said = p => p.ev(() => __said.at(-1) || ''), first = (p, k = '0.0.0', i = 0) => p.ev((k, i) => E.ix.seq[k][i].e.id, k, i);
export default {
  async 声部と連符(R, open) {
    const p = await ready(open); await score(p, () => newScore({ insts: ['piano'], bars: 4, bpm: 120 }));
    // Flat.io 式：N で入力、V で声部。道具の帯で声部 3 と 4
    await p.key('N'); for (const k of ['3', 'E', 'F', 'G', 'A']) await p.key(k); await p.key('Ctrl+Left'); await p.click('#tV2'); for (const k of ['2', 'C', 'B']) await p.key(k); await p.key('Ctrl+Left'); await p.click('#tV3'); for (const k of ['1', 'E']) await p.key(k); await p.key('Escape');
    R.eq('声部 1・3・4 に入り、2 は使わない', [await text(p), await text(p, 0, 0, 1), await text(p, 0, 0, 2), await text(p, 0, 0, 3)].map(s => s.split(' | ')[0]), ['e4/4 f4/4 g4/4 a4/4', '', 'c5/2 b4/2', 'e5/1']); R.is('小節の長さが合う', await full(p));
    await p.shot('voices'); await p.ev(() => { while (E.hp) undo(); }); R.eq('最初まで取り消せる', await text(p), 'R | R | R | R');
    // 入れ子：4 分を 3 連符にし、その 1 つをまた 3 連符にする
    await p.key('Escape'); await p.ev(() => { E.cur = { mi: 0, pi: 0, si: 0, vi: 0, t: 0 }; E.last = null; }); await p.key('N'); await p.click('#tV0'); await p.key('2'); await p.key('Shift+3'); await p.key('C'); await p.key('Shift+3'); await p.key('D'); await p.key('E'); await p.key('F'); await p.key('3'); await p.key('G');
    R.eq('連符の中の連符に、続けて入る', (await text(p)).split(' | ')[0], 'c5/4T d5/8TT e5/8TT f5/8TT g5/4T r/2'); R.is('長さが合う', await full(p)); await p.key('Escape');
    const id = await p.ev(() => E.ix.seq['0.0.0'][2].e.id); await p.click(...await at(p, id)); await menu(p, '編集', '連符', '連符をやめる'); R.eq('やめるのは、いちばん内側だけ', (await text(p)).split(' | ')[0], 'c5/4T d5/4T g5/4T r/2'); await p.key('Ctrl+Z'); await p.ev(() => { setSel([{ id: E.ix.seq['0.0.0'][2].e.id }, { id: E.ix.seq['0.0.0'][2].e.id }]); E.sel = [{ id: E.ix.seq['0.0.0'][2].e.id }]; refresh(); });
    // 64 分音符（キー 7）と、コピー・貼り付け
    await p.ev(() => { setSel([]); }); await p.key('N'); await p.ev(() => { E.cur = { mi: 1, pi: 0, si: 0, vi: 0, t: 0 }; }); for (const k of ['7', 'C', 'D', 'E', 'F']) await p.key(k); await p.key('Escape'); R.is('64 分音符が入る', (await text(p)).split(' | ')[1].startsWith('c6/64 d6/64 e6/64 f6/64 r/16'), await text(p));
    await p.ev(() => selectBars(0, 1, 0, 0)); await p.key('Ctrl+C'); await p.ev(() => selectBars(2, 2, 0, 0)); await p.key('Ctrl+V'); const t = (await text(p)).split(' | '); R.eq('入れ子の連符も 64 分音符も、そのまま写る', [t[2], t[3]], [t[0], t[1]]); R.is('長さが合う', await full(p));
    await p.shot('nested');
  },
  async 段をまたぐ連桁と棒の向き(R, open) {
    const p = await ready(open); await score(p, () => { const S = newScore({ insts: ['piano'], bars: 2 }); writeNotes(S, 0, 1, 0, 0, 'c3/8 g3/8 e4/8 g4/8 c5/8 g4/8 e4/8 c4/8'); return S; });
    const ids = await p.ev(() => E.ix.seq['0.1.0'].filter(o => o.e.n).map(o => o.e.id)); await p.click(...await at(p, ids[2])); await p.click(...await at(p, ids[6]), { mods: 8 }); await p.key('Escape'); await p.ev(ids => setSel(ids.slice(2, 7).map(id => ({ id }))), ids);
    await p.ev(() => { KB.set = 'sibelius'; }); await p.key('Ctrl+Shift+3'); const y = await p.ev(ids => ids.map(id => E.L.ev.get(id).st), ids); R.eq('Sibelius 式のキーで、選んだ音が上の段に移る', y, [1, 1, 0, 0, 0, 0, 0, 1]); R.eq('声部と長さはそのまま', await text(p, 0, 1), 'c3/8 g3/8 e4/8 g4/8 c5/8 g4/8 e4/8 c4/8 | R');
    const gap = await p.ev(() => E.L.sys[0].ys[1] - E.L.sys[0].ys[0]); await p.shot('cross-mid'); await p.key('X'); R.is('棒の向きを決めると、連桁が外に出る', await p.ev(() => !!E.ix.map.get(E.sel[0].id).e.stem)); await p.shot('cross-up'); R.is('段の間に棒の分の広さがある', gap > 7, gap);
    await p.key('Ctrl+Shift+2'); R.eq('下の段へ戻る', await p.ev(ids => ids.map(id => E.L.ev.get(id).st), ids), [1, 1, 1, 1, 1, 1, 1, 1]); await p.ev(() => { KB.set = 'flat'; }); await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); R.eq('取り消しで元に戻る', await p.ev(() => JSON.stringify(E.S.measures).includes('xs')), false);
  },
  async トレモロとグリッサンドと和音記号(R, open) {
    const p = await ready(open); await score(p, () => { const S = newScore({ insts: ['violin', 'cello'], bars: 3 }); writeNotes(S, 0, 0, 0, 0, 'c5/4 e5/4 g5/2 | c5/1'); writeNotes(S, 1, 0, 0, 0, 'c3/2 g2/2 | c3/1'); return S; });
    const a = await p.ev(() => E.ix.seq['0.0.0'].map(o => o.e.id)), b = await p.ev(() => E.ix.seq['1.0.0'].map(o => o.e.id)); await p.click(...await at(p, a[2])); await p.key('Ctrl+4'); await p.key('6'); R.eq('Ctrl+4 → 6 でトレモロ', await p.ev(id => E.ix.map.get(id).e.tr, a[2]), 3); await p.key('7'); R.eq('続けて 7 でグリッサンド', await p.ev(() => E.S.spans.map(s => s.type)), ['gliss']); await p.key('5'); R.eq('5 で転回ターン', await p.ev(id => E.ix.map.get(id).e.ar, a[2]), ['iturn']); await p.key('Ctrl+2');
    await p.click(...await at(p, a[0])); await p.click(...await at(p, a[1]), { mods: 8 }); await menu(p, '追加', 'トレモロ', '2 つの音符で、線 3 本'); R.eq('2 つの音符のトレモロ', await p.ev(id => [E.ix.map.get(id).e.tr, E.ix.map.get(id).e.tp], a[0]), [3, 1]);
    const n = await p.ev(() => perform(E.S).notes.filter(n => n.pi === 0 && n.t < PPQ * 2 - 1)); R.is('交互に 32 分音符で鳴る', n.length === 16 && n.every((x, i) => x.m === (i % 2 ? 76 : 72) && Math.abs(x.t - i * 420) < 1), n.map(x => x.m).join());
    // 和音記号と数字付き低音を、譜面の上で打つ
    await p.click(...await at(p, b[0])); await p.key('Ctrl+Shift+K'); await p.type('I'); await p.key('Tab'); await p.type('V65/V'); await p.key('Tab'); await p.type('♭VII7'); await p.key('Enter'); R.eq('Tab で次へ進みながら打てる', await p.ev(b => b.slice(0, 3).map(i => E.ix.map.get(i).e.rn), b), ['I', 'V65/V', '♭VII7']);
    await p.click(...await at(p, b[0])); await p.key('Ctrl+B'); await p.type('6 4, 5 3'); await p.key('Tab'); await p.type('#6'); await p.key('Enter'); R.eq('数字付き低音', await p.ev(b => b.slice(0, 2).map(i => E.ix.map.get(i).e.fb), b), ['6 4, 5 3', '#6']); await p.key('Escape'); await p.shot('marks');
    R.is('棚のどのボタンも押せる', await p.ev(async () => { E.tab = 'marks'; refreshLeft(true); setSel([{ id: E.ix.seq['0.0.0'][0].e.id }]); let n = 0; for (const s of ['p-line', 'p-art', 'p-dyn']) { const L = document.querySelectorAll('#pn-' + s + ' button').length; for (let i = 0; i < L; i++) { const b = document.querySelectorAll('#pn-' + s + ' button')[i]; if (b) { b.click(); n++; } } } return n > 40; }));
  },
  async 途中のテンポ(R, open) {
    const p = await ready(open); await score(p, () => { const S = newScore({ insts: ['flute'], bars: 3, bpm: 120 }); writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4 e5/4 f5/4 | c5/1'); return S; }); const a = await p.ev(() => E.ix.seq['0.0.0'].map(o => o.e.id));
    await p.click(...await at(p, a[2])); await p.ev(() => { secOpen['i-bar'] = true; refreshRight(); }); await press(p, '3 拍から', '#rBody'); await p.fill('#pn-i-bar .nf input', '72.5'); R.eq('選んだ音の位置に、小数のテンポが付く', await p.ev(() => E.S.measures[0].tps.map(x => [x.t / PPQ, x.bpm])), [[2, 72.5]]); R.eq('小節の頭はそのまま', await p.ev(() => E.S.measures[0].tempo.bpm), 120);
    R.near('時間に効く', await p.ev(() => perform(E.S).secs), 1 + 2 * 60 / 72.5 + 8 * 60 / 72.5, 1e-6); await p.shot('tempo'); await p.key('Escape'); await p.ev(() => selectBars(0, 0, 0, 0)); await p.ev(() => insertBars('before')); R.eq('小節を足しても、一緒に動く', await p.ev(() => E.S.measures.map(m => (m.tps || []).length)), [0, 1, 0, 0]);
    await p.click(...await at(p, a[2])); await press(p, '外す', '#pn-i-bar'); R.eq('外せる', await p.ev(() => E.S.measures.some(m => m.tps)), false);
  },
};
