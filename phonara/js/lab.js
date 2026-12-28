/* 「分析」と「書き起こし」の画面。図は 2 つまで上下に並べる */
import { $, $$, h, icon, clamp, uid, fmtDate, fmtDur } from './util.js';
import { mem, getAudio, live, persist } from './store.js';
import { toast, dialog, cancel, field, chips, section, isDark } from './ui.js';
import { THEME, GROUP, CanvasPen, SvgPen, layout, timeX, xTime, tint, drawFigure, drawVowels, dbTop, DB, TH } from './figure.js';
import { peaks, sample, stats } from './dsp.js';
import { TIERS, GAP, blank, edges, at, addEdge, dropEdge, setLabel, room, moveEdge, same, toInt16, toFloat, fix } from './model.js';
import { VOWELS, VOWEL_EXTRA, isMark } from './ipa.js';
import { record, play, stopPlay, playing, LIMIT } from './rec.js';
import { wire, setTarget } from './input.js';
import * as S from './state.js';
import * as io from './io.js';

/* ---------- 設定 ---------- */
const DEF = { floor: 75, ceil: 500, fceil: 5500, bw: 'wide', wide: 5, narrow: 30, fmax: 5000, dyn: 50 };
const LIM = { floor: [40, 400], ceil: [100, 1200], fceil: [3500, 8000], wide: [2, 15], narrow: [16, 80], fmax: [1000, 16000], dyn: [20, 90] };
export let set = { ...DEF, ...mem.get('set', {}) }; for (const [k, [a, b]] of Object.entries(LIM)) if (!(set[k] >= a && set[k] <= b)) set[k] = DEF[k]; if (set.ceil < set.floor + 50) { set.floor = 75; set.ceil = 500; } if (set.bw !== 'narrow') set.bw = 'wide';
export const layers = { f0: true, db: true, fm: true, ...mem.get('layers', {}) };
let two = mem.get('two', false) === true, link = mem.get('link', true) !== false, cur = 0, host = null, act = { k: 0, i: 0 }, lab = null;
const recOf = s => S.D.recs.find(r => r.id === s.id);

/* ---------- 図 1 つ分 ---------- */
const slots = [0, 1].map(i => ({ i, id: null, x: null, view: { t0: 0, t1: 1 }, pos: null, sel: null, tr: null, img: null, tmp: null }));
export const active = () => slots[cur], shownSlots = () => two ? slots : [slots[0]];
const mem1 = () => mem.set('slots', slots.map(s => s.id));

function stopWorkers(s) { s.wt?.terminate(); s.ws?.terminate(); s.wt = s.ws = null; s.busyT = s.busyS = false; s.want = null; }
function worker(s, on) { const w = new Worker('js/worker.js', { type: 'module' }); w.onmessage = on; w.onerror = e => { console.error(e.message); s.fail = true; bars(s); }; w.postMessage({ cmd: 'load', x: s.x, fs: s.fs }); return w; }
/* 線（F0・強さ・フォルマント）。設定を変えたら、動いている古い計算は止めてやり直す */
function tracks(s) {
  if (!s.x) return; if (s.busyT) { s.wt.terminate(); s.wt = null; } s.tid = (s.tid || 0) + 1; s.busyT = true; s.prog = 0; s.fail = false; bars(s);
  const opt = s.opt = { floor: set.floor, ceil: set.ceil, fceil: set.fceil };
  s.wt ??= worker(s, ({ data: m }) => { if (m.id !== s.tid) return; if (m.prog != null) { s.prog = m.prog; return bars(s); } s.busyT = false; if (m.error) { console.error(m.error); s.fail = true; } else { s.tr = m.tr; s.trOpt = s.opt; } bars(s); paint(s); info(); legend(); });
  s.wt.postMessage({ cmd: 'tracks', id: s.tid, opt });
}
/* 声紋。見ている所だけを作る。間に合わない頼みは飛ばし、いつも最後のものを作る */
function spec(s, now) {
  if (!s.x || !s.g) return; const r = devicePixelRatio || 1, o = { t0: s.view.t0, t1: s.view.t1, w: Math.round(clamp(s.g.w * r, 50, 1400)), h: Math.round(clamp(s.g.spec.h * r, 40, 500)), fmax: set.fmax, dyn: set.dyn, win: set[set.bw] / 1000 };
  const k = JSON.stringify(o); if (k === s.speck) return; s.speck = k;
  if (s.busyS) { s.want = o; return; } send(s, o);
}
function send(s, o) {
  s.busyS = true; s.want = null;
  s.ws ??= worker(s, ({ data: m }) => { s.busyS = false; if (m.error) return console.error(m.error); s.img = tint(m.o, m.px, theme()); s.ask?.(m); if (s.want) send(s, s.want); paint(s); });
  s.ws.postMessage({ cmd: 'spec', id: 0, o });
}
/* 書き出し用に、大きさと色を決めて声紋を作る。画面の声紋とは別の Worker を使う */
export const specFor = (s, o, th) => new Promise((res, rej) => { const w = worker(s, ({ data: m }) => { w.terminate(); m.error ? rej(new Error(m.error)) : res(tint(m.o, m.px, th)); }); w.postMessage({ cmd: 'spec', id: 1, o }); });
const theme = () => isDark() ? THEME.dark : THEME.light;

export function put(s, id) { if (s.id === id && (s.x || s.loading || !id)) return s.loading || Promise.resolve(); const p = s.loading = put1(s, id).finally(() => { if (s.loading === p) s.loading = null; }); return p; }
async function put1(s, id) {
  stopWorkers(s); if (playing()?.key === s) stopPlay();
  Object.assign(s, { id, x: null, tr: null, img: null, speck: null, sel: null, pos: null, tmp: null, amp: null, fail: false }); mem1();
  const r = recOf(s); if (!r) { s.id = null; frame(); return; }
  s.dur = r.dur; s.fs = r.fs; s.view = { t0: 0, t1: r.dur }; frame();
  let a; try { a = await getAudio(id); } catch (e) { console.warn(e); }
  if (s.id !== id) return; if (!a) { toast(`「${r.name}」の音が見つかりません`, { err: true }); s.fail = true; return frame(); }
  s.x = toFloat(a.pcm); s.pk = peaks(s.x); s.amp = null; if (s === active()) act.i = clamp(act.i, 0, r.tiers[act.k].l.length - 1);
  fit(s); tracks(s); info();
}
/* 音を録音の一覧に足し、いまの図に出す */
export async function addAudio(name, x, fs, note = '', when = Date.now()) {
  const id = uid(), rec = { id, name, at: when, dur: x.length / fs, fs, note, tiers: blank() }; persist();
  await S.addRecs({ id, fs, pcm: toInt16(x) }, d => ({ recs: [...d.recs, rec] })); await put(active(), id); if (host.tab() === 'input') host.go('look'); return rec;
}

/* ---------- 見る範囲 ---------- */
function setView(s, t0, t1, from) {
  const long = link && two ? Math.max(...slots.map(q => q.x ? q.dur : 0)) : s.dur, w = clamp(t1 - t0, Math.min(.01, s.dur), long), c = clamp(t0, 0, Math.max(0, s.dur - w)); s.view = { t0: c, t1: c + w }; paint(s); spec(s);
  if (link && two && !from) { const q = slots[1 - s.i]; if (q.x && Math.abs(q.view.t1 - q.view.t0 - w) > 1e-6) setView(q, q.view.t0, q.view.t0 + w, true); }
}
const fit = s => setView(s, 0, link && two ? Math.max(...slots.map(q => q.x ? q.dur : 0)) : s.dur);
function zoom(s, k, c) { const { t0, t1 } = s.view; c ??= s.sel ? (s.sel[0] + s.sel[1]) / 2 : s.pos?.t >= t0 && s.pos?.t <= t1 ? s.pos.t : (t0 + t1) / 2; setView(s, c - (c - t0) * k, c + (t1 - c) * k); }
const toSel = s => { if (s.sel) { const m = (s.sel[1] - s.sel[0]) * .08; setView(s, Math.max(0, s.sel[0] - m), Math.min(s.dur, s.sel[1] + m)); } else toast('先に、図の上をドラッグして範囲を選んでください'); };
/* 時刻 t が見えるようにする */
function reveal(s, t) { const { t0, t1 } = s.view, w = t1 - t0; if (t < t0 || t > t1) setView(s, t - w * .1, t + w * .9); }

/* ---------- 描く ---------- */
const opts = s => ({ th: theme(), layers, set, tiers: host.tab() === 'write' || mem.get('tiers', false), act: host.tab() === 'write' && s === active() ? [act.k, act.i] : null });
let queued = new Set();
function paint(s) { if (!queued.size) requestAnimationFrame(() => { const q = queued; queued = new Set(); for (const s of q) draw(s); }); queued.add(s); }
export const redraw = () => { for (const s of slots) { if (s.img) s.img = tint(s.img, s.img.px, theme()); paint(s); } vowels(); wave0(); };
function size(c, w, h) { const r = devicePixelRatio || 1, W = Math.round(w * r), H = Math.round(h * r); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); return x; }
export const model = (s, r = recOf(s)) => ({ x: s.x, fs: s.fs, dur: s.dur, pk: s.pk, tr: s.tr, img: s.img, amp: s.amp, tiers: s.tmp || r.tiers });
function draw(s) {
  if (!s.box?.isConnected || !s.x || !s.box.clientWidth || !recOf(s)) return; const o = opts(s), W = s.box.clientWidth, H = s.box.clientHeight, g = s.g = layout(W, H, { tiers: o.tiers ? 3 : 0 });
  drawFigure(new CanvasPen(size(s.c1, W, H)), g, s.view, model(s), o); over(s); band(s); spec(s);
}
/* 上に重ねる線：位置・範囲・再生中の位置 */
function over(s) {
  const { g } = s; if (!g || !s.x) return; const c = size(s.c2, g.W, g.H), th = theme(), X = t => timeX(g, s.view, t), top = g.wave.y, bot = g.axis.y, p = playing(); c.clearRect(0, 0, g.W, g.H); c.save(); c.beginPath(); c.rect(g.x - 1, 0, g.w + 2, g.H); c.clip();
  const V = (t, col, w, dash = []) => { c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash); c.beginPath(); c.moveTo(X(t), top); c.lineTo(X(t), bot); c.stroke(); c.setLineDash([]); };
  if (s.sel) { c.fillStyle = th.acc + '2e'; c.fillRect(X(s.sel[0]), top, X(s.sel[1]) - X(s.sel[0]), bot - top); V(s.sel[0], th.acc, 1.5); V(s.sel[1], th.acc, 1.5); }
  if (s.pos) { V(s.pos.t, th.ink, 1, [4, 3]); if (s.pos.f != null) { const y = g.spec.y + g.spec.h * (1 - s.pos.f / set.fmax); c.strokeStyle = th.ink; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(g.x, y); c.lineTo(g.x + g.w, y); c.stroke(); c.setLineDash([]); } }
  if (p?.key === s) V(p.t, th.fm, 2); c.restore();
}
/* 全体の帯 */
function band(s) {
  const el = s.ov, W = el.clientWidth, H = el.clientHeight; if (!W) return; const key = [W, H, s.id, theme().bg, s.dur].join(); if (s.bandk !== key) { s.bandk = key; const c = size(s.ovc, W, H), n = s.pk.length / 2, a = Math.max(.02, s.pk.reduce((m, p) => Math.max(m, Math.abs(p)), 0)); c.clearRect(0, 0, W, H); c.fillStyle = theme().wave; for (let x = 0; x < W; x++) { let lo = 0, hi = 0; for (let j = Math.floor(x / W * n); j < Math.max(Math.floor(x / W * n) + 1, (x + 1) / W * n) && j < n; j++) { lo = Math.min(lo, s.pk[2 * j]); hi = Math.max(hi, s.pk[2 * j + 1]); } c.fillRect(x, H / 2 - hi / a * H / 2, 1, Math.max(1, (hi - lo) / a * H / 2)); } }
  const b = $('i', el), l = clamp(s.view.t0 / s.dur, 0, 1), r = clamp(s.view.t1 / s.dur, 0, 1); b.style.left = l * 100 + '%'; b.style.width = Math.max(.6, (r - l) * 100) + '%';
}
function bars(s) { const p = s.pg; if (!p) return; p.hidden = !s.busyT && !s.fail; p.textContent = s.fail ? '分析できませんでした。設定を変えるか、録音を選び直してください' : `分析しています… ${Math.round((s.prog || 0) * 100)}%`; }

/* ---------- 枠を組む ---------- */
function frame() {
  const box = $('#slots'), has = S.D.recs.length > 0; $('#lab').classList.toggle('two', two && has); $('#slots').classList.toggle('two', two);
  $('#lbar').hidden = !has;
  if (!has) { for (const s of slots) s.box = s.g = null; box.replaceChildren(h('div', { class: 'none' }, h('p', {}, '声を録音するか、音声ファイル（WAV・MP3・M4A など）を読み込むと、波形と声紋を示します。'), h('div', { class: 'row' }, h('button', { class: 'btn pri', type: 'button', onclick: toggleRec }, '録音を始める'), h('button', { class: 'btn', type: 'button', onclick: io.openFiles }, 'ファイルを開く')), h('p', { class: 'hint' }, '録音はどこにも送りません。このブラウザの中だけで処理します'))); return; }
  box.replaceChildren(...shownSlots().map(s => {
    const r = recOf(s), name = 'AB'[s.i], sel = h('select', { class: 'sel tx', 'aria-label': `図${name}の録音`, onchange: e => { pick(s); put(s, e.target.value); } }, !r && h('option', { value: '' }, '録音を選ぶ'), S.D.recs.map(q => h('option', { value: q.id, selected: q.id === s.id }, q.name)));
    s.c1 = h('canvas'); s.c2 = h('canvas'); s.pg = h('div', { class: 'prog', role: 'status', hidden: true }); s.ovc = h('canvas'); s.bandk = null; s.read = h('p', { class: 'read' });
    s.box = h('div', { class: 'cv2', tabindex: 0, role: 'application', 'aria-label': `図${name}：波形と声紋。矢印で時刻を動かし、Space で再生します` }, s.c1, s.c2, s.pg); s.ov = h('div', { class: 'ov', title: '見ている範囲。ドラッグで動かす' }, s.ovc, h('i'));
    const el = s.el = h('div', { class: 'slot' + (s === active() ? ' on' : '') }, h('div', { class: 'shd' }, two && h('span', { class: 'tag' }, name), sel, r && h('button', { class: 'ib sm', type: 'button', 'aria-label': '名前を変える', title: '名前を変える', icon: 'pen', onclick: () => rename(r.id) }), r?.note && h('span', { class: 'nt', title: r.note }, '⚠ ' + r.note), h('span', { class: 'mt' }, r ? `${fmtDur(r.dur)}・${(r.fs / 1000).toFixed(1)}kHz` : '')), s.box, h('div', {}, s.ov, s.read));
    if (r) { gestures(s); s.box.addEventListener('focus', () => pick(s)); watch.observe(s.box); } bars(s); return el;
  }));
  for (const s of shownSlots()) paint(s); reads();
}
const watch = new ResizeObserver(L => { for (const e of L) { const s = slots.find(q => q.box === e.target); if (s) { s.speck = null; paint(s); } else watch.unobserve(e.target); } });
function pick(s) { if (cur === s.i) return; cur = s.i; for (const q of slots) q.el?.classList.toggle('on', q === s); act.i = 0; for (const q of shownSlots()) paint(q); info(); label(); }

/* ---------- 図の上の操作 ---------- */
function gestures(s) {
  const el = s.box, P = new Map(); let d = null;
  const xy = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, T = x => clamp(xTime(s.g, s.view, x), 0, s.dur), X = t => timeX(s.g, s.view, t);
  const zone = y => { const { tier } = s.g; return tier.n && y >= tier.y && y < tier.y + tier.n * TH ? Math.floor((y - tier.y) / TH) : -1; };
  /* 指やマウスの近くにある境目 */
  const near = (x, y, r) => { const k = zone(y); if (k < 0) return null; let best = null; recOf(s).tiers[k].b.forEach((b, i) => { const q = Math.abs(X(b) - x); if (q < r && (!best || q < best.q)) best = { k, i, q }; }); return best; };
  const selEdge = (x, r) => s.sel ? [0, 1].find(i => Math.abs(X(s.sel[i]) - x) < r) ?? -1 : -1;
  el.addEventListener('pointerdown', e => {
    if (e.button || !s.g || !s.x) return; pick(s); el.focus({ preventScroll: true }); const [x, y] = xy(e), r = e.pointerType === 'mouse' ? 6 : 16; P.set(e.pointerId, [x, y]); el.setPointerCapture(e.pointerId);
    if (P.size === 2) { if (d?.kind === 'edge') { s.tmp = null; } else if (d) { s.sel = d.was; } const [a, b] = [...P.values()]; d = { kind: 'pinch', w: Math.max(20, Math.abs(a[0] - b[0])), m: (a[0] + b[0]) / 2, v: s.view }; return; }
    const b = host.tab() === 'write' ? near(x, y, r) : null;
    if (b) { const t = recOf(s).tiers, at0 = t[b.k].b[b.i], all = e.altKey ? [[b.k, b.i]] : same(t, at0), lim = all.map(([k, i]) => room(t[k], i, s.dur)); d = { kind: 'edge', all, lo: Math.max(...lim.map(l => l[0])), hi: Math.min(...lim.map(l => l[1])), t, x, moved: false }; act = { k: b.k, i: b.i + 1 }; label(); paint(s); return; }
    const k = zone(y); if (k >= 0 && host.tab() === 'write') { d = { kind: 'tier', k, t: T(x) }; return; }
    const j = selEdge(x, r); d = { kind: 'sel', from: j >= 0 ? s.sel[1 - j] : T(x), x, y, moved: j >= 0, was: s.sel };
  });
  el.addEventListener('pointermove', e => {
    const [x, y] = xy(e); if (!s.g || !s.x) return;
    if (!P.has(e.pointerId)) { if (e.pointerType === 'mouse') el.style.cursor = host.tab() === 'write' && near(x, y, 6) || selEdge(x, 6) >= 0 ? 'ew-resize' : zone(y) >= 0 ? 'pointer' : ''; return; }
    P.set(e.pointerId, [x, y]); if (!d) return;
    if (d.kind === 'pinch') { if (P.size < 2) return; const [a, b] = [...P.values()], k = d.w / Math.max(20, Math.abs(a[0] - b[0])), m = (a[0] + b[0]) / 2, c = xTime(s.g, d.v, d.m), w = (d.v.t1 - d.v.t0) * k, t0 = c - (m - s.g.x) / s.g.w * w; return setView(s, t0, t0 + w); }
    if (d.kind === 'edge') {
      if (!d.moved && Math.abs(x - d.x) < 2) return; d.moved = true; let t = xTime(s.g, s.view, x);
      /* ほかの層の境目と、選んだ範囲の端に吸い付く */
      const stay = new Set(d.all.map(([k, i]) => k + ':' + i)), to = d.t.flatMap((q, k) => q.b.filter((_, i) => !stay.has(k + ':' + i))).concat(s.sel || []).filter(v => Math.abs(X(v) - x) < 6).sort((a, b) => Math.abs(X(a) - x) - Math.abs(X(b) - x))[0];
      t = clamp(to ?? t, d.lo, d.hi); d.at = t; s.tmp = d.t.map((q, k) => d.all.filter(a => a[0] === k).reduce((q, [, i]) => moveEdge(q, i, t), q)); s.read.textContent = `境目 ${t.toFixed(3)}秒`; return paint(s);
    }
    if (d.kind === 'sel') { if (!d.moved && Math.abs(x - d.x) < 5) return; d.moved = true; const t = T(x); s.sel = [Math.min(d.from, t), Math.max(d.from, t)]; s.pos = null; over(s); info(); }
  });
  const end = (e, ok) => {
    if (!P.delete(e.pointerId) || !d) return; const q = d; if (q.kind === 'pinch') { if (!P.size) d = null; return; } d = null;
    if (q.kind === 'edge') { const t = s.tmp; s.tmp = null; if (ok && q.moved && t && s.id) S.setRec(s.id, () => ({ tiers: t })); paint(s); reads(); return; }
    if (!ok) { if (q.kind === 'sel') { s.sel = q.was; over(s); info(); } return; }
    if (q.kind === 'tier') return choose(q.k, at(recOf(s).tiers[q.k], q.t));
    if (!q.moved) { const [x, y] = xy(e), S1 = s.g.spec, f = (1 - (y - S1.y) / S1.h) * set.fmax; s.pos = { t: T(x), f: y >= S1.y && y <= S1.y + S1.h ? f : null }; s.sel = null; } else if (s.sel && s.sel[1] - s.sel[0] < .002) s.sel = null;
    over(s); info();
  };
  el.addEventListener('pointerup', e => end(e, true)); el.addEventListener('pointercancel', e => end(e, false));
  el.addEventListener('dblclick', e => { const [, y] = xy(e); if (zone(y) >= 0 && host.tab() === 'write') lab.el.focus(); });
  el.addEventListener('wheel', e => { if (!s.g || !s.x) return; const v = s.view, w = v.t1 - v.t0; if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(s, Math.exp(clamp(e.deltaY, -120, 120) * .003), T(xy(e)[0])); } else { const q = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX || e.deltaY : host.tab() === 'write' || innerWidth > 1000 ? e.deltaY : 0; if (q) { e.preventDefault(); setView(s, v.t0 + q / s.g.w * w * .6, v.t0 + q / s.g.w * w * .6 + w); } } }, { passive: false });
  let o = null; s.ov.addEventListener('pointerdown', e => { if (!s.x) return; const r = s.ov.getBoundingClientRect(), w = s.view.t1 - s.view.t0, t = (e.clientX - r.left) / r.width * s.dur; o = { off: t >= s.view.t0 && t <= s.view.t1 ? t - s.view.t0 : w / 2, r, w }; s.ov.setPointerCapture(e.pointerId); drag(e); });
  const drag = e => { if (!o) return; const t = (e.clientX - o.r.left) / o.r.width * s.dur - o.off; setView(s, t, t + o.w); }; s.ov.addEventListener('pointermove', drag); s.ov.addEventListener('lostpointercapture', () => { o = null; });
}

/* ---------- 再生 ---------- */
export function toggle(s = active()) { if (playing()) return stopPlay(); if (!s.x) return; const [a, b] = s.sel || (s.pos && s.pos.t < s.dur - .02 ? [s.pos.t, s.dur] : [0, s.dur]); start1(s, a, b); }
function start1(s, a, b) {
  play(s, s.x, s.fs, a, b, () => { over(s); playBtn(); }); playBtn();
  const step = () => { const p = playing(); if (p?.key !== s) return; if (!s.sel) reveal(s, p.t); over(s); requestAnimationFrame(step); }; step();
}
const playBtn = () => { const b = $('#play'), on = !!playing(); if (!b) return; b.innerHTML = icon(on ? 'stop' : 'play'); b.append(h('span', {}, on ? '止める' : active().sel ? '範囲を再生' : '再生')); };

/* ---------- 値 ---------- */
const V = (v, u, d = 0) => Number.isFinite(v) ? `${v.toFixed(d)}${u}` : '—';
const range = s => s.tr && s.sel ? stats(s.tr, ...s.sel) : null;
function point(s) { const t = s.pos?.t; if (t == null || !s.tr) return null; return { t, f: s.pos.f, ...Object.fromEntries(['f0', 'db', 'f1', 'f2', 'f3'].map(k => [k, sample(s.tr, k, t)])) }; }
function reads() { for (const s of shownSlots()) { if (!s.read) continue; const p = point(s), r = range(s); s.read.textContent = !s.x ? '' : r ? `範囲 ${s.sel[0].toFixed(3)}–${s.sel[1].toFixed(3)}秒　長さ ${r.dur.toFixed(3)}秒　平均 F0 ${V(r.f0, 'Hz', 1)}　F1 ${V(r.f1, '')}　F2 ${V(r.f2, '')}　F3 ${V(r.f3, '')}　強さ ${V(r.db, 'dB', 1)}` : p ? `${p.t.toFixed(3)}秒　${p.f == null ? '' : `周波数 ${Math.round(p.f)}Hz　`}F0 ${V(p.f0, 'Hz', 1)}　F1 ${V(p.f1, '')}　F2 ${V(p.f2, '')}　F3 ${V(p.f3, '')}　強さ ${V(p.db, 'dB', 1)}` : '図を押すと、その位置の値を示します。ドラッグで範囲を選びます'; } }
function info() {
  reads(); playBtn(); const box = $('#vals'); if (!box) return; const L = shownSlots().filter(s => s.x), P = L.map(point), R = L.map(range), head = t => h('thead', {}, h('tr', {}, h('th', {}, t), L.map(s => h('th', {}, two ? 'AB'[s.i] : '')))), row = (t, a) => h('tr', {}, h('th', {}, t), a.map(v => h('td', {}, v)));
  const pt = P.some(Boolean) ? h('table', { class: 'mt2' }, head('押した位置'), h('tbody', {}, row('時刻', P.map(p => V(p?.t, '秒', 3))), row('周波数', P.map(p => V(p?.f ?? NaN, 'Hz'))), row('F0', P.map(p => V(p?.f0, 'Hz', 1))), row('F1', P.map(p => V(p?.f1, 'Hz'))), row('F2', P.map(p => V(p?.f2, 'Hz'))), row('F3', P.map(p => V(p?.f3, 'Hz'))), row('強さ', P.map(p => V(p?.db, 'dBFS', 1))))) : h('p', { class: 'hint' }, '図の好きな所を押すと、その位置の値を示します');
  const rg = R.some(Boolean) ? h('table', { class: 'mt2' }, head('選んだ範囲'), h('tbody', {}, row('長さ', R.map(r => V(r?.dur, '秒', 3))), row('F0 の平均', R.map(r => r ? h('span', {}, V(r.f0, 'Hz', 1), Number.isFinite(r.lo) && h('small', {}, `${r.lo.toFixed(0)}〜${r.hi.toFixed(0)}`)) : '—')), row('F1 の平均', R.map(r => V(r?.f1, 'Hz'))), row('F2 の平均', R.map(r => V(r?.f2, 'Hz'))), row('F3 の平均', R.map(r => V(r?.f3, 'Hz'))), row('強さの平均', R.map(r => V(r?.db, 'dBFS', 1))))) : h('p', { class: 'hint' }, '図の上をドラッグすると、範囲の長さと平均を示します');
  box.replaceChildren(pt, h('div', { css: 'height:14px' }), rg, h('div', { class: 'pacts' }, h('button', { class: 'btn sm', type: 'button', disabled: !here(), onclick: addVowel }, '母音の図に加える'))); vowels();
}

/* ---------- 母音の図 ---------- */
/* いまの範囲の平均か、押した位置の値 */
function here(s = active()) { const r = range(s) || point(s); return r && r.f1 > 0 && r.f2 > 0 ? { t0: s.sel?.[0] ?? s.pos.t, t1: s.sel?.[1] ?? s.pos.t, ...Object.fromEntries(['f0', 'f1', 'f2', 'f3'].map(k => [k, fix(r[k], 1)])) } : null; }
export function vowelSet() {
  const g = new Map(); for (const p of S.D.vowels) if (!g.has(p.rec)) g.set(p.rec, S.D.recs.find(r => r.id === p.rec)?.name || p.name || '無題'); const ids = [...g.keys()];
  return { pts: S.D.vowels.map(p => ({ ...p, g: ids.indexOf(p.rec) })), legend: [...g.values()] };
}
export function vowelFigure(pen, W, H, th, colors, live) { const { pts, legend } = vowelSet(); drawVowels(pen, W, H, live ? [...pts, ...live] : pts, { th, colors, legend }); }
let vq = 0;
function vowels() {
  if (vq) return; vq = requestAnimationFrame(() => {
    vq = 0; const box = $('#vow'); if (!box || host.tab() !== 'look') return; const n = vowelSet().legend.length, W = 300, H = 270 + n * 16, pen = new SvgPen(W, H, 'v'), lv = shownSlots().map(s => here(s)).filter(Boolean).map(p => ({ ...p, live: true }));
    vowelFigure(pen, W, H, theme(), isDark() ? GROUP.dark : GROUP.print, lv); $('#vfig').innerHTML = pen.toString('母音の図：縦が F1、横が F2');
  });
}
const nameV = [...VOWELS, ...VOWEL_EXTRA];
const isVowel = s => { const c = [...s.normalize('NFD').replace(/[ˈˌ.|‖\s\[\]\/]/g, '')].find(c => !isMark(c)); return !!c && nameV.some(v => v.s === c); };
function addVowel() {
  const s = active(), p = here(s); if (!p) return; const r = recOf(s), m = (p.t0 + p.t1) / 2, was = r.tiers[2].l[at(r.tiers[2], m)], i = h('input', { class: 'in ipa', maxlength: 20, value: isVowel(was) ? was.trim() : '', spellcheck: 'false', autofocus: true }); wire(i, () => { });
  let ctl; const add = label => { S.commit(d => ({ vowels: [...d.vowels, { id: uid(), label, rec: r.id, name: r.name, ...p }] })); };
  dialog({ title: '母音の図に加える', ready: c => { ctl = c; }, body: [h('p', { class: 'hint' }, `F1 ${V(p.f1, 'Hz')}、F2 ${V(p.f2, 'Hz')}（推定）。記号を押すと、すぐに加えます`), h('div', { class: 'vk' }, nameV.map(v => h('button', { type: 'button', class: 'key ipa', title: v.ja, 'aria-label': `${v.s} ${v.ja}`, onclick: () => { add(v.s); ctl.close(true); } }, v.s))), field('ほかの書き方', i)], acts: [cancel, { label: '加える', cls: 'pri', run: () => add(i.value.trim()) }] }).then(() => setTarget(null));
}
/* 「音」の層で母音の記号が付いた区間を、まとめて加える。端は音の移り変わりなので、中ほどの 60% を平均する */
function addAll() {
  const s = active(), r = recOf(s); if (!s.tr) return; const t = r.tiers[2], e = edges(t, r.dur), L = t.l.flatMap((l, i) => { if (!isVowel(l)) return []; const w = e[i + 1] - e[i], a = e[i] + w * .2, b = e[i + 1] - w * .2, q = stats(s.tr, a, b); if (!(q.f1 > 0 && q.f2 > 0) || S.D.vowels.some(p => p.rec === r.id && Math.abs(p.t0 - a) < .002 && p.label === l.trim())) return []; return [{ id: uid(), label: l.trim().slice(0, 20), rec: r.id, name: r.name, t0: a, t1: b, ...Object.fromEntries(['f0', 'f1', 'f2', 'f3'].map(k => [k, fix(q[k], 1)])) }]; });
  if (!L.length) return toast('「音」の層に、加えられる母音の区間がありません'); S.commit(d => ({ vowels: [...d.vowels, ...L] })); toast(`${L.length}個を加えました`, { act: '元に戻す', run: S.undo });
}
function vowelList() {
  const box = $('#vlist'); if (!box) return; const { pts, legend } = vowelSet();
  box.replaceChildren(...pts.map(p => { const i = h('input', { class: 'tf ipa', value: p.label, 'aria-label': '記号', maxlength: 20, spellcheck: 'false' }); wire(i, v => S.commit(d => ({ vowels: d.vowels.map(q => q.id === p.id ? { ...q, label: v } : q) }), 'v' + p.id)); return h('div', { class: 'vl', 'data-v': p.id }, i, h('span', {}, `F1 ${Math.round(p.f1)}・F2 ${Math.round(p.f2)}`, h('br'), legend[p.g]), h('button', { class: 'ib sm del', type: 'button', 'aria-label': `${p.label || '点'} を消す`, icon: 'trash', onclick: () => S.commit(d => ({ vowels: d.vowels.filter(q => q.id !== p.id) })) })); }), pts.length ? h('div', { class: 'pacts' }, h('button', { class: 'link del', type: 'button', onclick: () => { S.commit({ vowels: [] }); toast('母音の図を空にしました', { act: '元に戻す', run: S.undo }); } }, 'すべて消す')) : h('p', { class: 'hint' }, '母音の部分を選んで加えると、録音ごとに色と形を変えて重ねます'));
}

/* ---------- 右の欄 ---------- */
function setTo(k, v) { set = { ...set, [k]: v }; mem.set('set', set); for (const s of slots) { s.speck = null; if (['floor', 'ceil', 'fceil'].includes(k)) tracks(s); paint(s); } legend(); tools(); }
function numIn(k, label, unit, check = () => true) {
  const i = h('input', { type: 'text', inputmode: 'numeric', value: set[k], 'aria-label': `${label}（${unit}）` }); i.addEventListener('focus', () => i.select()); i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
  i.addEventListener('change', () => { const v = Math.round(+i.value.normalize('NFKC')), [a, b] = LIM[k]; if (v >= a && v <= b && check(v)) { if (v !== set[k]) setTo(k, v); } else toast(k === 'floor' || k === 'ceil' ? `F0 の${label}は${a}〜${b}Hz で、下限を上限より50Hz以上低くしてください` : `${label}は${a}〜${b}${unit}の間で決めてください`, { err: true }); i.value = set[k]; });
  return h('div', { class: 'nf' }, h('label', {}, label), i, h('span', { class: 'u' }, unit));
}
function settings() {
  const cf = (t, ...k) => h('div', { class: 'cf' }, h('span', { class: 'lb' }, t), k);
  return h('div', { class: 'st2' }, cf('F0 を探す範囲', h('div', { class: 'g2' }, numIn('floor', '下限', 'Hz', v => v <= set.ceil - 50), numIn('ceil', '上限', 'Hz', v => v >= set.floor + 50))),
    cf('フォルマントの上限', chips('フォルマントの上限', [[5500, '5,500Hz（高い声）'], [5000, '5,000Hz（低い声）']], () => set.fceil, v => { setTo('fceil', v); panel(); }).el, h('div', { css: 'margin-top:6px' }, numIn('fceil', 'ほかの値', 'Hz'))),
    cf('声紋の分析幅', h('div', { class: 'g2' }, numIn('wide', '広帯域', 'ミリ秒'), numIn('narrow', '狭帯域', 'ミリ秒'))), cf('声紋の見せ方', h('div', { class: 'g2' }, numIn('fmax', '周波数の上端', 'Hz'), numIn('dyn', '濃さの幅', 'dB'))),
    h('div', {}, h('button', { class: 'link', type: 'button', onclick: () => { set = { ...DEF, bw: set.bw }; mem.set('set', set); for (const s of slots) { s.speck = null; tracks(s); } panel(); legend(); redraw(); } }, '初めの値に戻す')));
}
function panel() {
  $('#panel').replaceChildren(h('p', { class: 'est' }, '測定値は、録音から推定したものです。録音の状態や設定で変わります。'),
    section('vals', '値', 'values', h('div', { id: 'vals' }), true),
    section('vow', '母音の図', 'F1–F2', h('div', { id: 'vow' }, h('div', { id: 'vfig' }), h('div', { class: 'pacts', css: 'margin:0 0 10px' }, h('button', { class: 'btn sm', type: 'button', onclick: addAll }, '「音」の母音をまとめて加える')), h('div', { id: 'vlist' })), true),
    section('set', '設定', 'settings', settings(), false), section('recs', '録音の一覧', 'recordings', h('div', { id: 'rlist' }), true));
  info(); vowels(); vowelList(); recs($('#rlist'));
}

/* ---------- 録音の一覧 ---------- */
async function rename(id) { const r = S.D.recs.find(r => r.id === id), i = h('input', { class: 'in tx', value: r.name, maxlength: 100, autofocus: true }); await dialog({ title: '録音の名前', cls: 'confirm', body: field('名前', i), ready: () => i.select(), acts: [cancel, { label: '変える', cls: 'pri', run: () => { const v = i.value.trim(); if (!v) return false; S.setRec(id, () => ({ name: v })); } }] }); }
function del(id) { const r = S.D.recs.find(r => r.id === id); S.commit(d => ({ recs: d.recs.filter(q => q.id !== id) })); toast(`「${r.name}」を消しました`, { act: '元に戻す', run: S.undo }); }
function recs(box) {
  if (!box) return; const L = [...S.D.recs].reverse();
  box.replaceChildren(...L.length ? L.map(r => h('div', { class: 'rl' }, h('button', { class: 'nm', type: 'button', title: '図に出す', onclick: () => { put(active(), r.id); $('dialog[open]')?.close(); if (host.tab() === 'input') host.go('look'); } }, h('b', { class: 'tx' }, r.name), h('small', {}, `${fmtDate(r.at)}　${fmtDur(r.dur)}`)), h('button', { class: 'ib sm', type: 'button', 'aria-label': `${r.name} の名前を変える`, icon: 'pen', onclick: () => rename(r.id) }), h('button', { class: 'ib sm del', type: 'button', 'aria-label': `${r.name} を消す`, icon: 'trash', onclick: () => del(r.id) }))) : [h('p', { class: 'hint' }, 'まだ録音がありません')]);
}
export function recList() { const box = h('div'); recs(box); const f = () => recs(box); lists.add(f); dialog({ title: '録音の一覧', body: box }).then(() => lists.delete(f)); }
const lists = new Set();

/* ---------- 図の上の帯 ---------- */
function tools() {
  const s = active, lay = (k, t) => h('button', { class: 'chip ln', type: 'button', 'data-l': k, 'aria-pressed': String(layers[k]), onclick: () => { layers[k] = !layers[k]; mem.set('layers', layers); tools(); redraw(); legend(); } }, t);
  $('#lbar').replaceChildren(h('button', { class: 'btn sm', type: 'button', id: 'play', title: '再生・止める（Space）', onclick: () => toggle() }),
    h('div', { class: 'chips', role: 'group', 'aria-label': '見る範囲' }, h('button', { class: 'ib sm', type: 'button', 'aria-label': '拡大', title: '拡大（+）', icon: 'in', onclick: () => s().x && zoom(s(), .5) }), h('button', { class: 'ib sm', type: 'button', 'aria-label': '縮小', title: '縮小（-）', icon: 'out', onclick: () => s().x && zoom(s(), 2) }), h('button', { class: 'chip', type: 'button', title: '全体を見る（0）', onclick: () => s().x && fit(s()) }, '全体'), h('button', { class: 'chip', type: 'button', title: '選んだ範囲を画面いっぱいに（F）', onclick: () => toSel(s()) }, '範囲を拡大')),
    chips('声紋の種類', [['wide', '広帯域', '時間の変化を細かく見る'], ['narrow', '狭帯域', '倍音を細かく見る']], () => set.bw, v => setTo('bw', v)).el,
    h('div', { class: 'chips', role: 'group', 'aria-label': '重ねる線' }, lay('f0', 'F0'), lay('db', '強さ'), lay('fm', 'F1〜F3')),
    h('div', { class: 'chips' }, h('button', { class: 'chip', type: 'button', id: 'two', 'aria-pressed': String(two), title: '手本と自分の発音などを、上下に並べて比べる', onclick: () => setTwo(!two) }, '2つ並べる'), two && h('button', { class: 'chip', type: 'button', id: 'link', 'aria-pressed': String(link), title: '2つの図で、1秒の幅を同じにする', onclick: () => { link = !link; mem.set('link', link); tools(); if (link) setView(s(), s().view.t0, s().view.t1); else for (const q of slots) q.x && setView(q, q.view.t0, q.view.t1); } }, '時間の幅をそろえる'),
      host.tab() === 'look' && h('button', { class: 'chip', type: 'button', id: 'tiers', 'aria-pressed': String(mem.get('tiers', false)), onclick: () => { mem.set('tiers', !mem.get('tiers', false)); tools(); redraw(); } }, '書き起こしも見る')));
  playBtn();
}
function legend() { const tr = active().tr; $('#legend').textContent = '測定値は推定です。録音の状態や設定で変わります。' + (layers.db && tr ? `　強さの線：上端 ${dbTop(tr)}dBFS、下端 ${dbTop(tr) - DB}dBFS` : '') + `　フォルマントの上限 ${set.fceil}Hz`; }
async function setTwo(v) {
  two = v; mem.set('two', two); if (!two) { if (cur === 1) pick(slots[0]); } tools();
  if (two && !recOf(slots[1])) { const o = [...S.D.recs].reverse().find(r => r.id !== slots[0].id) || S.D.recs[0]; if (o) await put(slots[1], o.id); }
  frame(); if (two && link && slots[0].x) fit(slots[0]); else for (const s of shownSlots()) if (s.x) setView(s, s.view.t0, s.view.t1); info();
}

/* ---------- 書き起こし ---------- */
/* 区間を選ぶ。その区間を範囲にして、再生と値の表示に使う */
function choose(k, i, focus) {
  const s = active(), r = recOf(s); if (!r) return; const t = r.tiers[k]; i = clamp(i, 0, t.l.length - 1); act = { k, i }; const e = edges(t, r.dur); s.sel = [e[i], e[i + 1]]; s.pos = null; reveal(s, e[i]); if (e[i + 1] > s.view.t1 && e[i + 1] - e[i] < s.view.t1 - s.view.t0) setView(s, e[i] - .1 * (s.view.t1 - s.view.t0), e[i] + .9 * (s.view.t1 - s.view.t0)); label(); paint(s); info(); if (focus) lab.el.focus();
}
function label() {
  if (!lab) return; const r = recOf(active()), t = r?.tiers[act.k]; if (t) act.i = clamp(act.i, 0, t.l.length - 1); const v = t ? t.l[act.i] : ''; lab.el.disabled = !t; if (lab.el.value !== v) lab.el.value = v;
  $$('#lbl [data-k]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.k === act.k))); const e = t && edges(t, r.dur); $('#when').textContent = t ? `${act.i + 1}／${t.l.length}　${e[act.i].toFixed(2)}–${e[act.i + 1].toFixed(2)}秒` : '';
}
function cut() {
  const s = active(), r = recOf(s); if (!r) return; const pts = s.sel || (s.pos ? [s.pos.t] : null); if (!pts) return toast('先に、図の上をドラッグして範囲を選ぶか、位置を押してください');
  const t = r.tiers[act.k], n = pts.reduce((q, x) => addEdge(q, x, r.dur), t); if (n !== t) S.setRec(r.id, q => ({ tiers: q.tiers.map((v, k) => k === act.k ? n : v) })); else if (!s.sel) return toast('そこには、もう境目があります'); choose(act.k, at(n, pts[0] + GAP / 2), !!s.sel && n !== t || s.sel && n === t);
}
function uncut() {
  const s = active(), r = recOf(s); if (!r) return; const t = r.tiers[act.k], x = s.pos?.t ?? s.sel?.[0]; if (x == null || !t.b.length) return toast('消す境目がありません'); let i = 0; t.b.forEach((b, j) => { if (Math.abs(b - x) < Math.abs(t.b[i] - x)) i = j; }); if (Math.abs(timeX(s.g, s.view, t.b[i]) - timeX(s.g, s.view, x)) > 40) return toast('近くに境目がありません。境目の近くか、その右の区間を押してください');
  S.setRec(r.id, q => ({ tiers: q.tiers.map((v, k) => k === act.k ? dropEdge(v, i) : v) })); choose(act.k, i);
}
const move = d => { const r = recOf(active()); if (!r) return; const n = act.i + d; if (n < 0 || n >= r.tiers[act.k].l.length) return toast(d > 0 ? '最後の区間です' : '最初の区間です'); choose(act.k, n, document.activeElement === lab.el); };
const hop = d => { const s = active(), r = recOf(s); if (!r) return; const e = edges(r.tiers[act.k], r.dur), m = (e[act.i] + e[act.i + 1]) / 2, k = clamp(act.k + d, 0, 2); choose(k, at(r.tiers[k], m), document.activeElement === lab.el); };
function writer() {
  const i = h('input', { class: 'tf ipa', id: 'label', 'aria-label': '区間の文字', placeholder: '区間の文字（Enter で次の区間へ）', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
  lab = wire(i, (v, key) => { const s = active(); if (s.id) S.setRec(s.id, r => ({ tiers: r.tiers.map((t, k) => k === act.k ? setLabel(t, act.i, v) : t) }), key && `l${s.id}${act.k}:${act.i}`); });
  const b = (t, title, f, cls = 'btn sm') => h('button', { class: cls, type: 'button', title, onclick: f }, t);
  $('#lbl').append(h('div', { class: 'chips', role: 'group', 'aria-label': '層' }, TIERS.map((t, k) => h('button', { class: 'chip', type: 'button', 'data-k': k, onclick: () => hop(k - act.k) }, t))), h('div', { class: 'row', css: 'gap:4px' }, h('button', { class: 'ib sm', type: 'button', 'aria-label': '前の区間', title: '前の区間（Alt+←）', icon: 'prev', onclick: () => move(-1) }), h('button', { class: 'ib sm', type: 'button', 'aria-label': '次の区間', title: '次の区間（Alt+→）', icon: 'next', onclick: () => move(1) })), i, h('span', { class: 'when mono', id: 'when' }), h('div', { class: 'row', css: 'gap:8px' }, b('区間を作る', '選んだ範囲の両端か、押した位置に境目を入れる（Enter）', cut, 'btn sm pri'), b('境目を消す', '押した位置か、選んだ区間の左の境目を消す（Delete）', uncut)));
}

/* ---------- キーボード ---------- */
export function keydown(e) {
  const k = e.key, ctrl = e.ctrlKey || e.metaKey, s = active(), inLab = e.target === lab?.el, typing = e.target.closest?.('input,textarea,select'), wr = host.tab() === 'write';
  if (wr && e.altKey && !ctrl) { const d = { ArrowLeft: () => move(-1), ArrowRight: () => move(1), ArrowUp: () => hop(-1), ArrowDown: () => hop(1) }[k]; if (d) { d(); return true; } }
  if (inLab && k === 'Enter' && !ctrl) { const r = recOf(s); if (r && act.i < r.tiers[act.k].l.length - 1) move(1); else toast('最後の区間です'); return true; }
  if (inLab && k === 'Escape') { s.box?.focus(); return true; }
  if (typing || e.altKey) return false; const btn = e.target.closest?.('button,summary,[role=tab]');
  if (k === ' ' && !btn) { toggle(); return true; } if (!s.x) return false;
  if ((k === 'ArrowLeft' || k === 'ArrowRight') && !e.target.closest?.('[role=tab],.key')) {
    const d = (k === 'ArrowLeft' ? -1 : 1) * (ctrl ? 20 : 2) * Math.max(.001, (s.view.t1 - s.view.t0) / 1000);
    if (e.shiftKey) { if (s.sel) s.sel = [s.sel[0], clamp(s.sel[1] + d, s.sel[0] + .002, s.dur)]; else { const t = s.pos?.t ?? s.view.t0; s.sel = [Math.max(0, Math.min(t, t + d)), Math.min(s.dur, Math.max(t, t + d))]; s.pos = null; } reveal(s, s.sel[1]); }
    else { const t = clamp((s.pos?.t ?? s.sel?.[0] ?? s.view.t0) + d, 0, s.dur); s.pos = { t, f: s.pos?.f ?? null }; s.sel = null; reveal(s, t); } over(s); info(); return true;
  }
  if (ctrl) return false;
  if (k === 'Escape' && (s.sel || s.pos)) { s.sel = s.pos = null; over(s); info(); return true; }
  if (k === '+' || k === '=' || k === ';') { zoom(s, .5); return true; } if (k === '-') { zoom(s, 2); return true; } if (k === '0') { fit(s); return true; } if (k.toLowerCase() === 'f') { toSel(s); return true; }
  if (wr && !btn) { if (k === 'Enter') { cut(); return true; } if (k === 'Delete' || k === 'Backspace') { uncut(); return true; } }
  return false;
}

/* ---------- 録音 ---------- */
let R = null, wv = []; // R は録音中のもの
const say = (t, bad) => { const m = $('#recmsg'); if (m.textContent !== t) m.textContent = t; m.classList.toggle('bad', !!bad); };
function wave0() { const c = $('#recwave'); if (!R || !c.clientWidth) return; const x = size(c, c.clientWidth, c.clientHeight), W = c.clientWidth, H = c.clientHeight; x.clearRect(0, 0, W, H); x.fillStyle = theme().wave; const n = Math.floor(W / 3), L = wv.slice(-n); L.forEach((v, i) => { const q = Math.max(1, Math.min(1, v * 1.4) * H); x.fillRect(i * 3, (H - q) / 2, 2, q); }); }
export async function toggleRec() {
  if (R === 'wait') return; if (R) return finishRec(); if (!$('#gone').hidden) return; stopPlay(); R = 'wait'; const b = $('#rec'); b.setAttribute('aria-pressed', 'true');
  let clip = 0, loud = 0, last = 0; wv = [];
  try {
    R = await record({ id: uid(), onEnd: () => { toast('マイクが外れました。そこまでの録音を残します', { err: true }); finishRec(); }, onData: (d, t) => {
      let p = 0; for (const v of d) { const a = Math.abs(v); if (a > p) p = a; } wv.push(p); if (p >= .99) clip = t; if (p > .003) loud = t; if (!R || R === 'wait') return;
      if (t - last > .06) { last = t; $('#rectime').textContent = `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; wave0(); }
      if (clip && t - clip < 2) say('音が大きすぎて割れています。マイクから離れてください', true); else if (t - loud > 2) say('音が入っていません。マイクを確かめてください', true); else say(R.warn, R.bad); if (t >= LIMIT) { toast('10分になったので、録音を止めました'); finishRec(); }
    } });
    $('#recbar').hidden = false; $('span', b).textContent = '止める'; $('#rectime').textContent = '0:00.0'; say(last ? R.warn : 'マイクの準備をしています…', last ? R.bad : false); const me = R; setTimeout(() => { if (R === me && !last) say('マイクから音が届きません。止めて、つなぎ直してください', true); }, 5000); if (R.warn) toast(R.warn, { err: true });
  } catch (e) { R = null; b.setAttribute('aria-pressed', 'false'); toast(e.message, { err: true }); }
}
let ending = null;
export function finishRec() {
  if (!R || R === 'wait') return Promise.resolve(); return ending ??= (async () => {
    const r = R; try { const x = await r.stop(); R = null; const d = new Date(r.at); if (x.length < r.fs * .1) { await live.clear(); toast('録音が短すぎます'); return; } await addAudio(`録音 ${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, x, r.fs, r.note, r.at); }
    catch (e) { console.error(e); toast('録音を保存できませんでした。空き容量を確かめてください', { err: true }); }
    finally { R = null; ending = null; $('#recbar').hidden = true; $('#rec').setAttribute('aria-pressed', 'false'); $('#rec span').textContent = '録音'; }
  })();
}
/* 録音の途中で閉じたときの音を、録音として残す */
async function rescue() {
  let L; try { L = await live.all(); } catch { return; } if (!L.length) return; const g = Map.groupBy ? Map.groupBy(L, p => p.id) : L.reduce((m, p) => m.set(p.id, [...m.get(p.id) || [], p]), new Map()), audio = [], add = [];
  for (const [, P] of g) { const n = P.reduce((s, p) => s + p.pcm.length, 0), pcm = new Int16Array(n); let q = 0; for (const p of P) { pcm.set(p.pcm, q); q += p.pcm.length; } if (n < P[0].fs * .1) continue; const id = uid(); audio.push({ id, fs: P[0].fs, pcm }); add.push({ id, name: '途中で閉じた録音 ' + fmtDate(P[0].at).slice(5), at: P[0].at, dur: n / P[0].fs, fs: P[0].fs, note: P[0].note || '', tiers: blank() }); }
  if (!add.length) return live.clear(); await S.addRecs(audio, d => ({ recs: [...d.recs, ...add] })); toast('前に途中で閉じた録音を、残しておきました'); return add[0].id;
}
export function halt() { stopPlay(); for (const s of slots) stopWorkers(s); }

/* ---------- 始まりと、画面の切り替え ---------- */
export function shown(t) { if (!lab) return; if (t === 'input') { stopPlay(); return; } tools(); legend(); for (const s of shownSlots()) { s.speck = null; paint(s); } if (t === 'write') { setTarget(lab); label(); } else vowels(); }
export async function init(o) {
  host = o; writer(); const saved = $('#gone').hidden ? await rescue().catch(e => { console.warn(e); }) : null, ids = mem.get('slots', []), ok = id => S.D.recs.some(r => r.id === id) ? id : null;
  panel(); tools(); let names = '';
  const first = saved || ok(ids[0]) || S.D.recs.at(-1)?.id || null; frame(); if (first) put(slots[0], first); if (two && ok(ids[1])) put(slots[1], ids[1]); if (two && !ok(ids[1])) { two = false; tools(); frame(); }
  const sync = why => {
    for (const s of slots) if (s.id && !recOf(s)) { stopWorkers(s); if (playing()?.key === s) stopPlay(); s.id = s.x = s.loading = null; }
    const now = S.D.recs.map(r => r.id + r.name).join('|'); if (now !== names) { names = now; if (!recOf(slots[0]) && S.D.recs.length) { put(slots[0], S.D.recs.at(-1).id); } if (two && !recOf(slots[1])) { const r = S.D.recs.find(r => r.id !== slots[0].id); if (r) put(slots[1], r.id); } frame(); recs($('#rlist')); for (const f of lists) f(); }
    for (const s of shownSlots()) paint(s); label(); const a = document.activeElement; if (why !== 'commit' || !a?.closest?.('#vlist')) vowelList(); vowels(); legend();
  };
  names = S.D.recs.map(r => r.id + r.name).join('|'); S.onChange(sync); legend(); label();
  matchMedia(`(resolution:${devicePixelRatio}dppx)`).addEventListener?.('change', redraw); document.fonts?.ready.then(redraw); document.fonts?.load('17px "Phonara IPA"', 'ʃ').then(redraw).catch(() => { });
}
