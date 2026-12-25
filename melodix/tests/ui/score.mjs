// ScoreNoter との往復。2 つのタブを開き、送る・直す・戻すを画面のボタンで行う
import { ready, wait } from '../lib.mjs';
const btn = async (p, label) => { await p.until(l => [...document.querySelectorAll('dialog.alk .btn, .alk-bar .btn, #inbox button, #hInbox button')].some(b => b.textContent === l && !b.disabled), label); await p.ev(l => { [...document.querySelectorAll('dialog.alk .btn, .alk-bar .btn, #inbox button, #hInbox button')].find(b => b.textContent === l && !b.disabled).click(); }, label); await wait(150); };
const shape = s => s.ev(() => ({ sig: attrs(E.S).map(a => a.ts.n + '/' + a.ts.d).join(' '), bpm: E.S.measures.map(m => m.tempo?.bpm ?? '-').join(' '), lines: E.S.spans.filter(x => x.type === 'rit' || x.type === 'accel').map(x => x.type + ' ' + x.to).join() }));
const toasts = p => p.ev(() => __said.join(' / '));
const done = p => p.until(() => !document.querySelector('dialog.alk .alk-p') && document.querySelector('dialog.alk'));
export default {
  async Melodixの曲を楽譜にして戻す(R, open) {
    const m = await ready(open);
    await m.ev(async () => { const M = window.Melodix, n = (t, p, d = 460) => ({ id: Core.uid(), t, p, d, v: 90 }); await M.openProject(M.newProject({ name: '往復', bpm: 120, sigs: [{ bar: 2, sig: [3, 4] }], tempos: [{ t: 1920, bpm: 90 }, { t: 3840, bpm: 120 }, { t: 6720, bpm: 60, ramp: true }], tracks: [M.newTrack('midi', { name: '旋律', inst: Engine.synth('口笛'), clips: [M.newClip(0, 3840 + 1440 * 3, { notes: Array.from({ length: 17 }, (_, i) => n(i * 480, 60 + i % 8)) })] })] }), true); await save(); });
    await m.ev(() => { Link.send('scorenoter'); }); await m.until(() => /途中のテンポと拍子も渡します/.test(document.querySelector('dialog.alk')?.textContent || '')); R.is('送る前に、渡るものを知らせる', true); await btn(m, '送る'); await done(m);
    const s = await open('/scorenoter/'); await s.until(() => !document.querySelector('#hInbox').hidden); await btn(s, '楽譜にする'); await s.until(() => !!E.S);
    R.eq('途中の拍子・テンポ・rit. が楽譜に入る', await shape(s), { sig: '4/4 4/4 3/4 3/4 3/4', bpm: '120 90 120 - 60', lines: 'rit 0.5' }); await wait(500); await s.shot('score-new');
    // 楽譜の側で、歌詞を付け、テンポを 1 つ変える
    await s.ev(() => { edit('歌詞', S => { setLyric(S.measures[2].st[S.parts[0].id][0].v[0][0], 0, { t: 'ラ' }); S.measures[1].tempo = { ...S.measures[1].tempo, bpm: 100 }; }); }); await m.key('Escape');
    await s.ev(() => editSource()); await m.until(() => !!document.querySelector('.alk-bar')); await m.front();
    await m.ev(() => { P.sigs = [{ bar: 2, sig: [2, 4] }]; P.tempos = [{ t: 1920, bpm: 80 }, { t: 3840, bpm: 132 }]; P.tracks[0].clips[0].notes[0].p = 72; commit('直す'); }); await btn(m, 'ScoreNoter に戻す'); await done(m); await m.shot('score-back');
    await s.until(() => attrs(E.S)[2].ts.n === 2); R.eq('直した拍子とテンポが反映され、楽譜で変えたテンポは残る', await shape(s), { sig: '4/4 4/4 2/4 2/4 2/4 2/4 2/4', bpm: '120 100 132 - - - -', lines: '' });
    R.eq('歌詞は残る', await s.ev(() => E.S.measures[2].st[E.S.parts[0].id][0].v[0][0].ly?.[0].t), 'ラ'); await s.until(() => __said.some(x => /変更を反映しました/.test(x))); const t = await toasts(s); R.is('変えたものと残したものを知らせる', /拍子/.test(t) && /途中のテンポ/.test(t) && /そのままにしました/.test(t), t); await s.front(); await s.shot('score-merged');
    await s.ev(() => undo()); R.eq('取り消し 1 回で戻る', (await shape(s)).sig, '4/4 4/4 3/4 3/4 3/4');
  },
  async 小節の途中と小数のテンポの往復(R, open) {
    const m = await ready(open), pos = s => s.ev(() => { const A = attrs(E.S); return E.S.measures.flatMap((x, i) => [...(x.tempo ? [[A[i].abs, x.tempo.bpm]] : []), ...(x.tps || []).map(t => [A[i].abs + t.t, t.bpm])]).map(([t, b]) => Math.round(t / 7) + '=' + b).join(' '); });
    await m.ev(async () => { const M = window.Melodix, n = (t, p, d = 460) => ({ id: Core.uid(), t, p, d, v: 90 }); await M.openProject(M.newProject({ name: '途中', bpm: 96.35, tempos: [{ t: 2400, bpm: 80.25 }, { t: 5000, bpm: 132.5 }], tracks: [M.newTrack('midi', { name: '旋律', inst: Engine.synth('口笛'), clips: [M.newClip(0, 7680, { notes: Array.from({ length: 16 }, (_, i) => n(i * 480, 60 + i % 8)) })] })] }), true); await save(); });
    await m.ev(() => { Link.send('scorenoter'); }); await btn(m, '送る'); await done(m); const s = await open('/scorenoter/'); await s.ev(() => localStorage.setItem('scorenoter.toured', 'true')); await s.until(() => !document.querySelector('#hInbox').hidden); await btn(s, '楽譜にする'); await s.until(() => !!E.S); R.eq('位置も小数も、そのまま楽譜に入る', await pos(s), '0=96.35 2400=80.25 5000=132.5');
    await s.ev(() => edit('テンポ', S => setTempoAt(S, 2, (5000 - 3840) * 7, { ...tempoAt(S, 2, (5000 - 3840) * 7), bpm: 111.11 }))); await m.key('Escape'); await s.ev(() => editSource()); await m.until(() => !!document.querySelector('.alk-bar')); await m.front(); await m.ev(() => { P.tempos[0] = { ...P.tempos[0], t: 2640, bpm: 77.7 }; P.tracks[0].clips[0].notes[0].p = 72; commit('直す'); }); await btn(m, 'ScoreNoter に戻す'); await done(m);
    await s.until(() => E.ix.seq['0.0.0'][0].e.n?.some(n => midiOf(n) === 72)); R.eq('Melodix で動かしたものだけが動き、楽譜で直したものは残る', await pos(s), '0=96.35 2640=77.7 5000=111.11'); await s.ev(() => undo()); R.eq('取り消し 1 回で戻る', await pos(s), '0=96.35 2400=80.25 5000=111.11');
  },
  async movieditとMoxionへ渡す(R, open) {
    // バスとリターンを使った曲を渡す。音は書き出しと同じで、拍と音の時刻はソロとミュートを反映する
    const m = await ready(open); await m.ev(async () => { await window.Melodix.openProject(window.Melodix.demo(), true); const b = addBus('bus', 'empty', { from: P.tracks[1] }); addBus('ret', 'rev', { from: P.tracks[2] }); setOut(P.tracks[2], b.id); b.solo = true; P.loop = { on: true, start: 7680, end: 11520 }; commit('x'); await save(); });
    for (const to of ['moviedit', 'moxion']) {
      await m.ev(to => { Link.send(to); }, to); await btn(m, '送る'); await done(m); await m.key('Escape'); const it = await m.ev(async to => { const d = await new Promise(r => { const q = indexedDB.open('apps-link', 1); q.onsuccess = () => r(q.result); }), L = await new Promise(r => { const q = d.transaction('items').objectStore('items').getAll(); q.onsuccess = () => r(q.result); }), x = L.find(x => x.to === to); d.close(); const a = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await x.file.arrayBuffer()), c = a.getChannelData(0); let s = 0; for (const v of c) s += v * v; return { kind: x.kind, name: x.file.name, sec: a.duration, rms: Math.sqrt(s / c.length), lines: AppLink.music(x.music).lines.map(l => l.id.split(':')[0] + (l.id.startsWith('tr') ? P.tracks.findIndex(t => 'tr:' + t.id === l.id) : '')) }; }, to);
      R.is(`${to}：音と時刻が渡る`, it.kind === 'media' && it.name === '冬の朝.wav' && Math.abs(it.sec - (2 * 4 * 60 / 92 + 2)) < .02 && it.rms > .003, it); R.eq(`${to}：ソロのバスにまとめたトラックだけの時刻になる`, it.lines, ['bar', 'beat', 'tr1', 'tr2']);
    }
  },
  async 楽譜をMelodixで鳴らして戻す(R, open) {
    const s = await open('/scorenoter/'); await s.ev(() => { const S = newScore({ title: '合奏', insts: ['flute'], bars: 6, bpm: 120 }), ids = writeNotes(S, 0, 0, 0, 0, 'c5/4 c5/4 c5/4 c5/4 | c5/4 c5/4 c5/4 c5/4 | c5/1 | c5/1'); addSpan(S, 'rit', ids.slice(4, 8)); S.measures[2].tempo = { bpm: 90, d: 4, dots: 0, txt: '' }; setTimeSig(S, 4, { n: 3, d: 4 }); openScore(S); return storeNow(); });
    await s.ev(() => { Link.send('melodix'); }); await btn(s, '送る'); await done(s); const m = await ready(open); await btn(m, '新しい作品にする'); await m.until(() => !!P);
    const got = () => m.ev(() => [P.tempos, P.sigs]); const a = await got(); R.is('テンポと拍子が渡る', a[0].length === 3 && a[0][1].ramp && a[1][0].bar === 4, a); await btn(s, '閉じる'); await m.ev(() => { P.sigs = [{ bar: 5, sig: [3, 4] }]; commit('x'); return save(); });
    await m.ev(() => editScore(links()[0])); await s.until(() => !!document.querySelector('.alk-bar')); await s.ev(() => edit('テンポ', S => { S.measures[2].tempo.bpm = 72; })); await btn(s, 'Melodix に戻す'); await done(s);
    await m.until(() => P.tempos.some(x => x.bpm === 72)); const b = await got(); R.eq('直したテンポだけが反映され、Melodix で変えた拍子は残る', b[1], [{ bar: 5, sig: [3, 4] }]);
  },
};
