/* 「分析」の画面のテスト。node phonara/tests/look.mjs [組の名前…] */
import assert from 'node:assert/strict';
import { run, open, wait } from './lib.mjs';
import { b64, speech, drop, analyzed, spot, exported, after, count, FS } from './media.mjs';
import { MALE, FEMALE, join, vowel, noise } from './synth.mjs';
const eq = assert.deepEqual, ok = assert.ok, near = (a, b, r = .1, m = '') => ok(Math.abs(a / b - 1) < r, `${m} ${a}（正しくは ${b}）`);
const cells = p => p.ev(() => Object.fromEntries([...document.querySelectorAll('#vals tbody tr')].map(r => [r.children[0].textContent, [...r.children].slice(1).map(c => parseFloat(c.textContent))])));

const T = {
  /* 押した位置の値・範囲の平均・設定・書き出し */
  async values(B) {
    const p = await open(B); await drop(p, '私の声.wav', b64(speech())); await analyzed(p);
    await p.click(...await spot(p, .4, .4)); let v = await cells(p); near(v['時刻'][0], .4, .01); near(v['周波数'][0], 3000, .02, '周波数'); near(v.F0[0], 120, .01, 'F0'); near(v.F1[0], 730, .1); near(v.F2[0], 1200, .1); near(v.F3[0], 2500, .1);
    await p.click(...await spot(p, .7, .4)); v = await cells(p); ok(v.F0[0] == null && v.F1[0] == null, '無音の所は値なし'); ok((await p.text('.read')).includes('F0 —'));
    await p.drag(await spot(p, .9, .5), await spot(p, 1.1, .5)); v = await cells(p); near(v['長さ'][0], .2, .03); near(v['F0 の平均'][0], 130, .01); near(v['F1 の平均'][0], 280, .1); near(v['F2 の平均'][0], 2250, .1); ok((await p.text('.est')).includes('推定'));
    /* 選んだ範囲だけを再生し、終わると止まる */
    await p.key('Space'); await wait(60); eq(await p.ev(async () => { const { playing } = await import('/phonara/js/rec.js'), q = playing(); return q && [Math.round(q.t * 10) / 10 >= .9, q.t < 1.11]; }), [true, true]); eq(await p.text('#play'), '止める'); await p.until(() => document.querySelector('#play').textContent === '範囲を再生');
    /* 端をつかんで伸ばす・Esc で外す・キーで動かす */
    await p.drag(await spot(p, 1.1, .5), await spot(p, 1.15, .5)); near((await cells(p))['長さ'][0], .25, .04); await p.key('Escape'); eq(await cells(p), {}); await p.key('Right'); ok((await cells(p))['時刻'][0] > 0); await p.key('Shift+Right'); ok((await cells(p))['長さ'][0] > 0);
    /* 拡大しても、位置と値が合う */
    await p.click(...await spot(p, .4, .4)); await p.key('+'); await p.key('+'); await wait(250); await p.click(...await spot(p, .45, .4)); v = await cells(p); near(v['時刻'][0], .45, .005); await p.key('0');
    /* 探す範囲を変えると、測り直す */
    await p.ev(() => { const b = [...document.querySelectorAll('.grp')].find(b => b.textContent.startsWith('設定')); if (b.getAttribute('aria-expanded') === 'false') b.click(); }); const num = (l, v) => p.ev((l, v) => { const i = document.querySelector(`.nf input[aria-label^="${l}"]`); i.focus(); i.value = v; i.dispatchEvent(new Event('change')); i.blur(); }, l, v);
    await num('下限', 150); await wait(50); await analyzed(p); { const q = (await cells(p)).F0[0]; ok(q == null || q >= 150); }; await num('下限', 480); eq(await p.val('.nf input[aria-label^="下限"]'), '150', '上限を越える下限は受け付けない'); await num('下限', 75); await analyzed(p);
    await p.ev(() => [...document.querySelectorAll('#panel .chip')].find(b => b.textContent.startsWith('5,000')).click()); await wait(50); await analyzed(p); ok((await p.text('#legend')).includes('5000Hz')); near((await cells(p)).F0[0], 120, .01);
    await p.ev(() => [...document.querySelectorAll('#lbar .chip')].find(b => b.textContent === '狭帯域').click()); await wait(400);
    /* CSV：時刻ごと・区間ごと。Excel 用の印と、測った設定が入る */
    let f = await exported(p, '時刻ごと'); eq(f.name, '私の声 時刻ごと.csv'); let t = f.buf.toString('utf8'); ok(t.startsWith('\ufeff時刻(秒),F0(Hz)')); let r = t.trim().split('\r\n').map(l => l.split(',')); near(+r.find(x => x[0] === '0.4')[1], 120, .01); eq(r.find(x => x[0] === '0.7')[1], ''); ok(t.includes('測定値は推定') && r[1][8] === '5000');
    f = await exported(p, '区間ごと'); ok(f.buf.toString().includes('押した位置')); eq(p.errors, []);
  },
  /* 図の書き出し。PNG の大きさと中身、SVG の形 */
  async pictures(B) {
    const p = await open(B); await drop(p, '図.wav', b64(speech())); await analyzed(p); await p.click(...await spot(p, .4, .4)); await p.drag(await spot(p, .3, .5), await spot(p, .5, .5));
    const save = async (label, kind) => { const n = await count(p); await p.menu('export', label); await p.ev(k => [...document.querySelectorAll('dialog .chip')].find(b => b.textContent === k).click(), kind); await p.push('dialog .btn.pri'); return after(p, n); };
    let f = await save('声紋の図（PNG・SVG）…', 'PNG'); eq(f.name, '図.png'); eq(f.buf.subarray(1, 4).toString(), 'PNG'); eq([f.buf.readUInt32BE(16), f.buf.readUInt32BE(20)], [2000, 808]);
    f = await save('声紋の図（PNG・SVG）…', 'SVG'); const s = f.buf.toString(), bare = s.replace(/base64,[^"]+/g, ''); ok(s.includes('<image ') && s.includes('data:image/png;base64,') && s.includes('<path') && !/NaN|undefined|Infinity/.test(bare)); eq(await p.ev(s => { const d = new DOMParser().parseFromString(s, 'image/svg+xml'); return [d.querySelector('parsererror') == null, d.documentElement.getAttribute('width')]; }, s), [true, '1000']);
    ok(await p.ev(s => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth === 1000); i.onerror = () => r(false); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); }), s), '絵として開ける');
    await p.push('#vals ~ *, .pacts .btn'); await p.push('dialog .key[title*="前舌広母音"]'); await wait(80); f = await save('母音の図（PNG・SVG）…', 'SVG'); ok(f.buf.toString().includes('>a</text>'), '母音の記号'); f = await save('母音の図（PNG・SVG）…', 'PNG'); eq(f.buf.readUInt32BE(16), 1560);
    f = await exported(p, '母音の図の値'); ok(/\r\na,図,7\d\d/.test(f.buf.toString()));
    f = await exported(p, '全体'); eq(f.name, '図.wav'); eq([f.buf.readUInt32LE(24), f.buf.readUInt16LE(34), f.buf.length], [FS, 16, 44 + FS * 1.4 * 2]); f = await exported(p, '選んだ範囲'); near((f.buf.length - 44) / 2 / FS, .2, .05); eq(p.errors, []);
  },
  /* 2 つ並べる・母音の図で重ねる・図の向き */
  async compare(B) {
    const p = await open(B); await drop(p, '手本.wav', b64(speech(FEMALE, 1.7))); await analyzed(p); await drop(p, '自分.wav', b64(join(speech(MALE), new Float32Array(FS)))); await p.until(() => document.querySelector('.shd .sel')?.selectedOptions[0].textContent === '自分'); await analyzed(p);
    await p.push('#two'); await analyzed(p); eq(await p.ev(() => [...document.querySelectorAll('.shd .sel')].map(s => s.selectedOptions[0].textContent)), ['自分', '手本']);
    const views = () => p.ev(async () => (await import('/phonara/js/lab.js')).shownSlots().map(s => s.view.t1 - s.view.t0)); let v = await views(); near(v[0], v[1], .001, '時間の幅'); await p.click(...await spot(p, .4, .5, 0)); await p.key('+'); await wait(100); v = await views(); near(v[0], v[1], .001); near(v[0], 1.2, .01);
    await p.key('0'); await wait(200); for (const i of [0, 1]) { await p.drag(await spot(p, .3, .3, i), await spot(p, .5, .3, i)); await p.push('#vals .btn'); await p.push('dialog .key[title*="前舌広母音"]'); await wait(50); }
    const c = await cells(p); near(c['F0 の平均'][0], 120, .01); near(c['F0 の平均'][1], 204, .01);
    for (const i of [0, 1]) { await p.drag(await spot(p, .9, .3, i), await spot(p, 1.1, .3, i)); await p.push('#vals .btn'); await p.push('dialog .key[title*="前舌狭母音"]'); await wait(50); }
    eq(await p.ev(() => [document.querySelectorAll('.vl').length, new Set([...document.querySelectorAll('#vfig text')].filter(t => 'ai'.includes(t.textContent)).map(t => t.getAttribute('fill'))).size]), [4, 2], '録音ごとに色が違う');
    /* i は a より左上（F1 は下ほど、F2 は左ほど大きい） */
    const xy = await p.ev(() => Object.fromEntries([...document.querySelectorAll('#vfig text')].filter(t => 'ai'.includes(t.textContent)).map(t => [t.textContent, [+t.getAttribute('x'), +t.getAttribute('y')]]))); ok(xy.i[0] < xy.a[0] && xy.i[1] < xy.a[1], JSON.stringify(xy));
    await p.shot('compare'); await p.key('Ctrl+Z'); eq(await p.ev(() => document.querySelectorAll('.vl').length), 3);
    /* 録音を消しても戻せる */
    await p.ev(() => document.querySelector('.rl .del').click()); await wait(100); eq(await p.ev(() => document.querySelectorAll('.rl').length), 1); await p.key('Ctrl+Z'); await wait(200); eq(await p.ev(() => document.querySelectorAll('.rl').length), 2); eq(p.errors, []);
  },
  /* 30 秒の録音を分析している間も、画面が動く。別の処理が 1 コマも止まらないことを確かめる */
  async busy(B) {
    const p = await open(B), one = join(vowel(MALE.a, t => 100 + 30 * t, .8, FS), noise('white', .2, FS, 1, .02)); await drop(p, '30秒.wav', b64(join(...Array(30).fill(one)))); await p.until(() => document.querySelector('.prog') && !document.querySelector('.prog').hidden);
    const r = await p.ev(async () => {
      const gaps = []; let worst = 0, n = 0, last = performance.now(), on = true; const beat = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; n++; if (on) setTimeout(beat, 0); }; beat(); const lag = []; const busy = () => !document.querySelector('.prog').hidden, t0 = performance.now(); let k = 0;
      while (busy() && performance.now() - t0 < 40000) { const a = performance.now(); document.querySelector(`.tabs3 [data-tab=${['input', 'look'][k++ % 2]}]`).click(); if (k % 2) document.querySelector('#pbox [data-s="p"]').click(); await new Promise(r => setTimeout(r)); lag.push(performance.now() - a); gaps.push(performance.now() - a); await new Promise(r => setTimeout(r, 30)); }
      on = false; return { worst, n, k, time: performance.now() - t0, lag: Math.max(...lag), mid: gaps.sort((a, b) => a - b)[gaps.length >> 1], text: document.querySelector('#text').value.length };
    }); console.log('  30 秒の分析', Math.round(r.time), 'ms。その間に', r.k, '回操作。いちばん長い引っかかり', Math.round(r.worst), 'ms、操作への反応は中央値', Math.round(r.mid), 'ms・最大', Math.round(r.lag), 'ms'); ok(r.k >= 5 && r.text >= 2, JSON.stringify(r)); ok(r.mid < 150 && r.lag < 1000, JSON.stringify(r)); eq(p.errors, []);
  },
};
await run(T);
