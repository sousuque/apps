/* 作業の中身と、取り消し・やり直し。D は書き換えずに commit で入れ替える（履歴と中身を共有しているため）
   D = { v, text 入力の文章, custom: [{ id, s, name }], recs: [{ id, name, at, dur, fs, note, tiers }], vowels: [{ id, label, rec, name, t0, t1, f0, f1, f2, f3 }] }
   録音の音そのものは、D に入れず store の audio に置く */
import { check } from './model.js';
import * as store from './store.js';
export const EMPTY = { v: 1, text: '', custom: [], recs: [], vowels: [] };
export let D = EMPTY;
const past = [], future = [], heard = new Set(); let last = {}, timer = 0, off = false, busy = Promise.resolve(), dirty = false;
export const onChange = f => heard.add(f);
const tell = why => { for (const f of heard) f(why); };
/* key が同じ変更が続く間（1.2 秒以内）は、1 回の取り消しにまとめる */
export function commit(change, key) {
  const next = { ...D, ...(typeof change === 'function' ? change(D) : change) }, now = Date.now();
  if (!(key && key === last.key && now - last.at < 1200 && past.length && !future.length)) { past.push(D); if (past.length > 300) past.shift(); }
  last = { key, at: now }; future.length = 0; D = next; later(); tell('commit');
}
export const canUndo = () => past.length > 0, canRedo = () => future.length > 0;
const step = (a, b) => { if (!a.length) return false; b.push(D); D = a.pop(); last = {}; later(); tell('undo'); return true; };
export const undo = () => step(past, future), redo = () => step(future, past);
export const setRec = (id, change, key) => commit(d => ({ recs: d.recs.map(r => r.id === id ? { ...r, ...change(r) } : r) }), key);

/* ---------- 保存 ---------- */
let state = () => { };
export const onState = f => { state = f; };
export const stopSaving = () => { off = true; clearTimeout(timer); };
export const startSaving = () => { off = false; };
function later() { if (off) return; dirty = true; state('dirty'); clearTimeout(timer); timer = setTimeout(flush, 300); }
export function flush() {
  clearTimeout(timer); if (!dirty || off) return busy;
  dirty = false; const now = D;
  return busy = busy.then(() => store.saveWork(now)).then(() => state(dirty ? 'dirty' : 'saved'), e => { dirty = true; state('error', e); });
}
/* 録音や読み込みで音が増えたとき。音を先に置き、それから一覧に載せる。途中で閉じても、一覧にあるのに音がない、ということは起きない
   （一覧に載らなかった音は、次に開いたときに片付ける。録音中の音は live に残っているので、そこから戻せる） */
export async function addRecs(audio, change) {
  if (off) throw new Error('このタブでは保存していません');
  await store.putAudio(...[].concat(audio)); commit(change); await flush(); if (!dirty) await store.live.clear();
}
export async function load() {
  const w = check(await store.loadWork()) || EMPTY; D = w; past.length = future.length = 0; dirty = false; tell('load');
  /* 前に消した録音の音を片付ける。取り消しで戻せるように、消したその場では残しておいたもの */
  const keep = new Set(D.recs.map(r => r.id)), gone = (await store.audioIds()).filter(i => !keep.has(i)); if (gone.length) await store.dropAudio(gone);
}
