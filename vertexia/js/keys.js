// キー操作の割り当て。文字は配列の位置（code）で見るので、日本語入力のままでも効く
import { ls } from './store.js';
/* [番号, 名前, はじめのキー, 使う所（o 配置、e 編集。なければ両方）] */
export const KEYS = [
  ['move', '移動', ['G']], ['rotate', '回転', ['R']], ['scale', '拡大縮小', ['S']], ['dup', '複製', ['Shift+D'], 'o'], ['del', '削除', ['X', 'Delete']], ['add', '図形を足す', ['Shift+A']],
  ['tSelect', '道具：選ぶ', ['W']], ['tMeasure', '道具：測る', ['M'], 'o'], ['tab', '配置と編集を切り替える', ['Tab', 'Q']], ['all', 'すべて選ぶ', ['A', 'Ctrl+A']], ['none', '選択をやめる', ['Alt+A']], ['invert', '選択を反転', ['Ctrl+I']],
  ['group', 'まとめる', ['Ctrl+G'], 'o'], ['ungroup', 'まとまりを解く', ['Ctrl+Shift+G'], 'o'], ['parent', '最後に選んだ物を親にする', ['Ctrl+P'], 'o'], ['hide', '隠す', ['H'], 'o'], ['showAll', 'すべて表示する', ['Alt+H'], 'o'], ['rename', '名前を変える', ['F2'], 'o'], ['floor', '床に置く', ['End'], 'o'],
  ['print', '印刷の画面に切り替える', ['P'], 'o'], ['look', '質感の画面に切り替える', ['T'], 'o'], ['anim', '動きの画面に切り替える', ['Y'], 'o'], ['sculpt', '彫刻の画面に切り替える', ['V'], 'o'], ['paintTool', '立体に色を塗る', ['Shift+V'], 'o'], ['unwrap', '展開する', [], 'o'], ['camView', 'カメラから見る', ['Num0', 'Shift+0'], 'o'], ['addCam', '今の視点をカメラにする', ['Ctrl+Alt+Num0', 'Shift+C'], 'o'], ['render', '絵を描く', ['F9', 'Shift+R'], 'o'], ['check', '印刷前の検査', ['I'], 'o'], ['lay', '面を下にして置く', ['D'], 'o'], ['bAdd', '立体を足す', ['U'], 'o'], ['bCut', '立体を引く', ['Shift+U'], 'o'], ['bAnd', '重なりだけ残す', ['Alt+U'], 'o'],
  ['vmode', '頂点を選ぶ', ['1'], 'e'], ['emode', '辺を選ぶ', ['2'], 'e'], ['fmode', '面を選ぶ', ['3'], 'e'], ['extrude', '押し出し', ['E'], 'e'], ['extrudeEach', '面ごとに押し出し', ['Alt+E'], 'e'], ['inset', '差し込み', ['I'], 'e'], ['insetEach', '面ごとに差し込み', ['Alt+I'], 'e'], ['bevel', '面取り', ['Ctrl+B', 'B'], 'e'], ['loopcut', '輪切り', ['Ctrl+R', 'C'], 'e'], ['knife', '切り込み', ['K'], 'e'],
  ['fill', '面を張る・頂点を結ぶ', ['F'], 'e'], ['bridge', '橋渡し', ['Shift+B'], 'e'], ['merge', '頂点をまとめる', ['M'], 'e'], ['dissolve', '溶かす（形を保って消す）', ['Ctrl+X'], 'e'], ['split', '別の物に分ける', ['P'], 'e'], ['linked', 'つながった所をすべて選ぶ', ['L'], 'e'], ['prop', '周りも一緒に動かす', ['O'], 'e'], ['seam', '切れ目を付ける・外す（展開）', ['U'], 'e'], ['xray', '透かして見る', ['Alt+Z'], 'e'], ['outward', '面を外向きにそろえる', ['Shift+N'], 'e'],
  ['front', '正面から見る', ['Num1', 'Shift+1']], ['side', '横から見る', ['Num3', 'Shift+3']], ['top', '上から見る', ['Num7', 'Shift+7']], ['persp', '遠近を切り替える', ['Num5', 'Shift+5']], ['frame', '選んだ物に寄る', ['Num.', 'F']], ['frameAll', '全体を表示', ['Home', 'Shift+F']], ['mode', '表示を切り替える', ['Z']], ['snap', '格子への吸着', ['Shift+Tab', 'N']],
  ['undo', '元に戻す', ['Ctrl+Z']], ['redo', 'やり直す', ['Ctrl+Shift+Z', 'Ctrl+Y']], ['save', '保存', ['Ctrl+S']], ['open', '作品ファイルを開く', ['Ctrl+O']], ['export', '書き出す', ['Ctrl+E']], ['help', 'キー操作の一覧', ['Shift+/', 'F1']],
];
export const FIXED = [['続けて X / Y / Z', '軸を固定する（もう 1 度で、物の向きの軸）'], ['続けて Shift+X / Y / Z', 'その軸を除いた 2 方向に動かす'], ['続けて数字', '値を指定する（足し算なども使える）'], ['Enter / 左クリック', '決める'], ['Esc / 右クリック', 'やめる'], ['Ctrl を押しながら', '吸着を一時的に切り替える'], ['Shift を押しながら', '細かく動かす'], ['中ボタンか右ボタンでなぞる', '視点を回す（Alt+左でも同じ）'], ['Shift+中ボタンか右ボタン', '視点を平行に動かす'], ['ホイール', '寄る・離れる'], ['ダブルクリック', 'まとまりの中の物、編集ではひと続きの辺や面を選ぶ（Alt+クリックでも同じ）'], ['編集中のホイール', '面取りの段数、輪切りの本数、一緒に動かす範囲'], ['Shift+クリック', '選ぶ物を足す・外す'], ['彫刻：1〜6', '筆を選ぶ'], ['彫刻・色塗り：[ / ]', '筆の大きさ'], ['彫刻：Ctrl / Shift', '盛る・削るの入れ替え / なめらか'], ['動きの画面：Space', '再生・止める'], ['動きの画面：← / →', '1 こま戻る・進む（Shift で 10 こま）'], ['動きの画面：↑ / ↓', '次の印・前の印へ'], ['動きの画面：I', '今の場所と向きに印を付ける']];
export let map = ls.get('keys', {});
export const keysOf = id => map[id] ?? KEYS.find(k => k[0] === id)[2];
export function setKeys(id, l) { map = { ...map, [id]: l }; const d = KEYS.find(k => k[0] === id)[2]; if (JSON.stringify(d) === JSON.stringify(l)) delete map[id]; ls.set('keys', map); }
export function resetKeys() { map = {}; ls.set('keys', map); }
const CODE = { NumpadDecimal: 'Num.', NumpadEnter: 'Enter', NumpadAdd: 'Num+', NumpadSubtract: 'Num-', NumpadMultiply: 'Num*', NumpadDivide: 'Num/', Period: '.', Minus: '-', Slash: '/', Space: 'Space' };
export function nameOf(e) { const c = e.code || '', k = /^Key[A-Z]$/.test(c) ? c[3] : /^Digit\d$/.test(c) ? c[5] : /^Numpad\d$/.test(c) ? 'Num' + c[6] : CODE[c] ?? (e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key); return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + k; }
/** 今いる所（o か e）だけのものを先に、なければ両方で使うものを探す */
export const find = (name, c = 'o') => (KEYS.find(k => k[3] === c && keysOf(k[0]).includes(name)) ?? KEYS.find(k => !k[3] && keysOf(k[0]).includes(name)))?.[0];
export const clash = (name, id) => { const c = KEYS.find(k => k[0] === id)[3]; return KEYS.find(k => k[0] !== id && (!c || !k[3] || k[3] === c) && keysOf(k[0]).includes(name))?.[0]; };
export const show = id => keysOf(id)[0] ?? '';
