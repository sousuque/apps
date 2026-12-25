import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load, show } from './load.mjs';
const M = load(['20-model.js', '75-keys.js'], 'KEYMAPS,KEYMODES,KEYIDX,keyCmd,keyList,keyFor,keyJoin,keyRows,newScore,writeNotes,addInterval,toggleReh,midiOf,makeTuplet');
const ev = (key, code = '', m = '') => ({ key, code, ctrlKey: m.includes('c'), shiftKey: m.includes('s'), altKey: m.includes('a'), metaKey: m.includes('m') });
const flat = (...a) => M.keyCmd(ev(...a), 'flat', 'modeNote'), sib = (...a) => M.keyCmd(ev(...a), 'sibelius', 'modeNote');

test('Flat.io 式：公式の一覧と同じ', () => {
  ['dur1', 'dur2', 'dur4', 'dur8', 'dur16', 'dur32'].forEach((c, i) => { assert.equal(flat(String(i + 1), 'Digit' + (i + 1)), c); assert.equal(flat(String(i + 1), 'Numpad' + (i + 1)), c); });
  for (const [a, c] of [[['8', 'Digit8'], 'rest'], [[',', 'Comma'], 'tie'], [['.', 'Period'], 'dot'], [['=', 'Equal'], 'sharp'], [['+', 'Equal', 's'], 'sharpLast'], [['-', 'Minus'], 'flat'], [['_', 'Minus', 's'], 'flatLast'], [['0', 'Digit0'], 'natural'], [['#', 'Digit3', 's'], 'tu3'], [['3', 'Digit3', 'a'], 'up3'], [['#', 'Digit3', 'as'], 'dn3'], [['s', 'KeyS'], 'slur'], [['<', 'Comma', 's'], 'cresc'], [['>', 'Period', 's'], 'dim'], [['ArrowUp', 'ArrowUp'], 'diaUp'], [['ArrowUp', 'ArrowUp', 'c'], 'octUp'], [['ArrowRight', 'ArrowRight', 'as'], 'durUp'], [['v', 'KeyV'], 'voiceT'], [['V', 'KeyV', 's'], 'voice1'], [['k', 'KeyK'], 'flip'], [['Enter', 'Enter', 'cs'], 'addBar'], [['Enter', 'Enter', 'c'], 'brkLine'], [['Backspace', 'Backspace', 'c'], 'delBars'], [['[', 'BracketLeft'], 'rs'], [['a', 'KeyA', 'c'], 'selPart'], [['A', 'KeyA', 'cs'], 'selAll'], [['e', 'KeyE', 'c'], 'tx'], [['/', 'Slash', 'a'], 'help'], [['c', 'KeyC'], 'note:C'], [['C', 'KeyC', 's'], 'chord:C'], [['y', 'KeyY', 'm'], 'redo']]) assert.equal(flat(...a), c, a.join(' '));
  const mode = (n, m) => M.keyCmd(ev(String(n), 'Digit' + n), 'flat', m); assert.equal(mode(1, 'modeArt'), 'art:stacc'); assert.equal(mode(5, 'modeArt'), 'art:marcato'); assert.equal(mode(1, 'modeOrn'), 'art:trill'); assert.equal(mode(9, 'modeDyn'), 'dyn:sfz'); assert.equal(mode(9, 'modeOrn'), null);
});
test('Sibelius 式：公式の一覧と同じ', () => {
  ['dur32', 'dur16', 'dur8', 'dur4', 'dur2', 'dur1', 'natural', 'sharp', 'flat'].forEach((c, i) => assert.equal(sib(String(i + 1), 'Numpad' + (i + 1)), c));
  for (const [a, c] of [[['0', 'Numpad0'], 'rest'], [['.', 'NumpadDecimal'], 'dot'], [['Enter', 'NumpadEnter'], 'tie'], [['Enter', 'Enter'], 'respell'], [['/', 'NumpadDivide'], 'art:accent'], [['*', 'NumpadMultiply'], 'art:stacc'], [['-', 'NumpadSubtract'], 'art:tenuto'], [['3', 'Digit3'], 'up3'], [['#', 'Digit3', 's'], 'dn3'], [['3', 'Digit3', 'c'], 'tu3'], [['1', 'Digit1', 'a'], 'voice0'], [['h', 'KeyH'], 'cresc'], [['H', 'KeyH', 's'], 'dim'], [['x', 'KeyX'], 'flip'], [['q', 'KeyQ'], 'clef'], [['k', 'KeyK'], 'key'], [['t', 'KeyT'], 'ts'], [['T', 'KeyT', 's'], 'transpose'], [['i', 'KeyI'], 'addPart'], [['p', 'KeyP'], 'playFrom'], [['b', 'KeyB', 'c'], 'endBar'], [['B', 'KeyB', 'cs'], 'addBar'], [['r', 'KeyR', 'c'], 'reh'], [['a', 'KeyA', 'c'], 'selAll'], [['1', 'Digit1', 'c'], 'zoom100']]) assert.equal(sib(...a), c, a.join(' '));
  assert.equal(sib('End', 'Numpad1'), null); // NumLock がオフのとき
});
test('日本語配列でも記号のキーが使える', () => {
  assert.equal(flat('=', 'Minus', 's'), 'sharp'); assert.equal(flat('^', 'Equal'), 'sharp'); assert.equal(flat('+', 'Semicolon', 's'), 'sharpLast'); assert.equal(flat('-', 'Minus'), 'flat');
  assert.equal(flat('@', 'BracketLeft'), null); assert.equal(flat('[', 'BracketRight'), 'rs'); assert.equal(flat(']', 'Backslash'), 're'); assert.equal(flat('¥', 'IntlYen', 'c'), 'panels'); assert.equal(flat(';', 'Semicolon', 'c'), 'zoomIn'); assert.equal(flat('"', 'Digit2', 's'), 'tu2');
});
test('同じキーに 2 つの操作がない。すべての操作に動きがある', () => {
  const src = fs.readFileSync(new URL('../src/90-main.js', import.meta.url), 'utf8'), acts = src.slice(src.indexOf('function makeActs'), src.indexOf('function runCmd'));
  const known = c => /^(art|dyn|na):/.test(c) || /^(dur|tu|up|dn)\d+$/.test(c) || c.startsWith('mode') || /^trem\d$/.test(c) || new RegExp(`[{,\\s]${c}[:,}]`).test(acts);
  for (const s in M.KEYMAPS) { const seen = {}; for (const c in M.KEYMAPS[s]) { assert.ok(known(c), s + ' ' + c); for (const k of M.keyList(s, c)) { if (!(s === 'sibelius' && c === 'brkLine')) assert.ok(!seen[k], `${s} ${k}: ${seen[k]} と ${c}`); seen[k] = c; } } }
  for (const m in M.KEYMODES) for (const c of M.KEYMODES[m]) assert.ok(known(c), c);
  /* 「まだ使えません」のキーは残っていない */ assert.ok(!Object.values(M.KEYMAPS).some(m => Object.keys(m).some(c => c.startsWith('na:'))) && !Object.values(M.KEYMODES).flat().some(c => c.startsWith('na:')));
});
test('一覧の書き方', () => {
  assert.equal(M.keyFor('flat', 'art:stacc'), 'Ctrl+3 → 1'); assert.equal(M.keyFor('sibelius', 'dur4'), 'テンキー 4'); assert.equal(M.keyFor('flat', 'semiUp'), 'Shift+PageUp'); assert.equal(M.keyFor('flat', 'octUp'), 'Ctrl+↑'); assert.equal(M.keyFor('flat', 'clef'), ''); assert.equal(M.keyFor('flat', 'tie'), ',（カンマ）');
  const rows = s => Object.fromEntries(M.keyRows(s).flatMap(([, L]) => L)); assert.equal(rows('flat')['音価（全・2 分・4 分・8 分・16 分・32 分）'], '1〜6'); assert.equal(rows('sibelius')['音価（全・2 分・4 分・8 分・16 分・32 分）'], 'テンキー 6・5・4・3・2・1'); assert.ok(!('声部 1〜4' in rows('flat'))); assert.equal(rows('sibelius')['声部 1〜4'], 'Alt+1〜4'); assert.equal(rows('flat')['グリッサンド'], 'Ctrl+4 → 7'); assert.equal(rows('sibelius')['64 分音符'], 'F8 → テンキー 4'); assert.equal(rows('flat')['64 分音符'], '7');
});
test('第 7 回のキー：公式の一覧と同じ', () => {
  for (const [a, c] of [[['7', 'Digit7'], 'dur64'], [['K', 'KeyK', 'cs'], 'rn'], [['b', 'KeyB', 'c'], 'fb'], [['R', 'KeyR', 's'], 'record']]) assert.equal(flat(...a), c); assert.deepEqual([5, 6, 7].map(n => M.keyCmd(ev(String(n), 'Digit' + n), 'flat', 'modeOrn')), ['art:iturn', 'trem', 'gliss']);
  for (const [a, c] of [[['3', 'Digit3', 'a'], 'voice2'], [['4', 'Digit4', 'a'], 'voice3'], [['@', 'Digit2', 'cs'], 'crossDown'], [['#', 'Digit3', 'cs'], 'crossUp'], [['F', 'KeyF', 'cs'], 'record'], [['O', 'KeyO', 'cs'], 'recordSet'], [['P', 'KeyP', 'cs'], 'resetPos'], [['H', 'KeyH', 'csa'], 'hideEmpty'], [['F9', 'F9'], 'modeTrem'], [['F7', 'F7'], 'modeNote']]) assert.equal(sib(...a), c, a.join(' '));
  const pad = (k, code, m) => M.keyCmd(ev(k, code), 'sibelius', m); assert.equal(pad('4', 'Numpad4', 'modeMore'), 'dur64'); assert.equal(pad('3', 'Numpad3', 'modeTrem'), 'trem3'); assert.equal(pad('Enter', 'NumpadEnter', 'modeTrem'), 'tremPair'); assert.equal(pad('9', 'Numpad9', 'modeTrem'), null); assert.equal(pad('3', 'Digit3', 'modeTrem'), 'up3');
  /* TAB だけの段 */ const tab = (s, ...a) => M.keyCmd(ev(...a), s, 'modeNote', true); assert.equal(tab('flat', '7', 'Digit7'), 'fret:7'); assert.equal(tab('flat', '0', 'Numpad0'), 'fret:0'); assert.equal(tab('flat', '#', 'Digit3', 's'), 'dur4'); assert.equal(tab('flat', 'ArrowUp', 'ArrowUp'), 'strUp'); assert.equal(tab('flat', 'ArrowDown', 'ArrowDown', 'c'), 'moveStrDown'); assert.equal(tab('sibelius', '7', 'Digit7'), 'fret:7'); assert.equal(tab('sibelius', '4', 'Numpad4'), 'dur4'); assert.equal(tab('flat', 'c', 'KeyC'), 'note:C');
});
test('音程を足す・練習番号', () => {
  const S = M.newScore({ insts: ['piano'], key: 1, bars: 6 }), [a, b] = M.writeNotes(S, 0, 0, 0, 0, 'd4/4 e4+g4/4'), bar = () => show(M, S).split(' | ')[0];
  M.addInterval(S, [{ id: a }], 2); M.addInterval(S, [{ id: b }], -2); assert.equal(bar(), 'd4+f#4/4 c4+e4+g4/4 r/2'); M.addInterval(S, [{ id: a, n: 0 }], 7); assert.equal(bar(), 'd4+f#4+d5/4 c4+e4+g4/4 r/2');
  const T = M.newScore({ insts: ['clarinet'], bars: 1 }), [c] = M.writeNotes(T, 0, 0, 0, 0, 'c4/4'); M.addInterval(T, [{ id: c }], 2, false); assert.equal(show(M, T), 'c4+e4/4 r/4 r/2');
  M.toggleReh(S, 1); M.toggleReh(S, 3); assert.equal(S.measures[1].reh + S.measures[3].reh, 'AB'); M.toggleReh(S, 3); assert.equal(S.measures[3].reh, undefined);
  assert.ok(M.makeTuplet(S, S.measures[2].st[S.parts[0].id][0].v[0][0].id, 3) === null); const [d] = M.writeNotes(S, 0, 0, 0, 4, 'c5/4'); assert.ok(M.makeTuplet(S, d, 9));
});
