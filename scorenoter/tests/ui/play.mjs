// 移調して再生・ステレオの書き出し・MIDI キーボードのリアルタイム入力
import { ready, score, text, menu, pick, press, wait } from '../lib.mjs';
const said = p => p.ev(() => __said.join(' / '));
export default {
  async 移調して再生は再生だけに効く(R, open) {
    const p = await ready(open); await score(p, () => { const S = newScore({ insts: ['flute', 'drums'], bars: 2, bpm: 240 }); writeNotes(S, 0, 0, 0, 0, 'c5/4 e5/4 g5/2'); putEvent(S, { mi: 0, pi: 1, si: 0, vi: 0, t: 0 }, { d: 4, n: [{ p: 31, a: 0 }] }); return S; }); const S0 = await p.ev(() => JSON.stringify(E.S)), hp = await p.ev(() => E.hp);
    await p.click('#tRate'); await pick(p, '移調して再生', '＋5'); R.is('帯に出る', await p.ev(() => /♪\+5/.test(document.querySelector('#tRate').textContent) && /移調して再生 ＋5/.test(document.querySelector('#sView').textContent)));
    await p.ev(() => { window.__v = []; const f = PL.voice; PL.voice = function (k, m, ...a) { __v.push([k, m]); return f.call(this, k, m, ...a); }; }); await p.key('Space'); await p.until(() => __v.length >= 4); await p.key('Space'); R.eq('5 半音上で鳴り、打楽器は変わらない', (await p.ev(() => __v)).slice(0, 4).sort((a, b) => a[1] - b[1]), [['drum', 36], ['flute', 77], ['flute', 81], ['flute', 84]]);
    R.eq('楽譜も履歴も変わらない', [await p.ev(() => JSON.stringify(E.S)), await p.ev(() => E.hp)], [S0, hp]); R.eq('書き出しは楽譜どおり', await p.ev(() => scoreToSong(E.S).parts[0].notes.map(n => n[3])), [72, 76, 79]); await p.ev(() => openScore(newScore({ insts: ['flute'], bars: 1 }))); R.eq('別の楽譜では 0 に戻る', await p.ev(() => PL.shift), 0);
  },
  async ステレオで書き出す(R, open) {
    const p = await ready(open); await score(p, () => { const S = newScore({ insts: ['flute', 'cello'], bars: 1, bpm: 240 }); writeNotes(S, 0, 0, 0, 0, 'c6/1'); writeNotes(S, 1, 0, 0, 0, 'c3/1'); return S; });
    const rms = () => p.ev(async () => { const D = await renderSong(E.S, perform(E.S), { sr: 22050 }); const e = d => Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length); return [D.length, e(D[0]), e(D[1]), Math.max(...D[0].map((v, i) => Math.abs(v - D[1][i])))]; }); const c = await rms(); R.is('真ん中なら左右が同じ大きさ（違うのは響きだけ）', c[0] === 2 && Math.abs(c[1] / c[2] - 1) < .06, c);
    await p.ev(() => { E.tab = 'parts'; refreshLeft(true); }); await press(p, '左右に振り分ける', '#lBody'); R.eq('並びの順に、左から右へ', await p.ev(() => E.S.parts.map(p => Math.sign(p.pan))), [-1, 1]); const s = await rms(); R.is('左右で違う音になる', s[3] > .01, s); R.near('全体の大きさは変わらない', Math.hypot(s[1], s[2]), Math.hypot(c[1], c[2]), Math.hypot(c[1], c[2]) * .12);
    await p.key('Ctrl+Shift+S'); await press(p, 'WAV', 'dialog'); await p.shot('export'); await press(p, '書き出す', 'dialog'); await p.until(() => __made.length === 1); const h = await p.ev(async () => { const v = new DataView(await __made[0].arrayBuffer()); return [v.getUint16(22, true), v.getUint32(24, true), v.getUint32(28, true), v.getUint16(32, true), v.getUint32(40, true) === v.byteLength - 44]; }); R.eq('WAV は 2 チャンネル', h, [2, 44100, 176400, 4, true]);
    await p.ev(() => { E.S.parts[0].pan = .6; }); R.eq('MIDI にも左右が入る', await p.ev(() => [...writeMidi(E.S)].join().includes('176,10,102')), true);
  },
  async リアルタイム入力(R, open) {
    const p = await ready(open); await score(p, () => { const S = newScore({ insts: ['flute', 'cello'], bars: 4, bpm: 120 }); writeNotes(S, 1, 0, 0, 0, 'c3/1 | c3/1'); S.measures[1].re = 2; return S; }); await p.ev(() => { LS.set('record', { grid: 16, tri: true, len: 'close', count: 1, click: true, back: true }); });
    // 使えないときの知らせ
    for (const [m, r] of [['no', /対応していません/], ['deny', /許可されていません/], ['none', /見つかりません/]]) { await p.ev(m => { __midi.mode = m; midi = null; }, m); await p.click('#tRec'); await p.until(s => new RegExp(s).test(__said.join('/')), r.source); R.is(`${m}：理由を知らせ、録音は始まらない`, await p.ev(() => REC === null)); }
    // 弾く：和音（少しずらす）、8 分、小節をまたぐ長い音、速い 16 分
    await p.ev(() => { __midi.mode = 'ok'; midi = null; }); await p.key('Shift+R'); await p.until(() => !!REC && PL.on); await p.shot('rec');
    const PLAY = [[60, 0, .95], [64, .01, .96], [67, .02, .94], [69, 1, 1.45], [71, 1.5, 1.96], [72, 2, 4.95], [74, 5, 5.23], [76, 5.25, 5.48], [77, 5.5, 5.74], [79, 5.75, 5.98], [81, 6, 7.9]];
    await p.ev(L => { const cx = PL.cx, o = cx.getOutputTimestamp(), ms = b => { const a = PL.runs[0].t0 + b * .5; return o.performanceTime > 0 ? o.performanceTime + (a - o.contextTime) * 1000 : performance.now() + (a - cx.currentTime + (cx.outputLatency || 0)) * 1000; }; const ev = L.flatMap(([m, a, b]) => [[a, 144, m, 90], [b, 128, m, 0]]).sort((x, y) => x[0] - y[0]).map(([b, ...d]) => [ms(b), d]); window.__end = false; const step = () => { while (ev.length && ev[0][0] <= performance.now()) { const [t, d] = ev.shift(); __midi.at(t, ...d); } if (ev.length) setTimeout(step, 4); else __end = true; }; step(); }, PLAY);
    await p.until(() => __end); await p.key('Space'); await p.until(() => !REC); R.eq('弾いたとおりの譜面になる（反復のある曲でも、小節がずれない）', (await text(p)).split(' | ').slice(0, 2), ['c4+e4+g4/4 a4/8 b4/8 c5/2~', 'c5/4 d5/16 e5/16 f5/16 g5/16 a5/2']); R.is('伴奏のパートは変わらない', (await text(p, 1)).startsWith('c3/1 | c3/1 | R')); R.is('反復は残る', await p.ev(() => E.S.measures[1].re === 2)); await p.shot('rec-done');
    R.eq('取り消し 1 回で戻る', [await p.ev(() => { undo(); return E.hp; }), await text(p)], [0, 'R | R | R | R']); await p.ev(() => redo());
    // そろえ直す
    await p.ev(() => { E.take && (E.take.hp = E.hp); }); await menu(p, '追加', '録音の設定…'); await press(p, '8 分', 'dialog'); await press(p, '決定', 'dialog'); await wait(200); R.is('同じ録音を、違う細かさでそろえ直せる', !(await text(p)).includes('/16') && await p.ev(() => E.hp) === 1, await text(p));
    // 捨てる・何も弾かない
    const t = await text(p); await p.key('Shift+R'); await p.until(() => !!REC); await p.ev(() => __midi.send(144, 60, 80)); await p.key('Escape'); R.is('Esc で捨てる', await p.ev(() => !REC && !PL.on) && await text(p) === t); await p.key('Shift+R'); await p.until(() => !!REC); await p.key('Space'); R.is('音がなければ、変えずに知らせる', await text(p) === t && /音が届いていません/.test(await said(p))); R.eq('メトロノームの設定は元のまま', await p.ev(() => PL.metro), false);
  },
};
