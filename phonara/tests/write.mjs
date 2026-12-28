/* 「書き起こし」・録音・保存の画面のテスト。node phonara/tests/write.mjs [組の名前…] */
import assert from 'node:assert/strict';
import { run, open, wait } from './lib.mjs';
import { b64, speech, drop, analyzed, spot, tierSpot, exported, after, count, made, FS } from './media.mjs';
import { readTextGrid } from './textgrid.mjs';
import { MALE, vowel } from './synth.mjs';
const eq = assert.deepEqual, ok = assert.ok, near = (a, b, r = .02, m = '') => ok(Math.abs(a - b) < r, `${m} ${a}（正しくは ${b}）`);
const state = p => p.ev(async () => { const { D } = await import('/phonara/js/state.js'); return D; });
/* 仮のマイク。補正が切れない機器のまねもできる */
const mic = (set = {}) => `(() => { const md = navigator.mediaDevices; md.getUserMedia = async c => { window.__asked = c; const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(), d = a.createMediaStreamDestination(); o.type = 'sawtooth'; o.frequency.value = 220; g.gain.value = .3; o.connect(g).connect(d); o.start(); const t = d.stream.getAudioTracks()[0]; t.getSettings = () => (${JSON.stringify({ echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...set })}); return d.stream; }; })();`;

/* 録音の長さが t 秒を越えるまで待つ（音の流れ始める時刻は、機械の混み具合で変わる） */
const len = (p, t) => p.until(t => parseFloat(document.querySelector('#rectime').textContent.split(':')[1]) >= t, t);

const T = {
  async tiers(B) {
    const p = await open(B); await drop(p, 'あい.wav', b64(speech())); await analyzed(p); await p.tab('write'); await wait(200);
    /* 範囲から「文」の区間を作り、文字を付ける */
    await p.drag(await spot(p, .2), await spot(p, 1.2)); await p.push('#lbl .btn.pri'); eq(await p.ev(() => document.activeElement.id), 'label'); await p.type('愛'); let t = (await state(p)).recs[0].tiers; eq(t[0].l, ['', '愛', '']); near(t[0].b[0], .2); near(t[0].b[1], 1.2);
    /* 「音」の層へ。入力の表を同じ画面から使う */
    await p.key('Alt+Down'); await p.key('Alt+Down'); await p.drag(await spot(p, .2), await spot(p, .6)); await p.key('Enter'); await p.ev(() => { for (const s of ['a', '̃', 'ː']) document.querySelector(`#palwr #pbox [data-s="${s}"]`).click(); }); t = (await state(p)).recs[0].tiers; eq(t[2].l, ['', 'a\u0303ː', '']); await p.key('Backspace'); await p.key('Backspace'); eq((await state(p)).recs[0].tiers[2].l[1], ''); await p.key('Ctrl+Z'); ok((await state(p)).recs[0].tiers[2].l[1].startsWith('a'));
    await p.key('Escape'); await p.click(...await spot(p, .8)); await p.key('Enter'); await p.click(...await tierSpot(p, 1, 2)); await p.dbl(...await tierSpot(p, 1, 2)); await p.type('i'); eq((await state(p)).recs[0].tiers[2].l.length, 4); eq((await state(p)).recs[0].tiers[2].l[3], 'i');
    /* 境目をドラッグで動かす。「文」と「音」のそろった境目は一緒に動き、Alt なら 1 つだけ */
    const b0 = (await state(p)).recs[0].tiers; near(b0[0].b[0], b0[2].b[0], 1e-9, 'そろっている'); await p.key('Escape'); await p.drag(await tierSpot(p, b0[2].b[0], 2), await tierSpot(p, .3, 2)); t = (await state(p)).recs[0].tiers; near(t[2].b[0], .3); eq(t[0].b[0], t[2].b[0]); eq(t[2].l, b0[2].l);
    await p.drag(await tierSpot(p, t[2].b[0], 2), await tierSpot(p, .4, 2), { mods: 1 }); t = (await state(p)).recs[0].tiers; near(t[2].b[0], .4); near(t[0].b[0], .3);
    await p.drag(await tierSpot(p, t[2].b[0], 2), await tierSpot(p, 1.1, 2)); t = (await state(p)).recs[0].tiers; ok(t[2].b[0] < t[2].b[1], 'となりの境目は越えない'); await p.key('Ctrl+Z'); near((await state(p)).recs[0].tiers[2].b[0], .4);
    /* 書き出し */
    let f = await exported(p, 'Praat（TextGrid）'); eq(f.name, 'あい.TextGrid'); const g = readTextGrid(f.buf.toString('utf8')); eq(g.tiers.map(t => t.name), ['文', '語', '音']); eq(g.tiers[2].intervals.at(-1).text, 'i'); near(g.xmax, 1.4, 1e-6); f = await exported(p, 'テキスト（TXT）'); ok(f.buf.toString().includes('愛') && f.buf.toString().includes('［音］')); f = await exported(p, '区間ごと'); const r = f.buf.toString().split('\r\n').map(l => l.split(',')).find(l => l[0] === '音' && l[1] === 'i'); near(+r[5], 130, 1.5);
    const n = await count(p); await p.menu('export', '声紋の図（PNG・SVG）…'); await p.ev(() => [...document.querySelectorAll('dialog .chip')].find(b => b.textContent === 'SVG').click()); ok(await p.ev(() => document.querySelector('dialog input').checked)); await p.push('dialog .btn.pri'); f = await after(p, n); ok(f.buf.toString().includes('>愛</text>'), '図に層が入る');
    await p.shot('write'); /* 境目を消す */
    await p.click(...await spot(p, .8)); await p.key('Delete'); eq((await state(p)).recs[0].tiers[2].b.length, 2);
    /* 「音」の母音をまとめて母音の図へ */
    await p.tab('look'); await p.ev(() => [...document.querySelectorAll('#vow .btn')][0].click()); await wait(100); ok(await p.ev(() => document.querySelectorAll('.vl').length) >= 1);
    /* 閉じて開き直しても残る */
    await p.saved(); const was = await state(p); await p.reload(); eq(await state(p), was); await analyzed(p); ok((await p.ev(() => document.querySelectorAll('.cv2').length)) === 1); eq(p.errors, []);
  },
  /* 録音：補正を切って頼む・切れなければ知らせる・止めると残る・途中で閉じても残る */
  async record(B) {
    const p = await open(B, {}, { pre: mic() }); await p.tab('look'); await p.push('#rec'); await p.until(() => !document.querySelector('#recbar').hidden); const a = await p.ev(() => window.__asked.audio); eq([a.echoCancellation, a.noiseSuppression, a.autoGainControl], [false, false, false]); await len(p, 1.5); eq(await p.text('#recmsg'), ''); await p.push('#recstop'); await analyzed(p);
    await p.key('Tab'); const [x, y] = await spot(p, .7, .5); await p.click(x, y); ok(/F0 (219|220)\./.test(await p.text('.read')), await p.text('.read')); await p.saved(); let D = await state(p); eq(D.recs.length, 1); ok(D.recs[0].dur > 1.2 && D.recs[0].note === '', JSON.stringify(D.recs[0])); 
    /* 2 回目は、録音している途中でページを閉じる */
    await p.push('#rec'); await p.until(() => !document.querySelector('#recbar').hidden); await len(p, 2.4); await p.reload(); await analyzed(p); D = await state(p); eq(D.recs.length, 2, '途中の録音が残る'); ok(D.recs[1].name.startsWith('途中で閉じた録音') && D.recs[1].dur >= 1, JSON.stringify(D.recs[1])); await p.saved(); await p.reload(); eq((await state(p)).recs.length, 2, '2 重にならない'); eq(p.errors, []);
    const q = await open(B, {}, { pre: mic({ echoCancellation: true, autoGainControl: true }) }); await q.ev(() => document.querySelector('#take')?.click()); await wait(700); await q.ready(); await q.push('#rec'); await q.until(() => !document.querySelector('#recbar').hidden); await len(q, .4); ok((await q.text('#recmsg')).includes('反響の除去・音量の自動調整を切れませんでした')); await q.push('#recstop'); await q.until(() => document.querySelector('.shd .nt')); ok((await q.text('.shd .nt')).includes('入ったまま')); eq(q.errors, []);
    ok(!(await p.ev(() => document.querySelector('#gone').hidden)), 'もう一方のタブは止まる');
    /* マイクが使えないとき */
    await q.ev(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('x', 'NotAllowedError'); }; }); await q.push('#rec'); await wait(100); ok((await q.ev(() => window.__said.at(-1))).includes('許可')); eq(await q.ev(() => document.querySelector('#rec').getAttribute('aria-pressed')), 'false');
  },
  /* 作業用ファイル：書き出し、すべて消し、読み込んで元に戻る */
  async project(B) {
    const p = await open(B); await p.click('#text'); await p.type('ɕimbɯɴ'); await drop(p, '新聞.wav', b64(vowel(MALE.a, 120, .5, FS))); await analyzed(p); await p.saved(); const was = await state(p); const n = await count(p); await p.key('Ctrl+S'); const f = await after(p, n); ok(/^Phonara \d{4}-\d\d-\d\d\.phonara$/.test(f.name));
    await p.menu('mfile', 'すべて消して始めからにする…'); await p.push('dialog .btn.warn'); await wait(80); eq((await state(p)).recs, []); eq(await p.val('#text'), ''); ok(await p.ev(() => !!document.querySelector('.none'))); await p.key('Ctrl+Z'); eq((await state(p)).recs.length, 1); await analyzed(p); await p.key('Ctrl+Shift+Z'); await p.saved(); await p.reload();
    eq(await p.ev(async () => (await import('/phonara/js/store.js')).audioIds()), [], '消した録音の音は、次に開いたとき片付く'); await drop(p, f.name, f.b64); await analyzed(p); let D = await state(p); eq([D.text, D.recs[0].name, D.recs[0].dur], [was.text, '新聞', was.recs[0].dur]);
    await drop(p, f.name, f.b64); await p.until(() => document.querySelector('dialog')); await p.ev(() => [...document.querySelectorAll('dialog .btn')].find(b => b.textContent === '今の内容に足す').click()); await p.until(() => document.querySelectorAll('.rl').length === 2); D = await state(p); eq(new Set(D.recs.map(r => r.id)).size, 2);
    await drop(p, '壊れ.phonara', Buffer.from('PHONARA1xxxxxx').toString('base64')); await drop(p, 'ちがう.mp3', Buffer.from('not audio').toString('base64')); await wait(400); const said = await p.ev(() => window.__said); ok(said.some(s => s.includes('作業用ファイルとして読めません')) && said.some(s => s.includes('音声として読めません')), said.join()); eq((await state(p)).recs.length, 2);
    ok(await p.ev(async () => (await indexedDB.databases()).every(d => d.name.startsWith('phonara')) && Object.keys(localStorage).every(k => k.startsWith('phonara.')))); eq(p.errors, []);
  },
};
await run(T);
