// テストに使う、でたらめでない記録のまとまり。テナーサックスを 2 週間、アルトサックスを 1 回
import { random } from './synth.mjs';
export function seed() {
  const { G } = random(9), at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(), out = [], base = { inst: 'tsax', a4: 442, mic: 'KORG CM-400' }, r1 = v => Math.round(v * 10) / 10;
  const diag = (t, all, o = {}) => { const o2 = { from: 58, to: 90, ...o }; out.push({ id: 'd' + out.length, kind: 'diag', at: t, ...base, ...o2, notes: Array.from({ length: o2.to - o2.from + 1 }, (_, k) => { const c = r1(all + 14 * Math.sin(k * .7) + G() * 2); return { m: o2.from + k, c, lo: r1(c - 1.5), hi: r1(c + 2), n: 75 }; }).filter((_, k) => k !== 7) }); };
  const long = (t, sp, o = {}) => { const n = 180; out.push({ id: 'l' + out.length, kind: 'long', at: t, ...base, m: 67, dur: 9, mean: 4.2, sp, sv: r1(sp / 4), drift: -6.4, tr: { dt: .05, c: Array.from({ length: n }, (_, i) => i === 90 ? null : Math.round(10 * (4 + sp * 1.4 * Math.sin(i / 7) - i / 30))), l: Array.from({ length: n }, (_, i) => i === 90 ? null : Math.round(10 * (-22 + sp / 3 * Math.sin(i / 11)))) }, ...o }); };
  diag(at(12, 17, 30), 14, { a4: 440, mic: '内蔵マイク' }); long(at(12, 17, 40), 8.1); diag(at(15, 18), 11); long(at(15, 18, 10), 6.6); long(at(15, 18, 12), 7.4); long(at(15, 18, 15), 4.9);
  diag(at(19, 16, 5), 9); diag(at(19, 16, 30), 6); long(at(22, 17), 4.2); diag(at(24, 10), 4); long(at(26, 9, 30), 3.1); diag(at(26, 9, 45), 5); diag(at(20, 9), -6, { inst: 'asax' });
  return out;
}
