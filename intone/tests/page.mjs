// 画面のテストで共通に使うもの。4 秒の音（テナーサックスの記譜音 G4、7 セント高い）と、静けさ（ふつうは 3 秒）をくり返し聞かせる
import { freqOf } from '../engine.js';
import { random, synth, join } from './synth.mjs';
import { browser, wav } from './browser.mjs';

export let B;
const rnd = random(1), rate = 48000;
/* 聞かせる音を自分で作るとき */
export const openWith = async (name, x) => { B = await browser(wav(name, x)); };
export const open = async (quiet = 3) => { B = await browser(wav('tone' + quiet, join(synth(rnd, { f: freqOf(53, 442, 7), rate, n: rate * 4, snr: 40, amp: .1 }), synth(rnd, { rate, n: rate * quiet, snr: 0, amp: 10 ** (-72 / 20) })))); };
export const close = () => B?.close();
const name = () => document.querySelector('#tn').dataset.s === 'on' && document.querySelector('#wName').textContent;
export const on = (p, n) => p.until('音名が ' + n, `n => (${name})() === n`, n);
export const said = (p, t) => p.until(`「${t}」と出る`, t => document.querySelector('#say').textContent.includes(t), t);

