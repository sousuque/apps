// 録音した楽器の音を、楽器ごとのファイル（sounds/*.bin）に切り出す。アプリを動かすのには要らない（音源を作り直すときだけ使う）
//   node tools/make-sounds.mjs (素材のフォルダ)        切り出す
//   node tools/make-sounds.mjs --level                 切り出したあと、楽器ごとの大きさをそろえる（ヘッドレスの Chrome を使う）
// 素材のフォルダに置くもの:
//   MuseScore_General.sf3                              https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/（MIT）
//   piano-velocity4・piano-velocity8・piano-velocity12 npm の @audio-samples/… 1.0.5 の audio フォルダ（Salamander Grand Piano。CC BY 3.0）
//
// 形式: "SNSD"、見出しの長さ（u32、リトルエンディアン）、見出し（JSON）、Ogg Vorbis の並び
//   見出し { g 全体の大きさ, s: [[始まり, 長さ, 標本化周波数, くり返しの始まりと終わり（標本の番号。くり返さないなら 0, 0）]…], z: [鳴らし方…] }
//   鳴らし方 { s 標本の番号, k [低い, 高い], v [弱い, 強い]（0〜127）, r 元の高さ（半音、小数）, db 大きさ, a 立ち上がり, h 保つ, d 減衰, u 伸ばす間の大きさ（0〜1）, e 余韻（秒。100 dB 下がる時間）,
//             f ローパス（セント）, fv 弱いときに閉じる量, q 山の高さ（dB）, fe・fa・fd・fu ローパスの動き（量・立ち上がり・減衰・伸ばす間）, av 弱いときに立ち上がりを遅くする量, sc 1 半音あたりのセント, cut 終わりを消していく }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../sounds/', import.meta.url));
/* 名前: [バンク, 音色の番号, いちばん低い音, いちばん高い音]。楽器の音域に、移調して再生するぶん（1 オクターブ）の余りを付ける */
const SETS = {
  epiano: [0, 4, 21, 108], organ: [0, 19, 24, 108], harpsi: [0, 6, 21, 101], celesta: [0, 8, 48, 108], accordion: [0, 21, 29, 105], choir: [0, 52, 28, 96],
  picc: [0, 72, 62, 120], flute: [0, 73, 47, 110], oboe: [0, 68, 46, 103], eh: [0, 69, 40, 93], clarinet: [0, 71, 22, 106], bassoon: [0, 70, 22, 87], ssax: [0, 64, 44, 100], asax: [0, 65, 37, 93], tsax: [0, 66, 32, 88], bsax: [0, 67, 24, 81], recorder: [0, 74, 60, 110],
  horn: [0, 60, 22, 89], trumpet: [0, 56, 40, 98], trombone: [0, 57, 28, 89], tuba: [0, 58, 14, 89],
  violin: [0, 40, 43, 115], viola: [0, 41, 36, 103], cello: [0, 42, 24, 95], cbass: [0, 43, 16, 79],
  guitar: [0, 24, 23, 100], eguitar: [0, 27, 23, 100], ebass: [0, 33, 11, 79], ukulele: [8, 24, 48, 93], harp: [0, 46, 11, 115],
  glock: [0, 9, 67, 120], xylo: [0, 13, 53, 120], vibes: [0, 11, 41, 101], marimba: [0, 12, 24, 108], timpani: [0, 47, 24, 72], drums: [128, 0, 0, 127],
};
const DRUM_KEYS = [36, 37, 38, 39, 42, 43, 44, 46, 47, 49, 50, 51, 56];

/* ---------- SoundFont を読む ---------- */
function readSF(file) {
  const b = fs.readFileSync(file), T = {};
  const walk = (o, e) => { while (o + 8 <= e) { const id = b.toString('latin1', o, o + 4), n = b.readUInt32LE(o + 4); if (id === 'LIST') walk(o + 12, o + 8 + n); else T[id] = b.subarray(o + 8, o + 8 + n); o += 8 + n + (n & 1); } };
  walk(12, b.length);
  const rec = (k, n, fn) => Array.from({ length: Math.floor(T[k].length / n) }, (_, i) => fn(T[k].subarray(i * n, i * n + n)));
  const ph = rec('phdr', 38, x => ({ p: x.readUInt16LE(20), b: x.readUInt16LE(22), bag: x.readUInt16LE(24) })), inst = rec('inst', 22, x => ({ bag: x.readUInt16LE(20) }));
  const sh = rec('shdr', 46, x => ({ s: x.readUInt32LE(20), e: x.readUInt32LE(24), ls: x.readUInt32LE(28), le: x.readUInt32LE(32), sr: x.readUInt32LE(36), key: x[40], cor: x.readInt8(41), type: x.readUInt16LE(44) }));
  const bag = k => rec(k, 4, x => [x.readUInt16LE(0), x.readUInt16LE(2)]), gen = k => rec(k, 4, x => [x.readUInt16LE(0), x.readInt16LE(2), x[2], x[3]]), mod = k => rec(k, 10, x => [x.readUInt16LE(0), x.readUInt16LE(2), x.readInt16LE(4), x.readUInt16LE(6)]);
  const P = [bag('pbag'), gen('pgen'), mod('pmod')], I = [bag('ibag'), gen('igen'), mod('imod')];
  /* 区切りごとに、設定と変調（弱く弾いたときに効くもの = 0x0102 だけ）を集める。初めの区切りに end がなければ、全体の設定 */
  const zones = (h, i, [B, G, M], end) => {
    const L = []; for (let k = h[i].bag; k < h[i + 1].bag; k++) { const g = {}, m = {}; for (const [op, v, lo, hi] of G.slice(B[k][0], B[k + 1][0])) g[op] = op === 43 || op === 44 ? [lo, hi] : v; for (const [src, dst, v, by] of M.slice(B[k][1], B[k + 1][1])) if (src === 0x0102 && !by) m[dst] = v; L.push({ g, m }); }
    const all = L.length && !(end in L[0].g) ? L.shift() : { g: {}, m: {} }; return L.filter(z => end in z.g).map(z => ({ g: { ...all.g, ...z.g }, m: { ...all.m, ...z.m } }));
  };
  const D0 = { 8: 13500, 25: -12000, 26: -12000, 27: -12000, 28: -12000, 30: -12000, 33: -12000, 34: -12000, 35: -12000, 36: -12000, 38: -12000, 56: 100 }, and = (a = [0, 127], b = [0, 127]) => [Math.max(a[0], b[0]), Math.min(a[1], b[1])];
  const preset = (bank, prog) => {
    const i = ph.findIndex(x => x.b === bank && x.p === prog), R = []; if (i < 0) throw new Error(`音色がない: ${bank}:${prog}`);
    for (const p of zones(ph, i, P, 41)) for (const z of zones(inst, p.g[41], I, 53)) {
      const k = and(z.g[43], p.g[43]), v = and(z.g[44], p.g[44]); if (k[0] > k[1] || v[0] > v[1]) continue;
      const G = op => (z.g[op] ?? D0[op] ?? 0) + (op in p.g && op !== 54 && op !== 58 ? p.g[op] : 0), M = op => (z.m[op] || 0) + (p.m[op] || 0); R.push({ k, v, G, M, own: z.g, smp: z.g[53] });
    }
    return R;
  };
  return { sh, preset, smpl: T.smpl };
}

/* ---------- Ogg を、区切り（ページ）の単位で短くする ---------- */
const CRC = Uint32Array.from({ length: 256 }, (_, i) => { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; return r >>> 0; });
function cutOgg(b, sec) {
  const sr = b.readUInt32LE(b.indexOf('\x01vorbis', 0, 'latin1') + 12); let o = 0, last = 0, g = 0;
  while (o + 27 <= b.length) { const n = b[o + 26]; let len = 27 + n; for (let i = 0; i < n; i++) len += b[o + 27 + i]; last = o; g = Number(b.readBigInt64LE(o + 6)); o += len; if (g >= sec * sr) break; }
  const out = Buffer.from(b.subarray(0, o)), pg = out.subarray(last); pg[5] |= 4; pg.writeUInt32LE(0, 22); let c = 0; for (const x of pg) c = ((c << 8) ^ CRC[((c >>> 24) ^ x) & 255]) >>> 0; pg.writeUInt32LE(c, 22);
  return { data: out, sr, cut: o < b.length };
}

/* 短い録音は、最後のページの「終わり」の位置で切られると、くり返しの終わりに届かないことがある。終わりの印を外し、最後の区切りまで全部を取り出せるようにする */
function openEnd(b) {
  const out = Buffer.from(b); let o = 0, last = 0; while (o + 27 <= out.length) { const n = out[o + 26]; let len = 27 + n; for (let i = 0; i < n; i++) len += out[o + 27 + i]; last = o; o += len; }
  const pg = out.subarray(last, o); pg[5] &= ~4; pg.writeBigInt64LE(pg.readBigInt64LE(6) + 8192n, 6); pg.writeUInt32LE(0, 22); let c = 0; for (const x of pg) c = ((c << 8) ^ CRC[((c >>> 24) ^ x) & 255]) >>> 0; pg.writeUInt32LE(c, 22); return out.subarray(0, o);
}

const round = (v, n = 4) => +v.toFixed(n), sec = tc => round(2 ** (tc / 1200), 4);
function write(name, z, blobs, g = 1) {
  let o = 0; const s = blobs.map(b => { const r = [o, b.data.length, b.sr, b.ls || 0, b.le || 0]; o += b.data.length; return r; });
  const head = Buffer.from(JSON.stringify({ g, s, z })), n = Buffer.alloc(8); n.write('SNSD', 'latin1'); n.writeUInt32LE(head.length, 4);
  fs.writeFileSync(path.join(OUT, name + '.bin'), Buffer.concat([n, head, ...blobs.map(b => b.data)])); return 8 + head.length + o;
}

function fromSF(F, name) {
  const [bank, prog, lo, hi] = SETS[name], use = new Map(), blobs = [], z = [];
  for (const { k, v, G, M, own, smp } of F.preset(bank, prog)) {
    if (k[1] < lo || k[0] > hi || name === 'drums' && !DRUM_KEYS.some(d => d >= k[0] && d <= k[1])) continue;
    const h = F.sh[smp], loop = (own[54] & 1) === 1 && h.le > h.ls + 8, id = smp + (loop ? 'L' : '');
    if (!use.has(id)) { use.set(id, blobs.length); blobs.push({ data: openEnd(F.smpl.subarray(h.s, h.e)), sr: h.sr, ...(loop ? { ls: h.ls, le: h.le } : {}) }); }
    const root = (own[58] ?? -1) >= 0 ? own[58] : h.key, sc = G(56), q = { s: use.get(id), k, v, r: round(root - G(51) - (G(52) + h.cor) / 100, 3), db: round(-Math.max(0, G(48)) * .04, 2), a: sec(G(34)), h: sec(G(35)), d: sec(G(36)), u: round(10 ** (-clamp(G(37), 0, 1000) / 200), 5), e: sec(G(38)) };
    if (sc !== 100) q.sc = sc; if (M(34) > 0) q.av = M(34); const f = Math.min(13500, G(8)); if (f < 13400 || G(11)) { q.f = f; q.q = round(G(9) / 10, 1); if (M(8)) q.fv = -M(8); if (G(11)) Object.assign(q, { fe: G(11), fa: sec(G(26)), fd: sec(G(28)), fu: round(1 - clamp(G(29), 0, 1000) / 1000, 3) }); } else if (M(8)) { q.f = 13500; q.fv = -M(8); }
    z.push(q);
  }
  return [z, blobs];
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ピアノ：3 段の強さを、強さで選び分ける。短 3 度ごとの録音を、上下 1 半音ずつに使う。大きいので、段ごとに別のファイルにする（中くらいの強さが届けば鳴らせる） */
const PIANO = { piano4: [4, [0, 62]], piano8: [8, [63, 96]], piano12: [12, [97, 127]] };
function piano(dir, [layer, v]) {
  const N = { C: 0, 'D#': 3, 'F#': 6, A: 9 }, z = [], blobs = [];
  for (const f of fs.readdirSync(path.join(dir, 'piano-velocity' + layer)).filter(f => f.endsWith('.ogg'))) {
    const [, n, o] = /^([A-G]#?)(\d)v/.exec(f), m = 12 * (+o + 1) + N[n], b = cutOgg(fs.readFileSync(path.join(dir, 'piano-velocity' + layer, f)), m < 48 ? 9 : m < 72 ? 8 : 6); z.push({ s: blobs.length, k: [m - 1, m + 1], v, r: m, db: 0, a: .001, h: .001, d: 1, u: 1, e: m >= 89 ? 6 : .9, ...(b.cut ? { cut: 1 } : {}) }); blobs.push(b);
  }
  return [z.sort((a, b) => a.r - b.r), blobs];
}

/* ---------- 大きさをそろえる ---------- 中くらいの強さで鳴らして、耳の感度に近い重みで測る */
async function level() {
  const measure = async n => { // ページの中で動く。その楽器の音域で 5 つの高さを鳴らし、目標の大きさとの差を返す
    const f = await SND.load(n), file = await f, vel = { piano4: .36, piano8: .63, piano12: .88 }[n] || .66, inst = Object.keys(INST).find(i => sndFiles(i).includes(n)), I = INST[inst], dr = I.snd === 'drum', L = dr ? [36, 38, 42, 47, 49] : [.2, .35, .5, .65, .8].map(x => Math.round(I.lo + (I.hi - I.lo) * x)), db = await Promise.all(L.map(async m => {
      await SND.decode([[inst, m, vel]], [n]); const cx = new OfflineAudioContext(1, 44100 * 1.5, 44100), hp = cx.createBiquadFilter(), sh = cx.createBiquadFilter(), pl = new Player(); pl.cx = cx; hp.type = 'highpass'; hp.frequency.value = 60; sh.type = 'highshelf'; sh.frequency.value = 1500; sh.gain.value = 4; hp.connect(sh).connect(cx.destination);
      if (!pl.sample(inst, m, .01, .9, vel, hp, null, [n])) throw new Error('鳴らせません ' + n + ' ' + m); const d = (await cx.startRendering()).getChannelData(0), W = 4410 * 2, E = []; for (let i = 0; i + W < d.length; i += W) { let s = 0; for (let k = 0; k < W; k++) s += d[i + k] ** 2; E.push(s / W); } E.sort((a, b) => b - a); return 10 * Math.log10((E[0] + E[1] + E[2]) / 3 + 1e-12);
    }));
    const mid = [...db].sort((a, b) => a - b)[2], soft = ['鍵盤', '撥弦', '音高のある打楽器', '打楽器'].includes(I.group) ? -23 : -25, aim = soft + 20 * Math.log10(sndVol(vel) / sndVol(.66)); return { fix: 10 ** ((aim - mid) / 20), db };
  };
  const { start } = await import('../tests/lib.mjs'), B = await start();
  try {
    const p = await B.open('/scorenoter/'), names = fs.readdirSync(OUT).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4));
    for (const n of names) {
      const f = path.join(OUT, n + '.bin'), b = fs.readFileSync(f), len = b.readUInt32LE(4), head = JSON.parse(b.subarray(8, 8 + len)), r = await p.ev(measure, n);
      const g = round(head.g * r.fix, 3), h = Buffer.from(JSON.stringify({ ...head, g })), t = Buffer.from(b.subarray(0, 8)); t.writeUInt32LE(h.length, 4); fs.writeFileSync(f, Buffer.concat([t, h, b.subarray(8 + len)])); console.log(n.padEnd(10), 'g', g, r.db.map(x => x.toFixed(1)).join(' '));
    }
  } finally { await B.stop(); }
}

const arg = process.argv[2];
if (arg === '--level') { await level(); process.exit(); }
else if (arg) {
  fs.mkdirSync(OUT, { recursive: true }); const F = readSF(path.join(arg, 'MuseScore_General.sf3')); let sum = 0;
  for (const n of [...Object.keys(PIANO), ...Object.keys(SETS)]) { const [z, blobs] = PIANO[n] ? piano(arg, PIANO[n]) : fromSF(F, n), size = write(n, z, blobs); sum += size; console.log(n.padEnd(10), blobs.length, '個', z.length, '通り', (size / 1024).toFixed(0) + ' KB'); }
  console.log('合計', (sum / 1048576).toFixed(1), 'MB');
} else console.log('使い方は、このファイルの頭を見てください');
