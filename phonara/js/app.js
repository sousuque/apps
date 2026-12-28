/* 画面全体：タブ・メニュー・キーボード・保存の知らせ */
import { $, $$, h, keyLabel } from './util.js';
import { mem, hold, take } from './store.js';
import { toast, initTheme, nextTheme, menuButton, menuOpen, dialog } from './ui.js';
import * as S from './state.js';
import { initInput, copyAll, focusFind } from './input.js';
import * as lab from './lab.js';
import * as io from './io.js';

let tab = mem.get('tab', 'input'); if (!['input', 'look', 'write'].includes(tab)) tab = 'input';
export function go(t) {
  tab = t; mem.set('tab', t); $('#app').dataset.tab = t; $('#input').hidden = t !== 'input'; $('#lab').hidden = t === 'input';
  $$('.tabs3 button').forEach(b => { b.setAttribute('aria-selected', String(b.dataset.tab === t)); b.tabIndex = b.dataset.tab === t ? 0 : -1; });
  const host = t === 'write' ? $('#palwr') : $('#palin'); if ($('#pal').parentElement !== host) host.append($('#pal'));
  lab.shown(t);
}

/* ---------- キーボード ---------- */
const KEYS = [
  ['共通', [['入力／分析／書き起こし', 'Alt+1 ／ 2 ／ 3'], ['録音を始める／止める', 'R'], ['取り消し／やり直し', 'Ctrl+Z ／ Ctrl+Shift+Z'], ['ファイルを開く', 'Ctrl+O'], ['作業用ファイルに書き出す', 'Ctrl+S'], ['この一覧', '?']]],
  ['入力', [['文章をコピー', 'Ctrl+Enter'], ['記号を探す', 'Ctrl+K'], ['表の中を動く／入れる', '矢印 ／ Enter'], ['見た目の1文字を消す', 'Backspace']]],
  ['分析と書き起こし', [['再生（範囲があれば範囲だけ）／止める', 'Space'], ['時刻を動かす（大きく）', '← → （Ctrl）'], ['範囲を伸び縮みさせる', 'Shift+← →'], ['範囲を外す', 'Esc'], ['拡大／縮小／全体', '+ ／ - ／ 0'], ['範囲を画面いっぱいに', 'F'], ['見る録音（A・B）を替える', 'Tab で図を選ぶ']]],
  ['書き起こし', [['境目を入れる', 'Enter'], ['となりの区間へ', 'Alt+← →（文字の欄では Enter も）'], ['上下の層へ', 'Alt+↑ ↓'], ['近い境目を消す', 'Delete']]],
];
const showKeys = () => dialog({ title: 'キーの一覧', body: h('table', { class: 'kt' }, h('tbody', {}, KEYS.map(([t, L]) => [h('tr', {}, h('th', { colspan: 2 }, t)), L.map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, keyLabel(b))))]))) });
document.addEventListener('keydown', e => {
  if (e.isComposing || menuOpen() || !$('#gone').hidden) return;
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, eat = f => { e.preventDefault(); f(); }, dlg = $('dialog[open]');
  if (dlg) { if (ctrl && k === 's') e.preventDefault(); return; }
  if (ctrl && !e.altKey) {
    if (k === 'z' || k === 'y') { const on = e.target.closest?.('input:not([data-ipa]),textarea:not([data-ipa])'); if (on && on.value && !on.readOnly) return; return eat(() => (k === 'y' || e.shiftKey ? S.redo() : S.undo()) || toast(k === 'y' || e.shiftKey ? 'やり直すものがありません' : '取り消すものがありません')); }
    if (k === 's') return eat(io.saveProject); if (k === 'o') return eat(io.openFiles);
    if (k === 'k' && tab !== 'look') return eat(focusFind); if (k === 'enter' && tab === 'input') return eat(copyAll);
  }
  if (e.altKey && !ctrl && /^Digit[123]$/.test(e.code)) return eat(() => go(['input', 'look', 'write'][e.code[5] - 1]));
  if (tab !== 'input' && lab.keydown(e)) return e.preventDefault();
  if (ctrl || e.altKey || e.target.closest?.('input,textarea,select')) return;
  if (k === 'r') return eat(lab.toggleRec); if (e.key === '?') return eat(showKeys);
});
$('.tabs3').addEventListener('keydown', e => { const L = ['input', 'look', 'write'], d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); go(L[(L.indexOf(tab) + d + 3) % 3]); $(`.tabs3 [data-tab=${tab}]`).focus(); } });

/* ---------- このアプリについて ---------- */
const about = () => dialog({ title: 'Phonara について', body: [
  h('p', {}, '声を録音して図で分析し、国際音声記号（IPA）で書き起こすアプリです。録音はブラウザの中だけで処理し、どこにも送りません。'),
  h('dl', { class: 'kv about2' }, [['測定値', '録音から推定した値です。マイク、部屋の響き、雑音、設定（F0 を探す範囲、フォルマントの上限）で変わります。声が高いと倍音の間が広がり、F1 はとくにずれやすくなります。'], ['F0', '自己相関と、候補をつなぐ道の選択で求めます（Boersma 1993 の方法）。'], ['フォルマント', 'LPC（Burg 法）で、上限の周波数の下に 5 つあると考えて求め、低いほうから 3 つを示します。'], ['強さ', 'この録音に入る最大の振幅を 0dB とした値（dBFS）です。実際の音の大きさ（dB SPL）ではありません。'], ['保存', 'このブラウザの中（IndexedDB）に自動で残します。ブラウザのデータを消すと失われるので、大事なものは作業用ファイルに書き出してください。'], ['フォント', 'Noto Serif（Copyright 2012 Google Inc.）。SIL Open Font License 1.1 で使っています。ライセンスの全文は vendor/fonts/NotoSerif-OFL.txt にあります。画面の文字は Zen Kaku Gothic New（SIL OFL 1.1）。'], ['記号の表', '国際音声学会の IPA 表（2020 年版）の並びに合わせました。']].map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]))] });

/* ---------- 別のタブ ---------- */
const lost = () => { S.stopSaving(); lab.halt(); $('#gone').hidden = false; $('#app').inert = true; };

async function start() {
  const st = $('#state'); S.onState((s, e) => { st.className = 'sstate' + (s === 'error' ? ' err' : ''); st.textContent = s === 'saved' ? '保存済み' : s === 'error' ? '保存できません（空き容量を確かめてください）' : '保存中…'; if (e) console.warn(e); });
  const mine = await hold({ flush: async () => { await lab.finishRec(); await S.flush(); }, lost });
  try { await S.load(); } catch (e) { console.warn(e); toast('前の内容を読み込めませんでした。このまま使うと、書き出すまで残りません', { err: true }); }
  initInput(); await lab.init({ go, tab: () => tab }); initTheme(lab.redraw);
  $$('.tabs3 button').forEach(b => b.addEventListener('click', () => go(b.dataset.tab))); go(tab);
  menuButton($('#mfile'), () => [{ label: 'ファイルを開く…', key: 'Ctrl+O', run: io.openFiles }, { label: '作業用ファイルに書き出す', key: 'Ctrl+S', run: io.saveProject }, '-', { label: '録音の一覧…', run: lab.recList, off: !S.D.recs.length }, { label: 'すべて消して始めからにする…', run: io.resetAll }]);
  menuButton($('#medit'), () => [{ label: '取り消し', key: 'Ctrl+Z', run: S.undo, off: !S.canUndo() }, { label: 'やり直し', key: 'Ctrl+Shift+Z', run: S.redo, off: !S.canRedo() }, '-', { label: '文章をコピー', key: 'Ctrl+Enter', run: copyAll, off: !S.D.text }, { label: '記号を探す', key: 'Ctrl+K', run: () => { if (tab === 'look') go('input'); focusFind(); } }]);
  menuButton($('#mhelp'), () => [{ label: 'キーの一覧', key: '?', run: showKeys }, { label: 'テーマを切り替える', run: nextTheme }, { label: 'Phonara について', run: about }]);
  menuButton($('#export'), io.exportMenu); $('#rec').addEventListener('click', lab.toggleRec); $('#recstop').addEventListener('click', lab.toggleRec);
  $('#take').addEventListener('click', async () => { await take(); location.reload(); });
  addEventListener('pagehide', () => S.flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) S.flush(); });
  io.initDrop();
  if (!mine) lost();
  document.documentElement.dataset.ready = '1';
  offline();
}
/* 通信がなくても開けるようにする。新しい版は裏で用意し、押したときに入れ替える */
async function offline() {
  if (!navigator.serviceWorker || !window.isSecureContext) return;
  try {
    const had = !!navigator.serviceWorker.controller, r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const offer = w => { if (had && w) toast('新しい版があります', { act: '切り替える', run: () => { navigator.serviceWorker.addEventListener('controllerchange', async () => { await S.flush(); location.reload(); }, { once: true }); w.postMessage('go'); } }); };
    if (r.waiting) offer(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); });
  } catch (e) { console.warn('オフラインの用意ができませんでした', e); }
}
start();
