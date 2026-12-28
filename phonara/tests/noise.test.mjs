/* 計算のテスト。仕様の「完了の条件」のうち、F0・フォルマント・雑音をここで確かめる */
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, pitch, intensity, formants, spectrum, stats, sample, resample, peaks, fft } from '../js/dsp.js';
import { sine, saw, noise, vowel, join, make, MALE, FEMALE } from './synth.mjs';
const real = a => [...a].filter(v => v === v), ok = assert.ok, off = (a, b) => Math.abs(a / b - 1);

test('無音と雑音だけの部分に、F0 の線が出ない', t => {
  let n = 0;
  for (const a of [0, 1e-5]) ok(!real(pitch(make(1, 48000, () => a * Math.random()), 48000)).length, '無音');
  for (const [kind, seeds] of [['white', 8], ['pink', 8], ['brown', 40], ['speech', 20], ['hiss', 8]]) for (let s = 1; s <= seeds; s++) { const f = pitch(noise(kind, 2, 16000, s), 16000, { hop: .005 }); n += f.length; ok(!real(f).length, `${kind} ${s}：${real(f).length}`); }
  t.diagnostic(`雑音 ${n} 枠で 0`);
  /* 声の前後の無音・雑音 */
  const x = join(new Float32Array(24000), vowel(MALE.a, 120, .5, 48000), new Float32Array(24000), noise('white', .5, 48000, 3, .05), vowel(MALE.i, 140, .5, 48000), noise('speech', .5, 48000, 4, .05)), f = pitch(x, 48000);
  f.forEach((v, i) => { const s = i * .01, voiced = s > .47 && s < 1.03 || s > 1.97 && s < 2.53; if (!voiced) ok(v !== v, `${s} 秒に線が出た`); if (s > .53 && s < .97 || s > 2.03 && s < 2.47) ok(v === v, `${s} 秒の線が切れた`); });
});
