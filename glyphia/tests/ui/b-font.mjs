import { make, line, info, saved, fill, soon } from '../kit.mjs';
import { readFont } from '../readfont.mjs';
import { E } from '../load.mjs';
const TEXT = 'ABCHabcn019あいうえおアイウロの、。「」ー';
const made = async (p, i = 0) => new Uint8Array(await p.ev(async i => [...new Uint8Array(await __made[i].arrayBuffer())], i));
export default {
  async '試し書き：書き出しと同じ字幅で並び、足りない字が分かる'(R, open) {
    const p = await make(open); await fill(p, TEXT); await p.key('3'); await soon(p, () => inFont.size > 20);
    await p.click('#tText'); await p.key('Ctrl+A'); await p.type('AあB漢ん'); await soon(p, () => document.querySelector('#tMir').textContent === 'AあB漢ん');
    R.eq('足りない字だけに印が付く', await p.ev(() => [...document.querySelectorAll('#tMir i')].map(e => e.textContent)), ['漢ん']); R.eq('範囲にない字と、まだの字を分ける', await p.ev(() => [...document.querySelectorAll('#pB .miss')].map(e => e.textContent.trim())), ['ん', '漢']);
    const w = await p.ev(() => { setTest({ size: 400 }); const s = document.createElement('span'); s.style.cssText = 'position:absolute;white-space:pre;letter-spacing:0;font:400px ' + document.querySelector('#vTest').style.getPropertyValue('--tf'); document.body.append(s); const out = [...'ABCHabcn019あいう、。「'].map(c => { s.textContent = c; const cp = c.codePointAt(0); return [c, s.getBoundingClientRect().width / .4, metrics(cp, G(cp), A.doc.def).adv]; }); s.remove(); return out; });
    R.is('画面の字幅が作品の字幅と同じ', w.every(([, a, b]) => Math.abs(a - b) < .2), w.filter(([, a, b]) => Math.abs(a - b) >= .2));
    R.is('上の入力欄と下の文字の高さが同じ', await p.ev(() => { const a = document.querySelector('#tText'), b = document.querySelector('#tMir'); return Math.abs(a.scrollHeight - b.scrollHeight) <= 1 && a.clientWidth === b.clientWidth; }));
    await p.click('#mA'); R.is('足りない字を範囲に足せる', await p.ev(() => A.doc.set.add.includes('漢'.codePointAt(0)))); await p.click('#pB .miss [data-k="6F22"]'); await line(p, [[200, 200], [800, 700]]);
    await p.key('3'); await soon(p, () => inFont.has(0x6f22)); R.eq('書いた字が、試し書きに入る', await p.ev(() => [...document.querySelectorAll('#tMir i')].map(e => e.textContent)), ['ん']);
    await p.click('#tMulti'); R.eq('大きさを並べる', await p.ev(() => [...document.querySelectorAll('.trow p')].map(e => e.style.fontSize)), ['12px', '16px', '24px', '48px', '96px']);
  },
  async '書き出し：名前を確かめ、作品どおりの OTF になる'(R, open) {
    const p = await make(open, { title: '手書き' }); await p.click('#eExport'); R.is('字がなければ書き出せない', await p.ev(() => !dlg.open && __said.some(t => /まだ、形のある字がありません/.test(t))));
    await fill(p, TEXT); await p.ev(() => commit('x', { glyphs: { '0041': { ...G(65), flag: 1 } }, kern: [[66, 67, -120], [0x3042, 0x3044, -55], [0x3042, 66, -40]] })); await p.key('Ctrl+E'); R.eq('英字の名前が空なら、そこから入力できる', await p.ev(() => document.activeElement.id), 'xA'); await p.click('#dlg button[type=submit]');
    R.is('英字の名前がないと止まる', /英字の名前を入れて/.test(await p.ev(() => dlg.textContent)) && await p.ev(() => document.activeElement.id === 'xA')); await p.type('あ'); await p.click('#dlg button[type=submit]'); R.is('日本語は使えない', /英字で始まる/.test(await p.ev(() => dlg.textContent)));
    await p.fill('#xA', 'My Hand'); await p.fill('#xB', '書いた人'); await p.ev(() => { document.querySelector('#xL').value = 'free'; document.querySelector('#xL').dispatchEvent(new Event('change', { bubbles: true })); }); await p.click('#xS'); await p.click('#dlg button[type=submit]'); await soon(p, () => __made.length === 1 && /入れかた/.test(dlg.textContent));
    const f = readFont(await made(p)), W = await p.ev(s => Object.fromEntries([...s].map(c => { const cp = c.codePointAt(0); return [cp, metrics(cp, G(cp), A.doc.def).adv]; })), TEXT);
    R.eq('ファイル名', await p.ev(() => __made[0].name), 'MyHand-Regular.otf'); R.eq('壊れていない', f.bad, []); R.eq('名前', [f.names.en1, f.names.ja1, f.names.ja9, f.names.ja13, f.names.en6], ['My Hand', '手書き', '書いた人', E.LICENSES.free.text, 'MyHand-Regular']);
    R.is('除いた字のほかは、全部入る', [...TEXT].every(c => f.map.has(c.codePointAt(0)) === (c !== 'A'))); R.is('字幅が作品と同じ', Object.entries(W).every(([c, a]) => +c === 65 || f.adv[f.map.get(+c)] === a)); R.eq('カーニング', [...f.kern.values()].sort((a, b) => a - b), [-120, -55, -40]);
    await p.key('Escape'); await saved(p); await p.click('#eExport'); R.eq('中身が同じなら、版番号はそのまま', await p.ev(() => document.querySelector('#xV').value), '1.000'); await p.key('Escape');
    await fill(p, 'Z'); await p.click('#eExport'); R.eq('変えたら、版番号を上げる案を出す', await p.ev(() => document.querySelector('#xV').value), '1.001'); await p.click('#dlg button[type=submit]'); await soon(p, () => __made.length === 2); const g = readFont(await made(p, 1)); R.eq('2 回目の版', [g.names.en5, g.map.has(65)], ['Version 1.001', true]);
  },
  async '書き出す前の確かめ：食い違いがあれば見つける'(R, open) {
    const p = await make(open); await fill(p, 'ABあい');
    R.eq('正しいフォントは通る', await p.ev(async () => { const f = fontInput(A.doc); return verifyFont(makeOTF(f), f); }), []);
    R.eq('字幅の違いを見つける', await p.ev(async () => { const f = fontInput(A.doc), b = makeOTF(f), g = { ...f, glyphs: f.glyphs.map(q => q.cps[0] === 0x3042 ? { ...q, adv: 990 } : q) }; return verifyFont(b, g); }), ['あ']);
    R.eq('カーニングの違いを見つける', await p.ev(async () => { const f = fontInput(A.doc), b = makeOTF(f), i = c => f.glyphs.findIndex(g => g.cps[0] === c); return verifyFont(b, { ...f, kern: [[i(65), i(66), -50]] }); }), ['AB']);
    R.eq('壊れたファイルを見つける', await p.ev(async () => { const f = fontInput(A.doc), b = makeOTF(f); return verifyFont(b.slice(0, 200), f); }), ['フォントを読み込めません']);
  },
};
