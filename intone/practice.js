/* くせ診断とロングトーンの計算。画面に触れないので、テストからも同じものを読む。
   push には、pitch.js が 20ms ごとに送る結果を渡す:
   { state, f: 落ち着いた値, held, raw: その回だけの値, c: 確かさ, loud: 無視する大きさを超えたか, lv: 大きさ（dB）, at: 音の時計の時刻 } */
import { HOP, SURE, cents, drift, freqOf, measure, median, quantile, sd, toConcert, toWritten } from './engine.js';

const sure = r => r.loud && r.raw > 0 && r.c >= SURE;
const times = s => Math.round(s / HOP);

/* ---------- くせ診断 ----------
   指定の音を低いほうから 1 つずつ測る。from・to は記譜音 */
const WIDE = 70;           // 指定の音から何セント以内を、その音とみなすか
const RISE = times(.3);    // 音の始まりから使わない長さ（仮）
const NEED = times(1.5);   // 1 音に使う長さ（仮）
const GAP = times(.1);     // これより長く途切れたら、吹き直したとみなす
export class Survey {
  constructor(ins, a4, from, to) {
    Object.assign(this, { ins, a4, i: 0, list: Array.from({ length: to - from + 1 }, (_, k) => ({ m: from + k })) });
    this.begin();
  }
  get now() { return this.list[this.i]; }
  get done() { return this.list.filter(n => n.n); }
  /* prev は、いま測り終えた音の高さ。のばしたままの音を、次の音として数えないために使う */
  begin(prev = 0) { this.got = []; this.prev = prev; this.away = 0; this.pause(); }
  /* 音が途切れたのと同じにする。たまった分は残す */
  pause() { this.fresh = 0; this.miss = GAP; }
  back() { if (this.i) { this.i--; this.list[this.i] = { m: this.now.m }; } this.begin(); }
  skip() { if (this.now) this.i++; this.begin(); }
  /* 戻り値の hint: quiet 音がない / seek 決まらない / ok その音 / hold 前の音のまま / other 別の音（step は半音の差） / next 測り終えた */
  push(r) {
    const n = this.now;
    if (!n) return { hint: 'end', prog: 0 };
    const want = toConcert(n.m, this.ins), d = sure(r) ? cents(r.raw, freqOf(want, this.a4)) : NaN, tell = (hint, o) => ({ hint, prog: this.got.length / NEED, ...o });
    if (this.prev && d === d) {
      this.away = Math.abs(cents(r.raw, this.prev)) < 30 ? 0 : this.away + 1;
      if (this.away < 3) return tell('hold');
      this.prev = 0;
    }
    if (Math.abs(d) <= WIDE) {
      this.miss = 0;
      if (++this.fresh > RISE) this.got.push(d);
      if (this.got.length < NEED) return tell('ok');
      const c = median(this.got);
      Object.assign(n, { c, lo: quantile(this.got, .25), hi: quantile(this.got, .75), n: this.got.length });
      this.i++; this.begin(freqOf(want, this.a4, c));
      return { hint: 'next', prog: 0, end: !this.now };
    }
    if (++this.miss >= GAP) { this.fresh = 0; this.prev = 0; }
    if (r.state !== 'on') return tell(r.loud ? 'seek' : 'quiet');
    const m = measure(r.f, this.a4).m;
    return m === want ? tell('ok') : tell('other', { step: m - want, m: toWritten(m, this.ins) });
  }
}
/* 全体のずれ（中央値）と、それを除いた音ごとのくせ（h）に分ける */
export function summary(notes) {
  const all = median(notes.map(n => n.c)), list = notes.map(n => ({ ...n, h: n.c - all })), by = [...list].sort((a, b) => b.h - a.h);
  return { all, list, high: by.filter(n => n.h >= .5).slice(0, 3), low: by.filter(n => n.h <= -.5).reverse().slice(0, 3) };
}

/* ---------- ロングトーン ----------
   音が出たら自動で始め、途切れるか別の音に移ったら終える */
const HEAD = times(.3), TAIL = times(.2); // 集計から除く、始まりと終わり
export const LONGEST = 60, SHORTEST = 2;  // 秒。SHORTEST は、始まりと終わりを除いた長さ
export class LongTone {
  constructor(ins, a4) { Object.assign(this, { ins, a4, rec: null, block: 0 }); }
  /* 測っている間は { rec }、終わったら { end: 結果 } か { short: true }、待っている間は null */
  push(r) {
    const ok = sure(r);
    if (!this.rec) {
      if (this.block) { this.block = ok ? times(.2) : this.block - 1; return null; } // 60 秒で切ったあとは、いったん音がやむまで待つ
      if (!ok || r.state !== 'on' || r.held) return null;
      const m = measure(r.f, this.a4).m;
      this.rec = { m: toWritten(m, this.ins), f: freqOf(m, this.a4), t0: r.at, c: [], l: [], last: 0, far: 0, near: [] };
    }
    const R = this.rec, i = Math.round((r.at - R.t0) / HOP);
    while (R.c.length < i) { R.c.push(NaN); R.l.push(NaN); } // 計算を飛ばした回
    const d = ok ? cents(r.raw, R.f) : NaN, far = R.near.length > 4 && Math.abs(d - median(R.near)) > 80;
    if (d === d && !far) { R.c.push(d); R.l.push(r.lv); R.last = R.c.length; R.far = 0; R.near.push(d); if (R.near.length > 25) R.near.shift(); }
    else { R.c.push(NaN); R.l.push(NaN); R.far = far ? R.far + 1 : 0; }
    if (R.far >= times(.2) || R.c.length - R.last >= times(.5)) return this.finish();
    if (R.c.length * HOP >= LONGEST) { this.block = times(.2); return this.finish(); }
    return { rec: R };
  }
  finish() {
    const R = this.rec; this.rec = null;
    if (!R) return null;
    const c = R.c.slice(0, R.last), l = R.l.slice(0, R.last), use = [];
    for (let i = HEAD; i < c.length - TAIL; i++) if (c[i] === c[i]) use.push(i);
    if (use.length * HOP < SHORTEST) return { short: true };
    const mid = median(use.map(i => c[i])), near = use.map(i => c[i]).filter(v => Math.abs(v - mid) <= 50);
    return { end: { m: R.m, dur: c.length * HOP, mean: near.reduce((s, v) => s + v, 0) / near.length, sp: sd(near), sv: sd(use.map(i => l[i])), drift: drift(near), tr: thin(c, l) } };
  }
}
/* 記録に残す線。50ms ごとの平均を 10 倍した整数にする。値のない所は null */
const DT = .05;
function thin(c, l) {
  const k = DT / HOP, one = x => Array.from({ length: Math.ceil(x.length / k) }, (_, j) => { const v = x.slice(Math.floor(j * k), Math.ceil((j + 1) * k)).filter(v => v === v); return v.length ? Math.round(v.reduce((s, a) => s + a, 0) / v.length * 10) : null; });
  return { dt: DT, c: one(c), l: one(l) };
}
/* 描くときの形 { dt, c, l }（値のない所は NaN）に戻す */
export const line = tr => ({ dt: tr.dt, c: tr.c.map(v => v === null ? NaN : v / 10), l: tr.l.map(v => v === null ? NaN : v / 10) });
