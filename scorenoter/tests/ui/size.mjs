// 幅とテーマを変えても崩れない
import { ready, score, wait } from '../lib.mjs';
const S0 = () => { const S = newScore({ title: '幅の確認', insts: ['piano', 'guitar'], bars: 8, bpm: 96.5 }), a = writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4 e5/4 f5/4 | g5/1'); writeNotes(S, 0, 0, 2, 0, 'e4/2 g4/2'); S.parts[1].tab = 2; S.parts[1].capo = 2; writeNotes(S, 1, 0, 0, 0, 'e4/4 g4/4 a4/2 | a2/1'); setTrem(S, [a[0]], 3); S.layout.hide = 1; return S; };
const spill = p => p.ev(() => [...document.querySelectorAll('.abar,.sbar,#pLeft .pbody,#pRight .pbody,dialog[open] form,.recbar')].filter(e => e.offsetWidth && e.scrollWidth > e.clientWidth + 1).map(e => (e.className || e.id) + ' ' + e.scrollWidth + '>' + e.clientWidth));
export default {
  async 幅とテーマ(R, open) {
    for (const [w, h, mobile] of [[1280, 800], [1000, 760], [375, 720, true]]) for (const theme of ['light', 'dark']) {
      const p = await ready(open, '/scorenoter/', { width: w, height: h, mobile: !!mobile }); await p.ev(t => applyTheme(t), theme); await score(p, S0); const name = `${w}-${theme}`; await wait(200); R.eq(name + '：はみ出さない', await spill(p), []); if (w >= 1000) R.is(name + '：再生の操作がすべて見える', await p.ev(() => ['tRec', 'tPlay', 'tMet', 'tRate'].every(i => { const r = document.querySelector('#' + i).getBoundingClientRect(); return r.width && r.right <= innerWidth + 1; }))); if (w >= 1280) R.is(name + '：道具も隠れない', await p.ev(() => document.querySelector('#tV3').getBoundingClientRect().right <= document.querySelector('.tbar .tr').getBoundingClientRect().left + 1), await p.ev(() => [document.querySelector('#tV3').getBoundingClientRect().right, document.querySelector('.tbar .tr').getBoundingClientRect().left])); await p.shot('size-' + name);
      await p.ev(() => { secOpen['p-gt'] = secOpen['i-lay'] = secOpen['i-bar'] = true; E.tab = 'marks'; const o = E.ix.seq['1.0.0'][1]; setSel([{ id: o.e.id }]); refreshLeft(true); if (innerWidth < 1024) document.querySelector('#pLeft').classList.add('show'); }); await wait(500); R.eq(name + '：左のパネル', await spill(p), []); await p.ev(() => document.querySelector('#pn-p-gt').scrollIntoView()); await p.shot('left-' + name);
      await p.ev(() => { if (innerWidth < 1024) { document.querySelector('#pLeft').classList.remove('show'); document.querySelector('#pRight').classList.add('show'); } document.querySelector('#pn-i-lay').scrollIntoView(); }); await wait(500); R.eq(name + '：右のパネル', await spill(p), []); await p.shot('right-' + name);
      await p.ev(() => { document.querySelectorAll('.panel.show').forEach(x => x.classList.remove('show')); recordDlg(true); }); await wait(200); R.eq(name + '：録音の設定', await spill(p), []); await p.shot('dlg-' + name); await p.ev(() => document.querySelector('dialog[open]').close()); await p.ev(() => { tuneDlg(1); }); await wait(200); R.eq(name + '：調弦', await spill(p), []); await p.shot('tune-' + name); await p.ev(() => document.querySelector('dialog[open]').close());
      R.eq(name + '：コンソールにエラーがない', p.errors, []); await p.close();
    }
  },
};
