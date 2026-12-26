// 点滅を抑える（SPEC 6 章、14 章の 6）
import { ready } from './help.mjs';
export default {
  async '速く鳴る音でも、基準に収まる'(R, open) {
    const p = await ready(open), r = await p.ev(async () => { const x = new Float32Array(5 * SR); let s = 1; for (let i = 0; i < x.length; i++) { s = Math.imul(s, 48271) % 2147483647; if (i % 6000 < 2400) x[i] = s / 2147483647 * .8; } await T.load(x, 'fast.wav'); const o = look(); o.type = 'bars'; o.c1 = o.c2 = '#ffffff'; o.bg.c = '#000000'; o.amp = 200; o.smooth = 0; o.p.bars.n = 96; o.p.bars.w = 40; o.size = 100; redo(); await checked; const calm = S.calm, note = $('#calm').hidden ? '' : $('#calm').textContent, v = await T.make('mp4'); S.calm = 1; const raw = await T.make('mp4'); return { calm, note, bad: v.bad, raw: raw.bad.length }; });
    R.is('動きを弱める', r.calm < 1, JSON.stringify(r)); R.is('弱めたことを知らせる', r.note.includes('%')); R.eq('書き出した動画で、基準を超えた所がない', r.bad, []); R.is('弱めなければ超えていた', r.raw > 0);
  },
};
