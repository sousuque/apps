// キー操作の割り当て。文字は配列の位置（code）で見るので、日本語入力のままでも効く
import { ls } from './store.js';
/* [番号, 名前, はじめのキー, 組] */
export const KEYS = [
  ['move', '移動', ['G']], ['rotate', '回転', ['R']], ['scale', '拡大縮小', ['S']], ['dup', '複製', ['Shift+D']], ['del', '削除', ['X', 'Delete']], ['add', '図形を足す', ['Shift+A']],
  ['tSelect', '道具：選ぶ', ['W']], ['tMeasure', '道具：測る', ['M']], ['all', 'すべて選ぶ', ['A', 'Ctrl+A']], ['none', '選択をやめる', ['Alt+A']], ['invert', '選択を反転', ['Ctrl+I']],
  ['group', 'まとめる', ['Ctrl+G']], ['ungroup', 'まとまりを解く', ['Ctrl+Shift+G']], ['parent', '最後に選んだ物を親にする', ['Ctrl+P']], ['hide', '隠す', ['H']], ['showAll', 'すべて表示する', ['Alt+H']], ['rename', '名前を変える', ['F2']], ['floor', '床に置く', ['End']],
  ['front', '正面から見る', ['Num1', 'Shift+1']], ['side', '横から見る', ['Num3', 'Shift+3']], ['top', '上から見る', ['Num7', 'Shift+7']], ['persp', '遠近を切り替える', ['Num5', 'Shift+5']], ['frame', '選んだ物に寄る', ['Num.', 'F']], ['frameAll', '全体を表示', ['Home', 'Shift+F']], ['mode', '表示を切り替える', ['Z']], ['snap', '格子への吸着', ['Shift+Tab', 'N']],
  ['undo', '元に戻す', ['Ctrl+Z']], ['redo', 'やり直す', ['Ctrl+Shift+Z', 'Ctrl+Y']], ['save', '保存', ['Ctrl+S']], ['open', '作品ファイルを開く', ['Ctrl+O']], ['export', '書き出す', ['Ctrl+E']], ['help', 'キー操作の一覧', ['Shift+/', 'F1']],
];
export const FIXED = [['続けて X / Y / Z', '軸を固定する（もう 1 度で、物の向きの軸）'], ['続けて Shift+X / Y / Z', 'その軸を除いた 2 方向に動かす'], ['続けて数字', '値を指定する（足し算なども使える）'], ['Enter / 左クリック', '決める'], ['Esc / 右クリック', 'やめる'], ['Ctrl を押しながら', '吸着を一時的に切り替える'], ['Shift を押しながら', '細かく動かす'], ['中ボタンか右ボタンでなぞる', '視点を回す（Alt+左でも同じ）'], ['Shift+中ボタンか右ボタン', '視点を平行に動かす'], ['ホイール', '寄る・離れる'], ['ダブルクリック', 'まとまりの中の物を選ぶ'], ['Shift+クリック', '選ぶ物を足す・外す']];
export let map = ls.get('keys', {});
export const keysOf = id => map[id] ?? KEYS.find(k => k[0] === id)[2];
export function setKeys(id, l) { map = { ...map, [id]: l }; const d = KEYS.find(k => k[0] === id)[2]; if (JSON.stringify(d) === JSON.stringify(l)) delete map[id]; ls.set('keys', map); }
export function resetKeys() { map = {}; ls.set('keys', map); }
const CODE = { NumpadDecimal: 'Num.', NumpadEnter: 'Enter', NumpadAdd: 'Num+', NumpadSubtract: 'Num-', NumpadMultiply: 'Num*', NumpadDivide: 'Num/', Period: '.', Minus: '-', Slash: '/', Space: 'Space' };
export function nameOf(e) { const c = e.code || '', k = /^Key[A-Z]$/.test(c) ? c[3] : /^Digit\d$/.test(c) ? c[5] : /^Numpad\d$/.test(c) ? 'Num' + c[6] : CODE[c] ?? (e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key); return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + k; }
export const find = name => KEYS.find(k => keysOf(k[0]).includes(name))?.[0];
export const show = id => keysOf(id)[0] ?? '';
