/* 読み込みと書き出し。どれもブラウザの中だけで行う */
import { $, h, download, pickFiles, safeName, uid, clamp } from './util.js';
import { toast, dialog, cancel, chips } from './ui.js';
import { getAudio } from './store.js';
import { THEME, GROUP, CanvasPen, SvgPen, layout, drawFigure } from './figure.js';
import { stats, sample } from './dsp.js';
import { TIERS, edges, textgrid, transcript, csv, fix, wav, wavRate, toInt16, pack, unpack } from './model.js';
import * as S from './state.js';
import * as lab from './lab.js';

/* ---------- 読み込み ---------- */
const AUDIO = '.wav,.mp3,.m4a,.aac,.ogg,.oga,.opus,.flac,.webm,.mp4,audio/*', MAX = 1800;
/* 左右のある音は 1 つにまとめる。片方がほとんど無音なら、鳴っているほうだけを使う */
function mono(b) {
  const L = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)); if (L.length === 1) return L[0];
  const e = L.map(x => { let s = 0; for (let i = 0; i < x.length; i += 7) s += x[i] * x[i]; return s; }), top = Math.max(...e), use = L.filter((_, i) => e[i] > top / 100), o = new Float32Array(L[0].length); for (const x of use) for (let i = 0; i < o.length; i++) o[i] += x[i] / use.length; return o;
}
async function openAudio(f) {
  const buf = await f.arrayBuffer(), fs = clamp(wavRate(buf) || 48000, 8000, 192000); let b; try { b = await new OfflineAudioContext(1, 1, fs).decodeAudioData(buf); } catch { throw new Error(`「${f.name}」を音声として読めませんでした（WAV・MP3・M4A などを選んでください）`); }
  if (b.duration > MAX) throw new Error(`「${f.name}」は長すぎます（30分まで）`); if (b.length < fs * .02) throw new Error(`「${f.name}」に音が入っていません`);
  const x = mono(b).slice(); let p = 0; for (const v of x) { const a = Math.abs(v); if (a > p) p = a; } if (p > 1) for (let i = 0; i < x.length; i++) x[i] /= p; // 書き出した WAV が割れないように
  await lab.addAudio(f.name.replace(/\.[^.]+$/, '').slice(0, 100) || '無題', x, b.sampleRate); if (b.numberOfChannels > 1) toast('左右の音を1つにまとめて読み込みました');
}
async function openProject(f) {
  const got = unpack(await f.arrayBuffer()); if (!got) throw new Error(`「${f.name}」は、Phonara の作業用ファイルとして読めませんでした`);
  const { doc, pcm } = got, has = S.D.recs.length || S.D.text || S.D.vowels.length || S.D.custom.length, how = has ? await dialog({ title: '作業用ファイルを開く', body: h('p', {}, `録音 ${doc.recs.length}件、文章 ${doc.text.length}字が入っています。今の内容はどうしますか。どちらも「取り消し」で戻せます。`), acts: [cancel, { label: '今の内容に足す', value: 'add' }, { label: '入れ替える', cls: 'pri', value: 'swap' }] }) : 'swap';
  if (!how) return;
  /* 録音の番号は付け直す。同じファイルを 2 回開いても、先にあるものを書き換えない */
  const id = new Map(doc.recs.map(r => [r.id, uid()])), recs = doc.recs.map(r => ({ ...r, id: id.get(r.id) })), vowels = doc.vowels.map(v => ({ ...v, id: uid(), rec: id.get(v.rec) || v.rec }));
  await S.addRecs(doc.recs.map(r => ({ id: id.get(r.id), fs: r.fs, pcm: pcm.get(r.id) })), d => how === 'swap' ? { text: doc.text, custom: doc.custom, recs, vowels } : { text: [d.text, doc.text].filter(Boolean).join('\n'), custom: [...d.custom, ...doc.custom.filter(c => !d.custom.some(x => x.s === c.s)).map(c => ({ ...c, id: uid() }))], recs: [...d.recs, ...recs], vowels: [...d.vowels, ...vowels] });
  if (recs[0]) await lab.put(lab.active(), recs[0].id); toast('作業用ファイルを開きました');
}
export async function openAll(files) { for (const f of files) { try { if (/\.phonara$/i.test(f.name)) await openProject(f); else { toast(`「${f.name}」を読み込んでいます…`); await openAudio(f); } } catch (e) { console.warn(e); toast(/^「/.test(e.message) ? e.message : '読み込めませんでした。空き容量を確かめてください', { err: true }); } } }
export const openFiles = async () => openAll(await pickFiles('.phonara,' + AUDIO));
export function initDrop() {
  let n = 0; const ov = $('#dropov'), file = e => [...e.dataTransfer?.types || []].includes('Files'), off = () => { n = 0; ov.hidden = true; };
  addEventListener('dragenter', e => { if (file(e)) { e.preventDefault(); n++; ov.hidden = false; } }); addEventListener('dragleave', e => { if (file(e) && --n <= 0) off(); }); addEventListener('dragover', e => { if (file(e)) e.preventDefault(); }); addEventListener('drop', e => { if (file(e)) { e.preventDefault(); off(); if ($('#gone').hidden && !$('dialog[open]')) openAll([...e.dataTransfer.files]); } });
}
export async function saveProject() {
  if (!S.D.text && !S.D.recs.length && !S.D.custom.length && !S.D.vowels.length) return toast('書き出すものがありません'); const doc = S.D, pcms = []; for (const r of doc.recs) { const a = await getAudio(r.id); if (!a) return toast(`「${r.name}」の音が見つからないので、書き出せません`, { err: true }); pcms.push(a.pcm); }
  const d = new Date(); download(new Blob(pack(doc, pcms), { type: 'application/octet-stream' }), `Phonara ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.phonara`); toast('作業用ファイルを書き出しました');
}
export async function resetAll() { if (await dialog({ title: 'すべて消す', cls: 'confirm', body: h('p', {}, '入力した文章、録音、書き起こし、母音の図、組み合わせをすべて消します。ページを閉じるまでは「取り消し」で戻せます。'), acts: [{ ...cancel, focus: true }, { label: 'すべて消す', cls: 'warn', value: true }] })) S.commit({ ...S.EMPTY }); }

/* ---------- 書き出し ---------- */
const rec = s => S.D.recs.find(r => r.id === s.id), text = (t, name, type = 'text/plain') => download(new Blob([t], { type: type + ';charset=utf-8' }), name);
const png = (w, h, k, draw) => { const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.scale(k, k); draw(new CanvasPen(x)); return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('画像を作れませんでした')), 'image/png')); };
const ready = s => s.x && s.tr && !s.busyT;

/* 画面で見ている範囲を、そのまま図にする。並べているときは 2 つとも入れる */
export async function figure({ kind, look, tiers, width = 1000 }) {
  const th = THEME[look], L = lab.shownSlots().filter(s => s.x), H = 380 + (tiers ? 90 : 0), T = 24, total = L.length * (H + T); if (document.fonts) await document.fonts.load('17px "Phonara IPA"', 'ʃ').catch(() => { });
  const G = []; for (const s of L) { const g = layout(width, H, { tiers: tiers ? 3 : 0 }), img = await lab.specFor(s, { ...s.view, w: 1400, h: 520, fmax: lab.set.fmax, dyn: lab.set.dyn, win: lab.set[lab.set.bw] / 1000 }, th); G.push([s, g, img]); }
  /* 1 つずつ、上に録音の名前を付けて縦に並べる */
  const draw = pen => { pen.rect(0, 0, width, total, th.bg); G.forEach(([s, g, img], i) => { const p = shift(pen, i * (H + T) + T); pen.text(rec(s).name, g.x, i * (H + T) + 13, { fill: th.ink, size: 13, ipa: true }); drawFigure(p, g, s.view, { ...lab.model(s), img }, { th, layers: lab.layers, set: lab.set }); }); };
  if (kind === 'svg') { const pen = new SvgPen(width, total); draw(pen); return new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + pen.toString(L.map(s => rec(s).name).join('、'))], { type: 'image/svg+xml' }); } return png(width, total, 2, draw);
}
/* y をずらして描くペン */
const shift = (pen, dy) => ({ rect: (x, y, ...a) => pen.rect(x, y + dy, ...a), lines: (P, ...a) => pen.lines(P.map(p => p.map((v, i) => i % 2 ? v + dy : v)), ...a), area: (p, ...a) => pen.area(p.map((v, i) => i % 2 ? v + dy : v), ...a), text: (s, x, y, o) => pen.text(s, x, y + dy, o), image: (m, x, y, ...a) => pen.image(m, x, y + dy, ...a), clip: (x, y, w, h, f) => pen.clip(x, y + dy, w, h, f) });
async function figureDialog(what) {
  const o = { kind: 'png', look: 'print', tiers: S.D.recs.some(r => r.id === lab.active().id && r.tiers.some(t => t.b.length || t.l[0])) }, c = h('input', { type: 'checkbox' }); c.checked = o.tiers;
  const go = async () => { try { let b; if (what === 'fig') b = await figure({ ...o, tiers: c.checked }); else { const n = lab.vowelSet().legend.length, W = 520, H = 460 + n * 16, col = o.look === 'dark' ? GROUP.dark : GROUP.print, d = p => lab.vowelFigure(p, W, H, THEME[o.look], col); if (o.kind === 'svg') { const p = new SvgPen(W, H); d(p); b = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + p.toString('母音の図')], { type: 'image/svg+xml' }); } else b = await png(W, H, 3, d); } download(b, `${what === 'fig' ? safeName(lab.shownSlots().map(s => rec(s)?.name).filter(Boolean).join(' と ')) : '母音の図'}.${o.kind}`); } catch (e) { console.error(e); toast('図を作れませんでした', { err: true }); } };
  await dialog({ title: what === 'fig' ? '図を書き出す' : '母音の図を書き出す', body: h('div', { class: 'st2' }, h('div', {}, h('span', { class: 'lb' }, '形式'), chips('形式', [['png', 'PNG'], ['svg', 'SVG']], () => o.kind, v => { o.kind = v; }).el), h('div', {}, h('span', { class: 'lb' }, '色'), chips('色', [['print', '白い背景（文書向け）'], ['dark', '暗い背景']], () => o.look, v => { o.look = v; }).el), what === 'fig' && h('label', { class: 'chk' }, c, h('span', {}, '書き起こしの層を入れる')), h('p', { class: 'hint' }, what === 'fig' ? '画面で見ている範囲と、重ねている線がそのまま入ります。SVG の文字は文字のまま入るので、開く端末に IPA のフォントがないと形が変わります。' : 'SVG の文字は文字のまま入るので、開く端末に IPA のフォントがないと形が変わります。')), acts: [cancel, { label: '書き出す', cls: 'pri', run: go }] });
}
/* 測定値には、どの設定で測ったかも付ける */
const COND = ['F0の下限(Hz)', 'F0の上限(Hz)', 'フォルマントの上限(Hz)', '備考'], cond = s => [s.trOpt.floor, s.trOpt.ceil, s.trOpt.fceil, '測定値は推定'];
export function seriesCsv(s) {
  const tr = s.tr, [a, b] = s.sel || [0, s.dur], rows = [['時刻(秒)', 'F0(Hz)', '強さ(dBFS)', 'F1(Hz)', 'F2(Hz)', 'F3(Hz)', ...COND]];
  for (let i = Math.ceil(a / tr.hop - 1e-6); i < tr.count && i * tr.hop <= b + 1e-6; i++) rows.push([fix(i * tr.hop, 3), fix(tr.f0[i], 2), fix(tr.db[i], 2), fix(tr.f1[i]), fix(tr.f2[i]), fix(tr.f3[i]), ...cond(s)]); return csv(rows);
}
export function intervalCsv(s) {
  const r = rec(s), rows = [['層', '文字', '始まり(秒)', '終わり(秒)', '長さ(秒)', 'F0平均(Hz)', 'F0最低(Hz)', 'F0最高(Hz)', '強さ平均(dBFS)', 'F1平均(Hz)', 'F2平均(Hz)', 'F3平均(Hz)', ...COND]];
  const put = (k, l, a, b) => { const q = stats(s.tr, a, b); rows.push([k, l, fix(a, 4), fix(b, 4), fix(b - a, 4), fix(q.f0, 2), fix(q.lo, 2), fix(q.hi, 2), fix(q.db, 2), fix(q.f1), fix(q.f2), fix(q.f3), ...cond(s)]); };
  r.tiers.forEach((t, k) => { const e = edges(t, r.dur); t.l.forEach((l, i) => { if (l) put(TIERS[k], l, e[i], e[i + 1]); }); }); if (s.sel) put('選んだ範囲', '', ...s.sel); if (s.pos) rows.push(['押した位置', '', fix(s.pos.t, 4), fix(s.pos.t, 4), 0, fix(sample(s.tr, 'f0', s.pos.t), 2), NaN, NaN, fix(sample(s.tr, 'db', s.pos.t), 2), ...['f1', 'f2', 'f3'].map(q => fix(sample(s.tr, q, s.pos.t))), ...cond(s)]); return csv(rows);
}
const vowelCsv = () => csv([['記号', '録音', 'F1(Hz)', 'F2(Hz)', 'F3(Hz)', 'F0(Hz)', '始まり(秒)', '終わり(秒)', '備考'], ...S.D.vowels.map(v => [v.label, S.D.recs.find(r => r.id === v.rec)?.name || v.name, v.f1, v.f2, v.f3, v.f0, fix(v.t0, 4), fix(v.t1, 4), '測定値は推定'])]);
export function exportMenu() {
  const s = lab.active(), r = rec(s), n = r && safeName(r.name), off = !r || !s.x, t = off || !ready(s), rows = s.sel || s.pos || r?.tiers.some(t => t.l.some(Boolean)), wavOut = (a, b, tail) => download(new Blob([wav(toInt16(s.x.subarray(Math.round(a * s.fs), Math.round(b * s.fs))), s.fs)], { type: 'audio/wav' }), `${n}${tail}.wav`);
  return [{ head: r ? `図（${r.name.slice(0, 20)}）` : '図' }, { label: '声紋の図（PNG・SVG）…', run: () => figureDialog('fig'), off: t }, { label: '母音の図（PNG・SVG）…', run: () => figureDialog('vow'), off: !S.D.vowels.length },
    { head: '測定値（CSV）' }, { label: s.sel ? '時刻ごと（選んだ範囲）' : '時刻ごと', run: () => text(seriesCsv(s), `${n} 時刻ごと.csv`, 'text/csv'), off: t }, { label: '区間ごと', run: () => text(intervalCsv(s), `${n} 区間ごと.csv`, 'text/csv'), off: t || !rows }, { label: '母音の図の値', run: () => text(vowelCsv(), '母音の図.csv', 'text/csv'), off: !S.D.vowels.length },
    { head: '書き起こし' }, { label: 'テキスト（TXT）', run: () => text(transcript(r), `${n}.txt`), off: !r }, { label: 'Praat（TextGrid）', run: () => text(textgrid(r), `${n}.TextGrid`), off: !r }, { label: '入力した文章（TXT）', run: () => text(S.D.text.replace(/\r?\n/g, '\r\n'), '文章.txt'), off: !S.D.text },
    { head: '録音（WAV）' }, { label: '全体', run: () => wavOut(0, s.dur, ''), off }, { label: '選んだ範囲', run: () => wavOut(...s.sel, ` ${s.sel[0].toFixed(2)}-${s.sel[1].toFixed(2)}`), off: off || !s.sel }, '-', { label: '作業用ファイル', key: 'Ctrl+S', run: saveProject }];
}
