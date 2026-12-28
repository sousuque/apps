/* 画面のテスト。node phonara/tests/ui.mjs [組の名前…] */
import assert from 'node:assert/strict';
import { run, open, wait } from './lib.mjs';
import { ALL } from '../js/ipa.js';
import { order } from '../js/text.js';
const eq = assert.deepEqual, ok = assert.ok;

const T = {
  /* すべての記号を押して入れ、クリップボードを通しても 1 字も変わらない */
  async symbols(B) {
    await B.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
    const p = await open(B); await p.front();
    const seen = await p.ev(() => { document.querySelector('.pal .chip').click(); return [...new Set([...document.querySelectorAll('#pbox .ps:not([data-g=l]) .key')].map(b => b.dataset.s))]; });
    eq(ALL.filter(o => !seen.includes(o.s)).map(o => o.ja), [], '表にない記号'); eq(seen.length, ALL.length);
    /* 1 つずつ、本物のボタンを押して入れる。結合文字には土台の a を先に置く */
    await p.ev(L => { const ta = document.querySelector('#text'); for (const s of L) { if (/^\p{M}/u.test(s)) { ta.setRangeText('a', ta.value.length, ta.value.length, 'end'); ta.dispatchEvent(new InputEvent('input', { inputType: 'insertText' })); } document.querySelector(`#pbox [data-s="${s}"]`).click(); ta.setRangeText(' ', ta.value.length, ta.value.length, 'end'); ta.dispatchEvent(new InputEvent('input', { inputType: 'insertText' })); } }, ALL.map(o => o.s));
    const want = ALL.map(o => /^\p{M}/u.test(o.s) ? order('a' + o.s) : o.s).join(' ') + ' '; eq(await p.val('#text'), want);
    await p.ev(() => { const t = document.querySelector('#text'); t.setSelectionRange(0, 0); }); await p.push('#copy'); await wait(100);
    eq(await p.ev(() => navigator.clipboard.readText()), want, 'クリップボード');
    /* 別の欄に本物の貼り付けをする */
    await p.click('#find'); await p.key('Ctrl+A'); await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: 2, commands: ['paste'] }); await wait(80); eq((await p.val('#find')).trim(), want.trim(), '貼り付けた先');
    /* 入れてある書体に、すべての字の形がある（‿ ↗ ↘ は端末の書体で出す） */
    ok(await p.ev(() => document.fonts.check('20px "Phonara IPA"', 'ʃ'))); eq(p.errors, []);
  },
  /* 消す・外す・取り消し・探す・変換・組み合わせ・保存 */
  async typing(B) {
    const p = await open(B); await p.front(); const v = () => p.val('#text'), key = s => p.ev(s => document.querySelector(`#pbox [data-s="${s}"]`).click(), s);
    await p.click('#text'); await p.type('t'); await key('͡'); await p.type('ʃ'); await key('ʰ'); await p.type('a'); await key('̃'); await key('̰'); eq(await v(), 't͡ʃʰa\u0330\u0303');
    await p.key('Backspace'); eq(await v(), 't͡ʃʰ', '補助記号ごと消える'); await p.key('Ctrl+Z'); eq(await v(), 't͡ʃʰa\u0330\u0303'); await p.push('#strip'); eq(await v(), 't͡ʃʰa\u0330'); await p.push('#bksp'); await p.push('#bksp'); eq(await v(), 't͡ʃ'); await p.key('Backspace'); eq(await v(), '', '線で結んだ組は 1 文字');
    for (let i = 0; i < 3; i++) await p.key('Ctrl+Z'); ok((await v()).startsWith('t͡ʃʰ')); await p.key('Ctrl+Shift+Z'); await p.key('Ctrl+Y'); await p.key('Ctrl+Y'); eq(await v(), '');
    /* 矢印と Delete */
    await p.type('ab'); await key('̥'); await p.key('Home'); await p.key('Delete'); eq(await v(), 'b\u0325'); await p.push('#clear'); eq(await v(), '');
    /* 名前で探す */
    await p.click('#find'); await p.type('無声両唇破裂音'); await wait(40); eq(await p.ev(() => [...document.querySelectorAll('#res .key')].map(b => b.dataset.s)), ['p']); await p.key('Enter'); eq(await v(), 'p'); ok((await p.text('#about')).includes('U+0070')); await p.key('Escape'); eq(await p.ev(() => document.querySelector('#pbox').hidden), false);
    /* X-SAMPA・言語別・ピンイン */
    await p.push('#clear'); await p.click('#cv-xs input'); await p.type('"fEdr@l'); await wait(30); eq(await p.text('#cv-xs output'), 'ˈfɛdrəl'); await p.key('Enter'); eq(await v(), 'ˈfɛdrəl');
    await p.push('#clear'); const lang = l => p.ev(l => [...document.querySelectorAll('.lang .chip')].find(b => b.textContent === l).click(), l), has = s => p.ev(s => { const b = document.querySelector(`.lang [data-s="${s}"]`); b?.click(); return !!b; }, s);
    for (const [l, s] of [['ドイツ語', 'ß'], ['フランス語', 'œ'], ['スペイン語', 'ñ'], ['ポーランド語', 'ł'], ['トルコ語', 'ı'], ['ベトナム語', 'ế'], ['ピンイン', 'ǚ']]) { await lang(l); ok(await has(s), l); } eq(await v(), 'ßœñłıếǚ'); await lang('大文字'); ok(await has('Ǚ')); await p.click('#cv-pinyin input'); await p.type('ni3 hao3'); await p.key('Enter'); ok((await v()).endsWith('nǐ hǎo'));
    /* 組み合わせ。閉じても残る */
    await p.push('#clear'); await p.click('#text'); await p.type('tɕ'); await p.key('Ctrl+A'); await p.ev(() => document.querySelector('#pbox [data-s="\u0361"]').click()); eq(await v(), 't͡ɕ'); await p.key('Ctrl+A'); await p.push('#addc'); eq(await p.val('dialog input'), 't͡ɕ'); await p.push('dialog .btn.pri'); await p.push('#clear'); await p.push('.cu .key'); eq(await v(), 't͡ɕ');
    await p.saved(); await p.reload(); eq(await v(), 't͡ɕ'); eq(await p.ev(() => document.querySelectorAll('.cu .key').length), 1); ok(await p.ev(() => document.querySelectorAll('#used .ur')[1].querySelectorAll('.key').length > 3), '最近の記号も残る');
    /* 矢印キーで表の中を動く */
    await p.ev(() => document.querySelector('.ct .key').focus()); await p.key('Right'); eq(await p.ev(() => document.activeElement.dataset.s), 'b'); await p.key('Down'); eq(await p.ev(() => document.activeElement.dataset.s), 'm'); eq(p.errors, []);
  },
};
export default T;
if (process.argv[1]?.endsWith('ui.mjs')) await run(T);
