// 音程補正：検出・画面の操作・再生と書き出し・伸縮との組み合わせ・保存
import { ready, menu, pick, wait } from '../lib.mjs';
import { tools } from './bus.mjs';
// 声に近い音の WAV を作って、作品に置く。L は [高さ, 長さ（秒）]…。高さが null なら無音
const sing = (p, name, L, o = {}) => p.ev(async (name, L, o) => {
  const sr = 48000, n = Math.round(L.reduce((s, x) => s + x[1], 0) * sr), a = new Float32Array(n); let ph = 0, i = 0;
  for (const [m, sec] of L) { const e = i + Math.round(sec * sr), s = i; for (; i < e && i < n; i++) { if (m === null) continue; const t = (i - s) / sr, h = 440 * 2 ** ((m + (o.vib || 0) * Math.sin(2 * Math.PI * 5.5 * t) - 69) / 12); ph += 2 * Math.PI * h / sr; let y = 0; for (let k = 1; k <= 12; k++) y += Math.sin(ph * k + k) / k * (1 + 2 * Math.exp(-(((h * k - 800) / 300) ** 2))); a[i] = y * .12 * Math.min(1, t / .015, (sec - t) / .015); } }
  if (o.add) for (const m of o.add) { let q = 0; for (let j = 0; j < n; j++) { q += 2 * Math.PI * 440 * 2 ** ((m - 69) / 12) / sr; let y = 0; for (let k = 1; k <= 8; k++) y += Math.sin(q * k) / k; a[j] += y * .12; } }
  await window.Melodix.importFiles([new File([Core.encodeWav([a, a.map(x => x * .6)], sr, 24)], name, { type: 'audio/wav' })], { at: 0 }); return P.tracks.at(-1).clips.at(-1).id;
}, name, L, o);
// 書き出した音の中の、a 秒から b 秒までのノートの高さ
const heard = (p, o = {}) => p.ev(async o => { const b = await Engine.render(P, player.bank, { from: 0, to: Core.songEnd(P), tail: 0, sr: 48000, raw: true, ...o }), d = b.getChannelData(0); return Core.pitchTrack(d.slice(), 48000).notes.map(n => [n.a, n.b, n.p]); }, o);
const scan = async p => { await p.ev(() => { [...$$('#bview button')].find(b => b.textContent === '音程を調べる').click(); }); await p.until(() => !!pitClip()?.c.pc); await wait(150); };
// ノート i の、画面の中の位置
const at = (p, i, u = .5) => p.ev((i, u) => { const f = pitClip(), q = pitNotes()[i], r = pui.scr.getBoundingClientRect(); return [r.left + pX(pitTick(f.c, q.a + (q.b - q.a) * u)), r.top + pY(q.t + (f.c.sh || 0))]; }, i, u);
const ts = p => p.ev(() => pitNotes().map(q => +q.t.toFixed(2)));
export default {
  async 調べて直す(R, open) {
    const p = await ready(open); await tools(p); await p.ev(() => window.Melodix.openProject(window.Melodix.newProject({ name: '歌', key: { root: 0, scale: 'major' } })));
    await sing(p, '歌.wav', [[60.35, .6], [null, .15], [62.3, .6], [63.65, .6], [null, .15], [66.6, .7]]);
    const b = await p.box('#lanes canvas'); await p.dbl(b.x + 40, b.y + 45); await wait(200); R.eq('ダブルクリックで音程の画面が開く', await p.ev(() => UI.tab), 'pit'); await p.shot('pit-empty');
    await scan(p); const got = await p.ev(() => pitNotes().map(q => q.p)); R.is('4 つのノートを見つける', got.length === 4 && [60.35, 62.3, 63.65, 66.6].every((m, i) => Math.abs(m - got[i]) < .05), got); await p.shot('pit'); R.eq('注意は出ない', await p.ev(() => pitClip().c.pc.bad ?? null), null);
    // 引くと半音ごと、Ctrl で細かく。ほかのノートは動かない
    let a = await at(p, 0); const rh = await p.ev(() => PI.rh); await p.drag(a, [a[0], a[1] - rh * 1.65]); let t = await ts(p); R.eq('引いて 62 にする', t[0], 62); R.eq('ほかは動かない', t.slice(1), got.slice(1).map(x => +x.toFixed(2)));
    a = await at(p, 0); await p.drag(a, [a[0], a[1] + rh * .3], { mods: 2 }); R.near('Ctrl で細かく動く', (await ts(p))[0], 61.7, .06); await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); R.eq('取り消し', (await ts(p))[0], +got[0].toFixed(2)); await p.key('Ctrl+Y'); R.eq('やり直し', (await ts(p))[0], 62);
    // キー
    a = await at(p, 1); await p.click(...a); await p.key('Up'); R.near('↑ で半音', (await ts(p))[1], got[1] + 1, .01); await p.key('Shift+Down'); R.near('Shift+↓ で 1 オクターブ', (await ts(p))[1], got[1] - 11, .01); await p.key('Alt+Up'); R.near('Alt+↑ で 10 セント', (await ts(p))[1], got[1] - 10.9, .01); await p.key('Delete'); R.near('Delete で元の高さ', (await ts(p))[1], got[1], .01);
    // そろえる：全部をスケールの音に（66.6 は G、63.65 は E）
    await p.key('Escape'); await p.key('q'); t = await ts(p); R.eq('Q で、全部をスケールの音にそろえる', t, [62, 62, 64, 67]);
    let h = await heard(p); R.is('書き出した音が、その高さになる', h.length === 4 && [62, 62, 64, 67].every((m, i) => Math.abs(m - h[i][2]) < .06), h); await p.shot('pit-done');
    // 元の音声は変わらない。補正を切ると、元の音のまま
    await p.ev(() => { [...$$('#bview .chip')].find(x => x.textContent === '補正を効かせる').click(); }); h = await heard(p); R.is('補正を切ると元の高さ', got.every((m, i) => Math.abs(m - h[i][2]) < .03), h);
    R.is('元の音声は、1 標本も変わらない', await p.ev(async () => { const b = player.bank.audio.get(pitClip().c.asset), o = await decode(BLOB.get(pitClip().c.asset)), x = b.getChannelData(0), y = o.getChannelData(0); return x.length === y.length && x.every((v, i) => v === y[i]); })); await p.key('Ctrl+Z');
    // 伸縮と一緒に
    await p.ev(async () => { const c = pitClip().c; Core.setStretch(c, 1.5); c.sh = 2; commit('x'); }); h = await heard(p); R.is('長さ 150%・高さ +2 と一緒に効く', h.length === 4 && [64, 64, 66, 69].every((m, i) => Math.abs(m - h[i][2]) < .08) && Math.abs(h[3][1] - 2.8 * 1.5) < .1, h); await p.shot('pit-stretch');
    // 途中で切る・複製・開き直し
    await p.ev(() => { player.seek(C.tickAt(P, 1.6)); S.clips = new Set([pitClip().c.id]); splitHere(); }); R.eq('分割した両方が、補正を持つ', await p.ev(() => P.tracks[0].clips.map(c => c.pc.notes.length)), [4, 4]); const h2 = await heard(p); R.is('分割しても同じ高さ', h2.length >= 4 && Math.abs(h2.at(-1)[2] - 69) < .08, h2); await p.key('Ctrl+Z');
    R.is('開き直しても同じ', await p.ev(() => { const s = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v); return s(normal(JSON.parse(JSON.stringify(P)))) === s(P); }));
    // 作品ファイルにして開く
    await p.ev(() => { __made.length = 0; return saveFile(); }); const same = await p.ev(async () => { const s = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v), j = s(P.tracks); await window.Melodix.importFiles([__made[0]]); return s(P.tracks) === j; }); R.is('作品ファイルの往復で変わらない', same);
    // 再生でも直した音が鳴る
    await p.until(() => player.bank.clip(P.tracks[0].clips[0]).ok); R.is('再生の前に、直した音ができている', true);
  },
  async 検出を直す(R, open) {
    const p = await ready(open); await tools(p); await p.ev(() => window.Melodix.openProject(window.Melodix.newProject({ name: '検出' }))); await sing(p, 'a.wav', [[57.2, .8], [59.3, .8]]); await p.ev(() => { openTab('pit'); }); await scan(p);
    let a = await at(p, 0); await p.click(...a); await p.ev(() => { [...$$('#bview .btn')].find(x => x.textContent === 'そろえる').click(); }); R.is('そろえるメニューが開く', await p.ev(() => !!OPEN)); await p.key('Escape');
    const det = async l => { await p.ev(() => { [...$$('#bview .btn')].find(x => x.textContent === '検出を直す').click(); }); return pick(p, l); };
    await det('検出した高さを 1 オクターブ上げる'); R.eq('検出の高さだけが変わり、音は変わらない', await p.ev(() => [pitNotes()[0].p > 69, Core.pcOn(pitClip().c)]), [true, false]); await det('検出した高さを 1 オクターブ下げる');
    await p.key('c'); a = await at(p, 1, .5); await p.click(...a); R.eq('分割の道具で分かれる', await p.ev(() => pitNotes().length), 3); await p.key('v'); await p.key('Ctrl+A'); R.eq('全部を選ぶ', await p.ev(() => PI.sel.size), 3);
    await p.key('Escape'); await p.click(...await at(p, 1)); await p.click(...await at(p, 2), { mods: 8 }); R.eq('つなぐ', [await det('選んだノートをつなぐ'), await p.ev(() => pitNotes().length)], [true, 2]);
    await det('選んだノートを検出から外す'); R.eq('外す', await p.ev(() => pitNotes().length), 1); await det('補正をすべて外す'); R.eq('補正をやめる', await p.ev(() => pitClip().c.pc ?? null), null);
    for (let i = 0; i < 6; i++) await p.key('Ctrl+Z'); R.is('取り消しで戻る', await p.ev(() => !!pitClip().c.pc));
    // ゆれ
    await p.ev(() => window.Melodix.openProject(window.Melodix.newProject({ name: 'ゆれ' }))); await sing(p, 'v.wav', [[64.2, 1.5]], { vib: .5 }); await p.ev(() => openTab('pit')); await scan(p); await p.shot('pit-vib');
    const s = await p.box('#bview .obar .sl input[type=range]'); await p.drag([s.x + s.w / 2, s.y + s.h / 2], [s.x + 2, s.y + s.h / 2]); R.eq('ゆれを 0 にする', await p.ev(() => pitNotes()[0].k), 0); const w = await p.ev(async () => { const b = await Engine.render(P, player.bank, { from: 0, to: 2880, tail: 0, sr: 48000, raw: true }), c = Core.pitchTrack(b.getChannelData(0).slice(), 48000).notes[0].c.slice(15, -15); return Math.max(...c) - Math.min(...c); }); R.is('平らになる', w < 20, w);
    // 高さの欄
    await p.click(...await at(p, 0)); await p.click('#bview .nf input'); await p.key('Ctrl+A'); await p.type('F4 -20'); await p.key('Enter'); R.near('高さを名前で入れる', (await ts(p))[0], 64.8, .001);
  },
  async 向かない素材(R, open) {
    const p = await ready(open); await tools(p); await p.ev(() => window.Melodix.openProject(window.Melodix.newProject({ name: '和音' }))); await sing(p, '和音.wav', [[60, 1.5]], { add: [64, 67] }); await p.ev(() => openTab('pit')); await p.ev(() => { [...$$('#bview button')].find(b => b.textContent === '音程を調べる').click(); });
    await p.until(() => /うまく直せません|見つかりません/.test($('#toasts').textContent)); R.is('和音には、向かないことを知らせる', true, await p.ev(() => $('#toasts').textContent)); await p.shot('pit-bad'); R.is('画面にも出し続ける', await p.ev(() => !pitClip().c.pc || /はっきりしない素材/.test($('#bview').textContent)));
    await p.ev(async () => { $('#toasts').replaceChildren(); P.tracks = []; commit('x'); const a = Float32Array.from({ length: 48000 }, () => 0); await window.Melodix.importFiles([new File([Core.encodeWav([a], 48000, 16)], '無音.wav', { type: 'audio/wav' })], { at: 0 }); openTab('pit'); [...$$('#bview button')].find(b => b.textContent === '音程を調べる').click(); }); await p.until(() => /音程のある音が見つかりません/.test($('#toasts').textContent)); R.is('無音でも止まらない', true);
  },
  async 長い音声と再生(R, open) {
    const p = await ready(open); await tools(p); await p.ev(() => window.Melodix.openProject(window.Melodix.newProject({ name: '長い' }))); await sing(p, '長い.wav', Array.from({ length: 200 }, (_, i) => [i % 8 === 7 ? null : 55 + i * 7 % 13 + .3, .6])); await p.ev(() => openTab('pit')); const t0 = Date.now(); await scan(p); R.note(`2 分の音声を調べる時間 ${((Date.now() - t0) / 1000).toFixed(1)} 秒、作品の大きさ ${await p.ev(() => Math.round(JSON.stringify(P).length / 1024))} KB`);
    R.is('ノートの数', Math.abs(await p.ev(() => pitNotes().length) - 175) < 4, await p.ev(() => pitNotes().length)); await p.key('Escape'); await p.ev(() => { S.focus = 'pit'; }); const t = await p.ev(async () => { const t = performance.now(); pitSnap(1, false); const a = performance.now() - t; await player.bank.ready(pitClip().c); return [Math.round(a), Math.round(performance.now() - t)]; }); R.note(`全部を直す：画面が止まる時間 ${t[0]} ms、音ができるまで ${t[1]} ms`); 
    const one = await p.ev(async () => { const c = pitClip().c, t = performance.now(); c.pc = { ...c.pc, notes: c.pc.notes.map((q, i) => (i === 40 ? { ...q, t: q.t + 1 } : q)) }; commit('1 つ'); await player.bank.ready(c); return Math.round(performance.now() - t); }); R.note(`1 つだけ直す：${one} ms`); R.is('1 つ直すときは、そのフレーズだけを作り直す（全部の 1/3 より速い）', one < t[1] / 3, [one, t[1]]);
    await p.key('Space'); await wait(600); await p.key('Up'); await wait(300); R.is('再生しながら直せる', await p.ev(async () => { let m = 0; for (let i = 0; i < 100 && m < .01; i++) { m = Math.max(m, player.g.strips.get(P.tracks[0].id).level()[0]); await __wait(20); } return player.playing && m; }) > .01); await p.key('Space'); await p.ev(() => { theme = 'dark'; applyTheme(); }); await wait(400); await p.shot('pit-dark');
  },
};
