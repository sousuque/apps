import test from "node:test";
import assert from "node:assert/strict";
import { Core as C, note, clip, audio, makeSf2 } from "./util.mjs";
const eq = assert.deepEqual, near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const ts = c => C.expandClip(c).map(n => n.t);

test("位置と時間の表示", () => {
  assert.equal(C.posText(0, [4, 4]), "1.1.1"); assert.equal(C.posText(1920 + 480 + 120, [4, 4]), "2.2.2");
  assert.equal(C.posText(1440, [6, 8]), "2.1.1"); assert.equal(C.timeText(65.27), "01:05.2");
  near(C.tickToSec(480, 120), .5); near(C.secToTick(.5, 120), 480);
});
test("くり返しは中身を並べ、終わりで切る", () => {
  eq(ts(clip({ len: 1200, loop: 480, notes: [note(0), note(240)] })), [0, 240, 480, 720, 960]);
  const l = C.expandClip(clip({ len: 480, notes: [note(400, 60, 400)] })); assert.equal(l[0].d, 80);
});
test("off より前と、終わりより後ろのノートは鳴らさない", () => {
  eq(ts(clip({ start: 1000, len: 480, off: 240, notes: [note(0), note(240), note(700), note(720)] })), [1000, 1460]);
  eq(ts(clip({ start: 0, len: 960, off: 240, loop: 480, notes: [note(0), note(240)] })), [0, 240, 480, 720]);
});
test("分割しても鳴る音は変わらない", () => {
  for (const o of [{}, { loop: 480 }, { off: 120 }, { loop: 480, off: 120, swing: 60 }]) {
    const c = clip({ start: 960, len: 1920, ...o, notes: [0, 120, 240, 360, 480, 960, 1500].map(t => note(t, 60, 60)) });
    const [a, b] = C.splitClip(c, 960 + 720, 120), x = [...C.expandClip(a), ...C.expandClip(b)].map(n => [n.t, n.d]);
    eq(x, C.expandClip(c).map(n => [n.t, n.d])); assert.equal(a.len + b.len, 1920); assert.notEqual(a.id, b.id);
  }
  assert.equal(C.splitClip(clip(), 0, 120), null); assert.equal(C.splitClip(clip(), 5000, 120), null);
});
test("オーディオの分割と左端の伸縮", () => {
  const [a, b] = C.splitClip(audio({ dur: 4, off: 1, fi: 3, fo: 3 }), 960, 120);
  near(a.dur, 1); near(b.off, 2); near(b.dur, 3); assert.equal(a.fo, 0); assert.equal(b.fi, 0); assert.ok(a.fi <= a.dur && b.fo <= b.dur);
  const c = audio({ start: 960, off: .5, dur: 2 }); C.trimLeft(c, 0, 120); near(c.off, 0); near(c.start, 480); near(c.dur, 2.5);
});
test("左端の伸縮で、ノートの曲の上の位置は変わらない", () => {
  const c = clip({ start: 960, len: 960, notes: [note(0), note(480)] }); C.trimLeft(c, 1200, 120); eq(ts(c), [1440]);
  C.trimLeft(c, 0, 120); assert.equal(c.start, 960); eq(ts(c), [960, 1440]);
});
test("場面に合うテンポ", () => {
  // 96 BPM の 4・8・13・18・24 拍目に場面が変わる
  const beat = 60 / 96, cuts = [4, 8, 13, 18, 24].map(n => n * beat), l = C.fitTempo(cuts, [4, 4]);
  near(l[0].bpm, 96, .05); assert.equal(l[0].on, 5); assert.equal(l[0].bars, 3); assert.ok(l[0].max < .005);
  // 手で付けた目印（±20 ミリ秒のずれ）でも、近くのテンポを見つける
  const rough = cuts.map((t, i) => t + (i % 2 ? .02 : -.02)), r = C.fitTempo(rough, [4, 4]); assert.ok(r.slice(0, 2).some(x => Math.abs(x.bpm - 96) < 1), JSON.stringify(r.map(x => x.bpm)));
  // 1 コマ未満のずれなら切りのよい値にし、乗る数の多い順に、半分以上が乗るものだけを返す
  const snap = C.fitTempo([2.5, 5, 8.1333], [4, 4]); assert.equal(snap[0].bpm, 96); assert.ok(snap.every((x, i) => x.on * 2 >= x.n && (!i || x.on <= snap[i - 1].on)));
  // 範囲の中だけを、2 BPM 以上離して返す
  for (const x of C.fitTempo(rough, [3, 4], { lo: 90, hi: 130 })) assert.ok(x.bpm >= 90 && x.bpm <= 130);
  const b = l.map(x => x.bpm).sort((x, y) => x - y); assert.ok(b.every((x, i) => !i || x - b[i - 1] >= 2)); eq(C.fitTempo([0], [4, 4]), []); eq(C.fitTempo([], [4, 4]), []);
});
test("クオンタイズ", () => {
  const n = [note(10), note(110), note(250)]; assert.equal(C.quantize(n, 120), 3); eq(n.map(x => x.t), [0, 120, 240]);
  const m = [note(20)]; C.quantize(m, 120, .5); assert.equal(m[0].t, 10);
});
test("スイングは 100% で 3 連の位置", () => { assert.equal(C.swingAt(120, 100), 160); assert.equal(C.swingAt(240, 100), 240); assert.equal(C.swingAt(120, 0), 120) });
test("スケール", () => { assert.ok(C.inScale(64, { root: 0, scale: "major" })); assert.ok(!C.inScale(63, { root: 0, scale: "major" })); assert.ok(C.inScale(63, { root: 0, scale: "none" })); assert.ok(C.inScale(66, { root: 2, scale: "major" })) });
test("数値の欄の計算", () => { assert.equal(C.calc("１２０＋10*2"), 140); assert.equal(C.calc("(1+2)/2"), 1.5); assert.equal(C.calc("−6"), -6); assert.equal(C.calc("+24"), 24); assert.equal(C.calc("abc"), null); assert.equal(C.calc("1/0"), null) });
test("フェーダーの位置と dB は行き来できる", () => { for (const d of [-48, -12, 0, 6]) near(C.posDb(C.dbPos(d)), d, 1e-6); assert.equal(C.dbPos(-60), 0); near(C.posDb(1), 6.02, .01) });

test("MIDI を書いて読むと同じ曲になる", () => {
  const T = (o) => ({ vol: 0, pan: 0, inst: { kind: "synth" }, type: "midi", ...o });
  const p = { name: "曲", bpm: 93.5, sig: [6, 8], tracks: [T({ name: "ピアノ", clips: [clip({ start: 480, notes: [note(0, 60, 200, 77), note(0, 64, 200, 1), note(300, 60, 100, 127)] })] }), T({ name: "太鼓", type: "drum", clips: [clip({ loop: 480, notes: [note(0, 36)] })] })] };
  const m = C.parseMidi(C.writeMidi(p, 0, Infinity, () => 5));
  near(m.bpm, 93.5, .01); eq(m.sig, [6, 8]); assert.equal(m.tracks.length, 2); assert.equal(m.tracks[0].name, "ピアノ"); assert.equal(m.tracks[0].prog, 5); assert.equal(m.tracks[1].ch, 9);
  eq(m.tracks[0].notes.map(n => [n.t, n.p, n.d, n.v]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), [[480, 60, 200, 77], [480, 64, 200, 1], [780, 60, 100, 127]]);
  eq(m.tracks[1].notes.map(n => n.t), [0, 480, 960, 1440]);
});
test("MIDI：範囲を切って書く", () => {
  const p = { name: "", bpm: 120, sig: [4, 4], tracks: [{ name: "a", type: "midi", vol: 0, pan: 0, inst: {}, clips: [clip({ notes: [note(0), note(480, 60, 960), note(960)] })] }] };
  eq(C.parseMidi(C.writeMidi(p, 480, 960)).tracks[0].notes.map(n => [n.t, n.d]), [[0, 480]]);
});
test("MIDI：ランニングステータス、長い時間、同じ高さの重なり", () => {
  const b = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 0,
    0, 0x90, 60, 100, 0x60, 60, 0, 0x81, 0x40, 62, 90, 0, 62, 80, 0x60, 62, 0, 0x60, 62, 0, 0, 0xff, 0x2f, 0]; b[21] = b.length - 22;
  eq(C.parseMidi(new Uint8Array(b)).tracks[0].notes.map(n => [n.t, n.p, n.d]), [[0, 60, 480], [1440, 62, 480], [1440, 62, 960]]);
});
test("MIDI ではないファイルは断る", () => assert.throws(() => C.parseMidi(new Uint8Array(40)), /MIDI/));

test("WAV", () => {
  for (const [bits, size] of [[16, 2], [24, 3], [32, 4]]) {
    const b = C.encodeWav([new Float32Array([0, 1, -1, 2]), new Float32Array(4)], 44100, bits), d = new DataView(b);
    assert.equal(b.byteLength, 44 + 8 * size); assert.equal(d.getUint32(40, true), 8 * size); assert.equal(d.getUint16(34, true), bits); assert.equal(d.getUint16(20, true), bits === 32 ? 3 : 1);
  }
  const d = new DataView(C.encodeWav([new Float32Array([1, 2, -2])], 8000, 24)); assert.equal(d.getUint8(46), 0x7f); assert.equal(d.getUint8(49), 0x7f); assert.equal(d.getUint8(52), 0x80);
});
test("ZIP を書いて読むと同じ。壊れていれば断る", () => {
  assert.equal(C.crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const f = [{ name: "project.json", data: new TextEncoder().encode("{\"a\":1}") }, { name: "assets/あ", data: new Uint8Array(1000).map((_, i) => i) }];
  const parts = C.zipParts(f), u = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { u.set(p, o); o += p.length }
  const z = C.unzip(u); eq([...z.keys()], f.map(x => x.name)); eq(z.get("assets/あ"), f[1].data);
  u[45] ^= 1; assert.throws(() => C.unzip(u), /壊れ/); assert.throws(() => C.unzip(new Uint8Array(10)), /壊れ/);
});
test("OGG：ページの区切りと CRC", () => {
  const pk = Array.from({ length: 120 }, (_, i) => ({ data: new Uint8Array(200 + i * 3).fill(i), n: 960 })), u = C.muxOpus(pk, { preSkip: 312, total: 100000 }), d = new DataView(u.buffer);
  let o = 0, n = 0, bytes = 0, last = 0n, flag = 0;
  while (o < u.length) {
    assert.equal(String.fromCharCode(...u.subarray(o, o + 4)), "OggS"); assert.equal(d.getUint32(o + 18, true), n); flag = u[o + 5]; last = d.getBigUint64(o + 6, true);
    const s = u[o + 26], len = u.subarray(o + 27, o + 27 + s).reduce((a, b) => a + b, 0), end = o + 27 + s + len, pg = u.slice(o, end), crc = d.getUint32(o + 22, true); pg.fill(0, 22, 26);
    let c = 0; for (const b of pg) { c ^= b << 24; for (let k = 0; k < 8; k++)c = c & 0x80000000 ? c << 1 ^ 0x04c11db7 : c << 1 } assert.equal(c >>> 0, crc); if (n > 1) bytes += len; o = end; n++
  }
  assert.equal(flag, 4); assert.equal(last, 100312n); assert.equal(bytes, pk.reduce((s, p) => s + p.data.length, 0));
});
test("SoundFont", () => {
  const s = C.parseSf2(makeSf2()); eq(s.presets.map(p => [p.bank, p.prog, p.name]), [[0, 5, "Sine"], [128, 0, "Kit"]]);
  const r = s.regions(s.presets[0]); eq(r.map(x => [x.k0, x.k1, x.root]), [[0, 59, 69], [60, 127, 72]]); assert.equal(r[0].att, 150); assert.equal(r[0].loop, 1); eq([r[0].ls, r[0].le], [100, 900]); near(r[0].r, 1); near(r[0].sus, 1);
  assert.equal(s.regions(s.presets[1])[0].att, 50); const f = s.pcm(0, 100); near(f[25], 20000 / 32768, 1e-3);
  assert.throws(() => C.parseSf2(new Uint8Array(50)), /SoundFont/);
});
test("ひな形はどれもノートを作れる", () => {
  for (const r of C.RHYTHMS) { const n = C.rhythmNotes(r); assert.ok(n.length > 5, r[0]); assert.ok(n.every(x => x.t < 1920 && C.PADNAME[x.p]), r[0]); for (const k in r[1]) assert.equal(r[1][k].length, 16, r[0]) }
  for (const p of C.PROGS) for (let k = 0; k < 12; k++) { const n = C.progNotes(p, k, 1920); assert.ok(n.every(x => x.p > 35 && x.p < 90), p[0] + k); const pc = new Set(n.filter(x => x.t === 0).map(x => x.p % 12)); assert.ok(pc.has((p[1][0][0] + k) % 12), p[0]) }
});
test("打楽器の波形はすべて有限で、大きすぎない", () => { for (const k in C.KITS) for (const p of C.PADS) { const w = C.drumWave(p.p, k, 44100); assert.ok(w.length > 500 && w.every(x => Math.abs(x) <= 1), k + p.name) } });

/* ---- 楽譜との受け渡し ---- */
const N = l => l.map(([k, t, d, p, v = 80]) => [k, t, d, p, v]);
const PART = (id, notes, o = {}) => ({ id, name: id, prog: 0, vol: .8, notes: N(notes), ...o });
const SONG = (parts, o = {}) => ({ name: "曲", bpm: 100, sig: [4, 4], key: 0, len: 3840, info: {}, parts, ...o });
const mk = { inst: g => ({ kind: "synth", g }), name: n => n, track: (x, k, song) => ({ id: "T" + x.id, name: x.name, type: "midi", inst: mk.inst(x.prog), vol: 0, src: { k, id: x.id, name: x.name }, clips: [{ ...clip({ len: song.len }), src: { k, id: x.id }, notes: x.notes.map((n, s) => ({ id: C.uid(), t: n[1], d: n[2], p: n[3], v: n[4], s })) }] }) };
const project = (song, own = true) => { const L = { key: "K", own, base: song }; return { L, P: { name: song.name, bpm: song.bpm, sig: song.sig, key: C.keyOfFifths(song.key), links: [L], tracks: song.parts.map(x => mk.track(x, "K", song)) } }; };
const nn = (P, i = 0, j = 0) => P.tracks[i].clips[j].notes.map(n => [n.t, n.d, n.p, n.v]).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
const A = PART("a", [["1.1", 0, 450, 60], ["2.1", 480, 450, 62], ["3.1", 960, 450, 64], ["3.1", 960, 450, 67], ["4.1", 1920, 900, 65]]), B = PART("b", [["9.1", 0, 1900, 48]]);

test("楽譜：調号とスケール", () => {
  for (const k of [-5, -3, -1, 0, 1, 2, 4, 6]) assert.equal(C.fifthsOf(C.keyOfFifths(k)), k); assert.equal(C.fifthsOf({ root: 9, scale: "minor" }), 0); assert.equal(C.fifthsOf({ root: 2, scale: "dorian" }), 0); assert.equal(C.fifthsOf({ root: 0, scale: "none" }), null); near(C.volDb(.8), 0); near(C.volDb(.4), -12.04, .01);
});
test("楽譜：同じものが戻っても、作品は変わらない", () => {
  const s = SONG([A, B]), { P, L } = project(s), b = JSON.stringify(P.tracks), r = C.mergeScore(P, L, C.clone(s), mk); assert.equal(JSON.stringify(P.tracks), b); eq([r.ch, r.add, r.del, r.parts, r.gone, r.skip, r.kept], [0, 0, 0, 0, 0, 0, []]);
});
test("楽譜：変わった音だけを直し、Melodix で変えた分は残す", () => {
  const s = SONG([A, B]), { P, L } = project(s), c = P.tracks[0].clips[0]; P.tracks[0].inst = { kind: "synth", g: 99 }; P.tracks[0].vol = -7; P.tracks[0].name = "主役";
  c.notes[0].v = 120; c.notes[1].t += 15; c.notes.splice(4, 1); c.notes.push({ id: "own", t: 3000, d: 100, p: 72, v: 90 });
  /* 1 音目を半音上げ、2 音目を 1 拍遅らせて長くし、和音の上を消し、1 音足す */
  const m = SONG([PART("a", [["1.1", 0, 450, 61], ["2.1", 960, 900, 62], ["3.1", 960, 450, 64], ["4.1", 1920, 900, 65], ["5.1", 2880, 450, 69]]), B]), r = C.mergeScore(P, L, m, mk);
  eq(nn(P), [[0, 450, 61, 120], [960, 450, 64, 80], [975, 900, 62, 80], [2880, 450, 69, 80], [3000, 100, 72, 90]]); eq([r.ch, r.add, r.del], [2, 1, 1]); assert.equal(P.tracks[0].inst.g, 99); assert.equal(P.tracks[0].vol, -7); assert.equal(P.tracks[0].name, "主役"); assert.equal(L.base, m);
  /* もう一度直しても、対応は切れない */ const m2 = C.clone(m); m2.parts[0].notes[0][3] = 60; C.mergeScore(P, L, m2, mk); eq(nn(P)[0], [0, 450, 60, 120]);
});
test("楽譜：動かしたり分割したりしたクリップにも届き、長さが付いてくる", () => {
  const s = SONG([A]), { P, L } = project(s), t = P.tracks[0]; t.clips = C.splitClip(t.clips[0], 1920, 100); t.clips[1].start += 1920;
  const m = SONG([PART("a", [...A.notes.slice(0, 4), ["4.1", 1920, 900, 77], ["6.1", 3840, 450, 70]])], { len: 5760 }); C.mergeScore(P, L, m, mk); assert.equal(t.clips[0].len, 1920); assert.equal(t.clips[1].len, 3840);
  eq(t.clips.flatMap(C.expandClip).map(n => [n.t, n.p]), [[0, 60], [480, 62], [960, 64], [960, 67], [3840, 77], [5760, 70]]);
  C.mergeScore(P, L, SONG([PART("a", A.notes.slice(0, 2))], { len: 1920 }), mk); assert.equal(t.clips.length, 1);
});
test("楽譜：パートの追加・削除・並べ替えと、名前・音色・音量", () => {
  const s = SONG([A, B]), { P, L } = project(s); P.tracks[1].clips[0].notes.push({ id: "x", t: 0, d: 10, p: 90, v: 1 }); P.tracks.push({ id: "D", type: "drum", name: "ドラム", inst: { kind: "drum" }, vol: 0, clips: [] });
  const r = C.mergeScore(P, L, SONG([PART("c", [["7.1", 0, 100, 50]]), { ...A, name: "旋律", prog: 40, vol: .4 }]), mk); eq(P.tracks.map(t => t.name), ["c", "旋律", "b", "ドラム"]);
  eq([r.parts, r.gone], [1, 1]); const a = P.tracks.find(t => t.name === "旋律"); assert.equal(a.inst.g, 40); near(a.vol, -12, .1); const b = P.tracks.find(t => t.name === "b"); assert.equal(b.src, undefined); eq(b.clips[0].notes.map(n => n.id), ["x"]);
  const q = project(SONG([A, B])); C.mergeScore(q.P, q.L, SONG([B, A]), mk); eq(q.P.tracks.map(t => t.name), ["b", "a"]);
});
test("楽譜：Melodix で消したトラックは戻らず、変えたテンポも残る", () => {
  const s = SONG([A, B]), { P, L } = project(s); P.tracks.splice(1, 1); P.bpm = 140; const m = SONG([A, PART("b", [["9.1", 0, 1900, 50]])], { bpm: 80, sig: [3, 4], key: 2, name: "新" }), r = C.mergeScore(P, L, m, mk);
  assert.equal(P.tracks.length, 1); assert.equal(r.skip, 1); assert.equal(P.bpm, 140); eq(r.kept, ["テンポ"]); eq(P.sig, [3, 4]); assert.equal(P.name, "新"); eq(P.key, { root: 2, scale: "major" });
  const q = project(SONG([A]), false); q.P.bpm = 100; C.mergeScore(q.P, q.L, SONG([A], { bpm: 80 }), mk); assert.equal(q.P.bpm, 100);
});
test("楽譜：入れ直した同じ音は、位置と高さで見つける", () => { eq(C.pairNotes(N([["1.1", 0, 9, 60], ["2.1", 480, 9, 62]]), N([["8.1", 0, 9, 60], ["2.1", 480, 9, 64]])), [0, 1]); eq(C.pairNotes(N([["", 0, 9, 60], ["", 5, 9, 60]]), N([["", 5, 9, 60]])), [-1, 0]); });
test("作品から楽譜へ：範囲・くり返し・スイング・ドラム", () => {
  const T = (id, o = {}) => ({ id, name: id, type: "midi", inst: null, vol: 0, clips: [], ...o }), c1 = clip({ id: "c1", start: 1920, len: 1920, loop: 480, swing: 100, notes: [note(120, 60, 60)] }), c2 = clip({ id: "c2", start: 0, len: 1920, notes: [note(0, 72, 1900)] });
  const P = { name: "x", bpm: 90, sig: [4, 4], key: { root: 7, scale: "major" }, tracks: [T("a", { clips: [c2, c1] }), T("d", { type: "drum", clips: [clip({ notes: [note(0, 36)] })] }), T("e")] };
  const all = C.scoreOf(P, {}, () => 5); eq(all.parts.map(p => p.id), ["a"]); assert.equal(all.parts[0].prog, 5); eq(all.parts[0].notes.map(n => n[1]), [0, 2040, 2520, 3000, 3480]); assert.equal(all.key, 1); assert.equal(all.len, 3840); eq(all.info, { map: 1, drum: 1, audio: 0 }); near(all.parts[0].vol, .8);
  const one = C.scoreOf(P, { what: "clip", ids: ["c1"] }); eq(one.parts[0].notes.map(n => n[1]), [120, 600, 1080, 1560]); assert.equal(one.len, 1920); eq(C.scoreOf(P, { what: "loop", from: 1920, to: 2880 }).parts[0].notes.map(n => n[1]), [120, 600]);
  P.tracks[0].clips = [c2, ...C.splitClip(c1, 2880, 90)]; eq(C.scoreOf(P, { what: "clip", ids: ["c1"] }).parts[0].notes.length, 4); assert.equal(C.scoreOf(P, { what: "track", ids: ["zz"] }), null); assert.equal(C.scoreOf(P, { what: "track", ids: ["d"] }), null);
});

test("途中のテンポ：秒と位置を行き来できる", () => {
  const m = { bpm: 120, sig: [4, 4], tempos: [{ t: 1920, bpm: 60 }, { t: 3840, bpm: 120, ramp: true }] };
  near(C.secAt(m, 1920), 2); near(C.secAt(m, 2400), 2 + 4 * Math.log(1.25), 1e-9); near(C.bpmAt(m, 0), 120); near(C.bpmAt(m, 1920), 60); near(C.bpmAt(m, 2880), 90); near(C.bpmAt(m, 5000), 120);
  /* 60 → 120 へだんだん：4 拍で 60/60·(1/60)… の積分 = 4·ln2 / (120−60) 分 */
  near(C.secAt(m, 3840), 2 + 4 * Math.LN2 / 60 * 60, 1e-9); near(C.secAt(m, 4800), 2 + 4 * Math.LN2 + 1, 1e-9);
  for (const t of [0, 100, 1919, 1920, 2500, 3839, 3840, 9999]) near(C.tickAt(m, C.secAt(m, t)), t, 1e-6);
  near(C.secAt(120, 480), .5); near(C.secAt({ bpm: 120 }, 480), .5); near(C.tickAt({ bpm: 60, tempos: [] }, 1), 480);
  assert.deepEqual(C.tempoSteps(m, 1900, 2170).map(x => x[0]), [1920, 2040, 2160]);
  /* 初めのテンポだけを変えても、覚えた表を使い回さない */
  m.bpm = 60; near(C.secAt(m, 1920), 4);
});
test("途中のテンポ：オーディオの長さ・分割・左端", () => {
  const p = { bpm: 120, sig: [4, 4], tempos: [{ t: 1920, bpm: 60 }], tracks: [] }, c = audio({ start: 960, dur: 3 });
  near(C.clipLen(c, p), 960 + 960); near(C.clipEnd(c, p), 2880); p.tracks = [{ clips: [c] }]; near(C.songEnd(p), 2880); near(C.compile(p)[0].d, 1920);
  const [a, b] = C.splitClip(c, 2400, p); near(a.dur, 2); near(b.dur, 1); near(b.off, 2); near(C.clipEnd(b, p), 2880);
  const d = C.clone(b); C.trimLeft(d, 1920, p); near(d.off, 1); near(d.dur, 2); near(C.clipEnd(d, p), 2880);
});
test("途中の拍子：小節の数え方・スナップ・拍", () => {
  const p = { bpm: 120, sig: [4, 4], sigs: [{ bar: 2, sig: [3, 4] }, { bar: 4, sig: [7, 8] }] };
  assert.deepEqual([0, 1920, 3840, 5280, 6720, 8400].map(t => C.barOf(p, t).i), [0, 1, 2, 3, 4, 5]);
  assert.equal(C.barNo(p, 4).t, 6720); assert.equal(C.barNo(p, 5).t, 8400); assert.equal(C.posText(5280 + 480 + 120, p), "4.2.2"); assert.equal(C.posTick(p, 4, 2, 2), 5880);
  assert.equal(C.snapAt(p, 4700, "bar"), 5280); assert.equal(C.floorAt(p, 5200, "bar"), 3840); assert.equal(C.snapAt(p, 8300, 960), 8400); assert.equal(C.snapAt(p, 7700, 960), 7680); assert.equal(C.snapAt(p, 777, 0), 777);
  assert.equal(C.barCeil(p, 3841), 3840); assert.equal(C.barCeil(p, 3900), 5280);
  assert.deepEqual(C.beatsIn(p, 3360, 5281), [[3360, false], [3840, true], [4320, false], [4800, false], [5280, true]]); assert.equal(C.beatsIn(p, 6720, 8400).length, 7);
  assert.equal(C.posText(1440, [6, 8]), "2.1.1");
});
test("途中のテンポと拍子：MIDI で往復", () => {
  const p = { name: "x", bpm: 100, sig: [4, 4], sigs: [{ bar: 1, sig: [3, 4] }], tempos: [{ t: 960, bpm: 80 }], tracks: [{ type: "midi", name: "a", vol: 0, pan: 0, inst: null, clips: [clip({ len: 4800, notes: [note(0), note(4000)] })] }] };
  const m = C.parseMidi(C.writeMidi(p).buffer); near(m.bpm, 100, .01); assert.deepEqual(m.sig, [4, 4]); assert.deepEqual(m.sigs, [{ bar: 1, sig: [3, 4] }]); assert.equal(m.tempos.length, 1); assert.equal(m.tempos[0].t, 960); near(m.tempos[0].bpm, 80, .01);
  /* 途中から書き出すと、そこで効いているものが頭に入る */
  const q = C.parseMidi(C.writeMidi(p, 1920, 4800).buffer); near(q.bpm, 80, .01); assert.deepEqual(q.sig, [3, 4]); assert.equal(q.tempos.length + q.sigs.length, 0);
});
test("オートメーション：間の値と、細かく並べた値", () => {
  const L = [[480, 0], [960, -60], [960, -6], [1920, -6]]; assert.equal(C.autoAt("vol", L, 0), 0); assert.equal(C.autoAt("vol", L, 960), -6); assert.equal(C.autoAt("vol", L, 5000), -6);
  /* 音量はフェーダーの位置でまっすぐ */ near(C.dbPos(C.autoAt("vol", L, 720)), C.dbPos(0) / 2, 1e-6); near(C.autoAt("lp", [[0, 200], [100, 20000]], 50), 2000, 1e-6); near(C.autoAt("pan", [[0, -100], [100, 100]], 75), 50);
  const s = C.autoSteps("vol", L, 400, 1000); assert.deepEqual(s[0], [400, 0]); assert.equal(s.at(-1)[0], 1000); assert.ok(s.some(x => x[0] === 960 && x[1] === -60) && s.some(x => x[0] === 960 && x[1] === -6)); assert.ok(s.every((x, i) => !i || x[0] >= s[i - 1][0]));
  assert.deepEqual(C.autoSteps("vol", L, 1000, 1900), [[1000, -6], [1900, -6]]);
});
test("音声の伸縮：長さ・テンポに付いていく・高さが変わらない", () => {
  const c = audio({ off: 1, dur: 2, fi: .5 }); C.setStretch(c, 1.5); assert.deepEqual([c.st, c.off, c.dur, c.fi], [1.5, 1.5, 3, .75]); C.setStretch(c, 1); assert.ok(!("st" in c)); near(c.dur, 2);
  const p = { bpm: 120, sig: [4, 4], tracks: [{ clips: [audio({ dur: 2, sb: 120 })] }] }; assert.equal(C.resync(p), 0); p.bpm = 60; assert.equal(C.resync(p), 1); near(p.tracks[0].clips[0].dur, 4); near(C.clipLen(p.tracks[0].clips[0], p), 1920);
  const sr = 44100, x = Float32Array.from({ length: sr }, (_, i) => Math.sin(2 * Math.PI * 440 * i / sr) * .5);
  for (const R of [.6, 1.7]) { const y = C.stretch([x], sr, R)[0]; near(y.length, sr * R, 2); let z = 0, a = 0; const s = Math.round(y.length * .2), e = Math.round(y.length * .8); for (let i = s; i < e; i++) { if (y[i - 1] < 0 && y[i] >= 0) z++; a = Math.max(a, Math.abs(y[i])); } near(z / ((e - s) / sr), 440, 6); near(a, .5, .06); }
});

/* ---------- 送りとバス ---------- */
const TR = (id, o = {}) => ({ id, name: id, type: "midi", clips: [clip()], vol: 0, mute: false, solo: false, ...o }), BUS = (id, kind, o = {}) => ({ id, name: id, kind, vol: 0, mute: false, solo: false, ...o }), to = (id, o = {}) => ({ to: id, amt: 0, ...o });
/* 開いている道を "a>B a~R" の形で並べる（> が出力、~ が送り） */
const openWays = (p, R = C.routes(p)) => C.nodesOf(p).flatMap(x => [...(R.out(x) ? [x.id + ">" + (x.out || "")] : []), ...(x.sends || []).filter(q => R.send(x, q)).map(q => x.id + "~" + q.to)]).join(" ");
const MIXED = () => ({ tracks: [TR("a", { out: "B", sends: [to("R")] }), TR("b", { out: "B" }), TR("c", { sends: [to("R"), to("Q", { tap: "pre" })] })], buses: [BUS("B", "bus", { sends: [to("Q")] }), BUS("R", "ret"), BUS("Q", "ret")] });
test("バス：何もなければ、開く道は今までのミュートとソロと同じ", () => {
  const p = { tracks: [TR("a"), TR("b", { mute: true }), TR("c")] }; assert.equal(openWays(p), "a> c>"); p.tracks[2].solo = true; assert.equal(openWays(p), "c>"); p.tracks[1].solo = true; assert.equal(openWays(p), "c>"); p.tracks[2].mute = true; assert.equal(openWays(p), "");
});
test("バス：ソロとミュート", () => {
  const p = MIXED(), on = (...ids) => { for (const x of C.nodesOf(p)) x.solo = ids.includes(x.id); return openWays(p); };
  assert.equal(on(), "a>B a~R b>B c> c~R c~Q B> B~Q R> Q>");
  assert.equal(on("a"), "a>B a~R B> B~Q R> Q>"); /* a と、その先だけ */
  assert.equal(on("B"), "a>B a~R b>B B> B~Q R> Q>"); /* まとめたトラックの送りも鳴る */
  assert.equal(on("R"), "a~R c~R R>"); /* かかった音だけ */
  assert.equal(on("Q"), "a>B b>B c~Q B~Q Q>"); /* Q に送る B を鳴らすために、B への道は開く。B の出力は閉じる */
  on(); p.tracks[0].mute = true; assert.equal(openWays(p), "b>B c> c~R c~Q B> B~Q R> Q>"); p.tracks[0].mute = false; p.buses[0].mute = true; assert.equal(openWays(p), "a>B a~R b>B c> c~R c~Q R> Q>");
  assert.deepEqual([...C.heard(p)].sort(), ["Q", "R", "a", "c"]); p.tracks[0].sends[0].amt = -60; assert.deepEqual([...C.heard(p)].sort(), ["Q", "R", "c"]);
});
test("バス：トラック別の書き出しで、どの道もちょうど 1 回だけ入る", () => {
  for (const grouped of [false, true]) for (const f of [() => { }, p => { p.tracks[0].solo = true; }, p => { p.buses[1].solo = true; }, p => { p.tracks[1].mute = true; }, p => { p.buses[1].out = "B"; p.buses[0].sends = []; }, p => { p.buses.push(BUS("T", "bus")); p.buses[0].out = "T"; }]) {
    const p = MIXED(); f(p); const base = C.routes(p), N = C.nodesOf(p);
    /* トラック → マスターまでの通り道を全部並べ、書き出し 1 本ごとの通り道を足したものと比べる */
    const paths = R => { const by = new Map(N.map(x => [x.id, x])), out = [], go = (x, w) => { if (R.out(x)) x.out ? go(by.get(x.out), w + x.id + ">") : out.push(w + x.id + ">"); for (const q of x.sends || []) if (R.send(x, q)) go(by.get(q.to), w + x.id + "~"); }; for (const t of p.tracks) go(t, ""); return out.sort(); };
    const L = C.stemList(p, grouped); assert.deepEqual(L.flatMap(x => paths(C.stemRoutes(p, x.id))).sort(), paths(base), grouped + " " + L.map(x => x.id));
  }
  const p = MIXED(); assert.deepEqual(C.stemList(p, false).map(x => x.id), ["a", "b", "c", "R", "Q"]); assert.deepEqual(C.stemList(p, true).map(x => x.id), ["c", "B", "R", "Q"]);
});
test("バス：輪になるつなぎ方を見分け、ファイルにあれば外す。消すとその先につなぎ直す", () => {
  const p = MIXED(); assert.ok(C.reaches(p, "B", "Q")); assert.ok(!C.reaches(p, "Q", "B")); p.buses[2].out = "B"; assert.ok(C.reaches(p, "Q", "B")); C.tidyBuses(p); assert.ok(!(p.buses[2].out && p.buses[0].sends)); /* どちらか一方だけが残る */
  const q = MIXED(); q.tracks[0].auto = { "s:R": [[0, 0]], "s:zz": [[0, 0]] }; q.tracks[1].out = "R"; q.tracks[2].sends.push(to("B"), to("R"), to("なし")); C.tidyBuses(q); assert.ok(!q.tracks[1].out); assert.equal(q.tracks[2].sends.length, 2); assert.deepEqual(Object.keys(q.tracks[0].auto), ["s:R"]);
  q.buses[0].out = "T"; q.buses.push(BUS("T", "bus")); C.removeBus(q, "B"); assert.equal(q.tracks[0].out, "T"); C.removeBus(q, "R"); assert.ok(!q.tracks[0].sends && !q.tracks[0].auto); C.removeBus(q, "T"); C.removeBus(q, "Q"); assert.ok(!q.buses && !q.tracks[0].out && !q.tracks[2].sends);
  const self = { tracks: [TR("a")], buses: [BUS("B", "bus", { out: "B" }), BUS("R", "ret", { sends: [to("R")] })] }; C.tidyBuses(self); assert.ok(!self.buses[0].out && !self.buses[1].sends);
});

/* ---------- SoundFont の新しい鳴らし方 ---------- */
const { makeFont } = await import("./util.mjs"), SINE = { name: "s", pcm: Int16Array.from({ length: 1000 }, (_, i) => Math.sin(i / 100 * 2 * Math.PI) * 20000), sr: 44100, ls: 100, le: 900, root: 69 };
const font = (inst, preset = [], m = [], pm = []) => C.parseSf2(makeFont({ samples: [SINE], insts: [{ name: "i", zones: [{ g: [...inst, [53, 0]], m }] }], presets: [{ name: "p", prog: 0, bank: 0, zones: [{ g: [...preset, [41, 0]], m: pm }] }] }));
const voice = (f, key = 69, vel = 127, cc) => C.sfVoice(f.zonesOf(f.presets[0])[0], key, vel, cc);
test("SoundFont：初めからあるモジュレーター", () => {
  const f = font([]), v = voice(f), h = voice(f, 69, 64); near(v.att, 0, 1e-9); /* 強さ 64 で −11.9 dB（強さの 2 乗） */ near(10 ** (-h.att / 200), (64 / 127) ** 2, 1e-6);
  near(v.fc, 13500 - 2400 / 128, 1e-6); near(h.fc, 13500 - 1200, 1e-6); assert.equal(v.pan, 0); assert.equal(v.vl.p, 0); near(voice(f, 69, 100, { 1: 127 }).vl.p, 50 * 127 / 128, 1e-6); assert.deepEqual([v.rev, v.cho], [0, 0]); near(voice(f, 69, 100, { 91: 127 }).rev, .2 * 127 / 128, 1e-6); near(voice(f, 69, 100, { 93: 64 }).cho, .1, 1e-6);
});
test("SoundFont：曲線の形", () => {
  const V = (op, v) => C.modValue(op, 60, v); near(V(0x0002, 64), .5); near(V(0x0102, 64), .5); near(V(0x0202, 0), -1); near(V(0x0202, 96), .5); near(V(0x0302, 96), -.5); assert.equal(V(0x0402, 0), 0); assert.equal(V(0x0402, 127), 1); assert.equal(V(0x0802, 0), 0); near(V(0x0802, 127), 1, 1e-9);
  assert.ok(V(0x0402, 64) < .2 && V(0x0802, 64) > .8); /* へこんだ曲線と、ふくらんだ曲線 */ assert.deepEqual([V(0x0c02, 63), V(0x0c02, 64), V(0x0d02, 63), V(0x0e02, 10)], [0, 1, 1, -1]); assert.equal(V(0, 5), 1); near(C.modValue(3, 30, 100), 30 / 128);
});
test("SoundFont：ファイルのモジュレーターが、初めのものを上書きし、音色の層では足される", () => {
  /* 強さ → 音量を 0 にし、強さ → フィルターを −1200 にする */
  const f = font([], [], [[0x0502, 48, 0], [0x0102, 8, -1200]]); near(voice(f, 69, 1).att, 0, 1e-9); near(voice(f, 69, 64).fc, 13500 - 600, 1e-6);
  const g = font([], [], [[0x0102, 8, -1200]], [[0x0102, 8, -1200], [0x0003, 51, 12]]); near(voice(g, 69, 64).fc, 13500 - 1200, 1e-6); near(voice(g, 64, 100).cents, -500 + 12 * 64 / 128 * 100, 1e-6); /* 鍵盤の高さ → 半音 */
  /* 元が「なし」のものは、いつも効く。絶対値と、量の元 */ const h = font([], [], [[0, 52, 30], [0x0202, 5, 100, 0, 2], [0x0002, 6, 100, 0x81]]); near(voice(h).cents, 30); near(voice(h, 69, 32).ml.p, 50, 1e-6); near(voice(h, 69, 64, { 1: 64 }).vl.p, 100 * .5 * .5 + 50 * .5, 1e-6);
});
test("SoundFont：層の足し算、0.4 倍の減衰、鍵盤で変わる長さ、24bit", () => {
  const f = font([[48, 100], [43, [0, 80]], [35, 0], [39, 100], [37, 200], [17, -250], [16, 300], [15, 50]], [[48, 50], [17, 100], [16, 100], [51, 1]]), v = voice(f, 48);
  near(v.att, 60); near(v.pan, -.3); near(v.rev, .4); near(v.cho, .05); near(v.env.s, 200); near(v.env.h, 2 ** (1200 / 1200), 1e-9); near(v.cents, -2100 + 100); assert.deepEqual(f.presets[0].wet, { rev: true, cho: true }); assert.deepEqual(font([]).presets[0].wet, { rev: false, cho: false });
  const z = C.parseSf2(makeFont({ samples: [{ ...SINE, lo: new Uint8Array(1000).fill(128) }], insts: [{ name: "i", zones: [{ g: [[53, 0]] }] }], presets: [{ name: "p", prog: 0, bank: 0, zones: [{ g: [[41, 0]] }] }] })); near(z.pcm(0, 1, true)[0], 128 / 8388608, 1e-12); assert.equal(z.pcm(0, 1)[0], 0);
});
test("SoundFont：全体の設定とモジュレーター、離すとくり返しを抜ける種類", () => {
  const f = C.parseSf2(makeFont({ samples: [SINE], insts: [{ name: "i", zones: [{ g: [[38, 0], [54, 3]], m: [[0x0502, 48, 0], [0x0002, 5, 10]] }, { g: [[43, [0, 60]], [53, 0]] }, { g: [[43, [61, 127]], [53, 0]], m: [[0x0002, 5, 90]] }] }], presets: [{ name: "p", prog: 0, bank: 0, zones: [{ g: [[41, 0]] }] }] })), L = f.zonesOf(f.presets[0]);
  assert.equal(L.length, 2); assert.equal(L[0].loop, 3); near(C.sfVoice(L[0], 60, 64).ml.p, 5); near(C.sfVoice(L[1], 70, 64).ml.p, 45); near(C.sfVoice(L[1], 70, 1).att, 0);
});
test("SoundFont：壊れたファイルは、理由のある失敗になる", () => {
  const ok = makeSf2(), bad = f => { const u = ok.slice(); f(u, new DataView(u.buffer)); return u; }, at = id => { for (let i = 0; i < ok.length; i++) if (String.fromCharCode(...ok.subarray(i, i + 4)) === id) return i + 8; };
  assert.throws(() => C.parseSf2(new Uint8Array(4)), /ではありません/); assert.throws(() => C.parseSf2(ok.slice(0, 200)), /足りません/);
  assert.throws(() => C.parseSf2(bad((u, d) => { for (let i = at("pbag"); i < at("pbag") + 12; i += 2) d.setUint16(i, 60000, true); })), /[ぁ-ん]/);
  for (let k = 0; k < 300; k++) { /* どこを壊しても、止まらず、知らない種類の失敗にもならない */ const u = ok.slice(), base = at("phdr") - 20; for (let i = 0; i < 4; i++) u[base + (k * 7919 + i * 104729) % (u.length - base)] = (k * 31 + i * 97) & 255; try { const f = C.parseSf2(u); for (const p of f.presets) { for (const r of f.zonesOf(p)) C.sfVoice(r, 60, 100); f.regions(p); } } catch (e) { assert.ok(/SoundFont|RangeError|Offset/.test(e.message + e.name), String(e)); } }
  assert.equal(C.oggRate(new Uint8Array([79, 103, 103, 83, ...new Array(22).fill(0), 1, 30, 1, ...new TextEncoder().encode("vorbis"), 0, 0, 0, 0, 1, 0x80, 0xbb, 0, 0, ...new Array(20).fill(0)])), 48000);
});

/* ---------- 音程補正 ---------- */
/* 声に近い音：倍音 12 個に、母音のような山を付ける。f(秒) が高さ（半音の番号） */
const SRP = 44100, voiceOf = (sec, f, { amp = () => .3, sr = SRP, harm = 12 } = {}) => { const x = new Float32Array(Math.round(sec * sr)); let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / sr, m = f(t); if (m === null) continue; const h = 440 * 2 ** ((m - 69) / 12); ph += 2 * Math.PI * h / sr; let s = 0; for (let k = 1; k <= harm; k++) if (h * k < sr * .45) s += Math.sin(ph * k + k) / k * (1 + 2 * Math.exp(-(((h * k - 800) / 300) ** 2))); x[i] = s * amp(t) * .4; } return x; };
const steps = (L, d = .5) => t => L[Math.floor(t / d)] ?? null, fade = d => t => .3 * Math.min(1, (t % d) / .02, (d - t % d) / .02);
test("音程：ずれた歌の高さを、ノートごとに見つける", () => {
  const want = [60.3, 61.8, 64.2, 57.1, 72.45], r = C.pitchTrack(voiceOf(2.5, steps(want)), SRP); assert.equal(r.notes.length, 5, JSON.stringify(r.notes.map(n => [n.a, n.b, n.p]))); r.notes.forEach((n, i) => { near(n.p, want[i], .03); near(n.a, i * .5, .04); near(n.b, i * .5 + .5, .04); assert.equal(n.t, n.p); assert.ok(Math.abs(n.c.length - (n.b - n.a) * 100) <= 1); }); assert.ok(r.bad < .1, r.bad);
});
test("音程：低い声・高い声・48kHz、ゆれでは分けない、同じ高さの弾き直しは分ける", () => {
  for (const [m, sr] of [[38, 44100], [45, 48000], [81, 44100], [88, 48000]]) { const r = C.pitchTrack(voiceOf(.6, () => m + .2, { sr }), sr); assert.equal(r.notes.length, 1, m); near(r.notes[0].p, m + .2, .03); }
  const v = C.pitchTrack(voiceOf(1.5, t => 64.1 + .9 * Math.sin(2 * Math.PI * 5.5 * t)), SRP); assert.equal(v.notes.length, 1, JSON.stringify(v.notes.map(n => [n.a, n.b, n.p]))); near(v.notes[0].p, 64.1, .1); assert.ok(Math.max(...v.notes[0].c) > 60 && Math.min(...v.notes[0].c) < -60);
  const same = C.pitchTrack(voiceOf(1.5, () => 62, { amp: fade(.5) }), SRP); assert.equal(same.notes.length, 3, JSON.stringify(same.notes.map(n => [n.a, n.b, n.p])));
});
test("音程：向かない素材を見分ける", () => {
  let s = 1; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2147483648 - 1; }, noise = Float32Array.from({ length: SRP }, () => rnd() * .3); assert.ok(C.pitchTrack(noise, SRP).bad > .7);
  const add = (...L) => { const o = new Float32Array(L[0].length); for (const x of L) x.forEach((v, i) => { o[i] += v / L.length; }); return o; };
  for (const ch of [[60, 64, 67], [57, 60, 64], [55, 62], [60, 64, 67, 71]]) assert.ok(C.pitchTrack(add(...ch.map(m => voiceOf(1, () => m))), SRP).bad > .5, ch.join());
  assert.deepEqual(C.pitchTrack(new Float32Array(SRP), SRP), { notes: [], bad: 1 }); assert.deepEqual(C.pitchTrack(new Float32Array(100), SRP).notes, []);
});
const fixed = (x, notes, keep = true, sr = SRP) => { const y = x.slice(); for (const g of C.repitch([x], sr, notes, keep)) y.set(g.d[0], g.at); return y; }, rmsOf = (x, a, b) => { let s = 0; for (let i = Math.round(a * SRP); i < b * SRP; i++) s += x[i] * x[i]; return Math.sqrt(s / ((b - a) * SRP)); };
test("音程：直すと、ねらった高さになる", () => {
  const x = voiceOf(1.5, steps([60.4, 62.35, 63.7])), n = C.pitchTrack(x, SRP).notes; assert.equal(n.length, 3);
  for (const keep of [true, false]) for (const d of [0, 2, -3, 5]) { const y = fixed(x, n.map(q => ({ ...q, t: Math.round(q.p) + d })), keep), r = C.pitchTrack(y, SRP).notes; assert.equal(r.length, 3, `${keep} ${d} ${JSON.stringify(r.map(q => [q.a, q.b, q.p]))}`); r.forEach((q, i) => near(q.p, Math.round(n[i].p) + d, .04)); for (const [a, b] of [[.1, .4], [.6, .9], [1.1, 1.4]]) { const k = 20 * Math.log10(rmsOf(y, a, b) / rmsOf(x, a, b)); assert.ok(Math.abs(k) < 3, `${keep} ${d} ${k}`); } }
});
test("音程：触っていないところは、1 標本も変えない", () => {
  const x = voiceOf(2, t => (t > .9 && t < 1.1 ? null : t < 1 ? 60.4 : 65.3)), n = C.pitchTrack(x, SRP).notes; assert.equal(n.length, 2); assert.deepEqual(C.repitch([x], SRP, n, true), []);
  const y = fixed(x, [{ ...n[0], t: 60 }, n[1]]); let first = -1, last = 0; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) { if (first < 0) first = i; last = i; } assert.ok(first / SRP < .05 && last / SRP < .93, [first / SRP, last / SRP].join());
  /* ほんの少しだけ動かすと、音もほとんど変わらない（切って重ね直すだけでは崩れない） */ const z = fixed(x, [{ ...n[0], k: 101 }, n[1]]); let e = 0, s = 0; for (let i = 4410; i < 35000; i++) { e += (z[i] - x[i]) ** 2; s += x[i] ** 2; } assert.ok(e / s < .02, e / s);
});
test("音程：ゆれを残す・減らす、つながった音は途切れない", () => {
  const f = t => 64.3 + .5 * Math.sin(2 * Math.PI * 5 * t), x = voiceOf(1.2, f), n = C.pitchTrack(x, SRP).notes[0], w = y => { const c = C.pitchTrack(y, SRP).notes[0].c.slice(10, -10); return Math.max(...c) - Math.min(...c); }; near(w(x), 100, 12); near(w(fixed(x, [{ ...n, t: 64 }])), 100, 15); assert.ok(w(fixed(x, [{ ...n, t: 64, k: 0 }])) < 18); near(w(fixed(x, [{ ...n, k: 50 }])), 50, 15);
  const y = voiceOf(1, steps([60.4, 62.3])), m = C.pitchTrack(y, SRP).notes, q = fixed(y, [{ ...m[0], t: 60 }, { ...m[1], t: 62 }]); for (let t = .05; t < .93; t += .01) assert.ok(rmsOf(q, t, t + .02) > .5 * rmsOf(y, t, t + .02), t);
});
test("音程：検出の直し（分ける・つなぐ・1 オクターブ）", () => {
  const q = { id: "a", a: 1, b: 2, p: 60, t: 61, k: 100, c: Array.from({ length: 100 }, (_, i) => (i < 50 ? -50 : 50)) }, [l, r] = C.pcSplit(q, 1.5); near(l.p, 59.5); near(r.p, 60.5); near(l.t, 60.5); near(r.t, 61.5); assert.equal(l.b, 1.5); assert.equal(r.a, 1.5); assert.ok(l.c.every(v => v === 0)); assert.notEqual(l.id, r.id); assert.equal(C.pcSplit(q, 1.01), null);
  const j = C.pcJoin({ ...l, t: l.p }, { ...r, t: r.p }); near(j.p, 60, .01); assert.equal(j.c.length, 100); near(j.t, j.p); assert.equal(j.b, 2);
  /* 1 オクターブ低く検出したものを直すと、周期の取り方が変わって正しく動く */ const x = voiceOf(1, () => 60), n = C.pitchTrack(x, SRP).notes[0], low = { ...n, p: n.p - 12, t: n.p - 12 }, up = { ...low, p: low.p + 12, t: 62 }; near(C.pitchTrack(fixed(x, [up]), SRP).notes[0].p, 62, .04);
});
test("音程：フレーズごとに別々に作っても、まとめて作ったのと同じ", () => {
  const x = voiceOf(2.2, t => (t > .95 && t < 1.15 ? null : t < .5 ? 60.4 : t < 1 ? 62.3 : 65.3)), n = C.pitchTrack(x, SRP).notes, m = n.map(q => ({ ...q, t: Math.round(q.p) })), g = C.pcRuns(m); assert.equal(n.length, 3); assert.deepEqual(g.map(r => r.length), [2, 1]); assert.deepEqual(C.pcRuns(n), []); assert.deepEqual(C.pcRuns([m[0], n[1], n[2]]).map(r => r.length), [2]);
  assert.deepEqual(g.flatMap(r => C.repitch([x], SRP, r, true)), C.repitch([x], SRP, m, true));
});
test("音程：伸縮と一緒に使える", () => {
  const x = voiceOf(1, () => 60.4), n = C.pitchTrack(x, SRP).notes, y = C.stretch([fixed(x, n.map(q => ({ ...q, t: 60 })))], SRP, 1.5)[0], r = C.pitchTrack(y, SRP).notes; near(y.length, SRP * 1.5, 2); near(r[0].p, 60, .05); near(r[0].b, 1.5, .06);
});

test("作品から楽譜へ：途中のテンポと拍子を、送る範囲に合わせて渡す", () => {
  const p = { name: "x", bpm: 120, sig: [4, 4], key: { root: 0, scale: "major" }, sigs: [{ bar: 2, sig: [3, 4] }, { bar: 9, sig: [4, 4] }], tempos: [{ t: 1920, bpm: 90 }, { t: 5760, bpm: 150, ramp: true }], tracks: [{ id: "a", name: "a", type: "midi", inst: null, vol: 0, clips: [clip({ len: 3840 + 1440 * 3, notes: [note(0), note(2000), note(4000), note(7000)] })] }] };
  const all = C.scoreOf(p); eq(all.tempos, p.tempos); eq(all.sigs, [{ bar: 2, sig: [3, 4] }]); eq(all.sig, [4, 4]); assert.equal(all.info.map, 1);
  /* 途中から送ると、そこを 0 にする。だんだん変わる途中で切れたら、そこまでの分にする */ const part = C.scoreOf(p, { what: "loop", from: 1920, to: 3840 }); eq(part.sig, [4, 4]); assert.equal(part.bpm, 90); eq(part.tempos, [{ t: 1920, bpm: 120, ramp: true }]); assert.ok(!part.sigs);
  const mid = C.scoreOf(p, { what: "loop", from: 2400, to: 8160 }); assert.equal(mid.info.sig, 1); assert.ok(!mid.sigs); near(mid.bpm, 97.5, .01); const late = C.scoreOf(p, { what: "loop", from: 3840, to: 8160 }); eq(late.sig, [3, 4]); assert.ok(!late.sigs && !late.info.sig);
  const { tempos, sigs, ...q } = p; const none = C.scoreOf(q); assert.ok(!("tempos" in none) && !("sigs" in none));
});
