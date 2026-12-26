// 色の一覧・強調・コピー・採取・読みやすさ・取り消し
import { pic, now, clip, calm, FIVE, wait } from '../lib.mjs';
const said = p => p.ev(() => __said.splice(0)), at = (p, x, y) => p.ev((x, y) => { const r = cv.getBoundingClientRect(); return [r.left + r.width * x, r.top + r.height * y]; }, x, y), hexes = async p => (await now(p)).colors.map(c => c.hex);
const seen = (p, x, y) => p.ev((x, y) => '#' + [...cv.getContext('2d').getImageData(Math.floor(cv.width * x), Math.floor(cv.height * y), 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''), x, y);
export default {
  async 一覧とテーマ(R, open) {
    const p = await open(); await pic(p, FIVE); const s = await now(p); R.eq('5 色', [...await hexes(p)].sort(), FIVE.map(f => f[0]).sort()); R.eq('広・鮮', [s.colors[s.theme.wide].hex, s.colors[s.theme.vivid].hex], ['#d8d4cc', '#e0202a']); R.is('和は別の色', ![s.theme.wide, s.theme.vivid, null].includes(s.theme.calm)); R.eq('印', await p.ev(() => $$('#cl .ms span').map(e => e.textContent).sort().join('')), [...'広鮮和'].sort().join(''));
    await pic(p, [['#444444', 0, 0, 1, 1], ['#bbbbbb', 0, 0, .4, 1]]); R.is('鮮やかな色がない写真', await p.ev(() => $('#t3').textContent.includes('鮮やかな色はありません')));
  },
  async 強調(R, open) {
    const p = await open(); await pic(p, FIVE); const i = (await hexes(p)).indexOf('#e0202a');
    await p.click(`#cl .cr:nth-child(${i + 1}) .pc`); R.eq('選んだ色は残る', await seen(p, .52, .55), '#e0202a'); const g = await seen(p, .1, .5); R.is('ほかは灰色', Math.abs(parseInt(g.slice(1, 3), 16) - parseInt(g.slice(5, 7), 16)) < 6 && g !== '#1f4d5c', g);
    await p.key('Escape'); R.eq('Esc で戻る', await seen(p, .1, .5), '#1f4d5c'); await p.key('Down'); R.eq('↓ で 1 色目', await p.ev(() => sel), 0); await p.key('Up'); R.eq('↑ で最後', await p.ev(() => sel), 4); await p.click('#t3 .tb'); R.eq('候補からも選べる', await p.ev(() => sel), 0); await p.click('#t3 .tb'); R.eq('もう一度で外れる', await p.ev(() => sel), null);
  },
  async コピー(R, open) {
    const p = await open(); await clip(p); await pic(p, FIVE); const i = (await hexes(p)).indexOf('#1f4d5c') + 1, c = () => p.ev(() => __clip.splice(0));
    for (const [m, v] of [['hex', '#1f4d5c'], ['rgb', 'rgb(31, 77, 92)'], ['hsl', 'hsl(194.8, 49.6%, 24.1%)']]) { await p.click(`#fm [data-v=${m}]`); await p.click(`#cl .cr:nth-child(${i}) .cd`); R.eq(m, await c(), [v]); }
    R.eq('知らせ', (await said(p)).at(-1), 'hsl(194.8, 49.6%, 24.1%) をコピーしました'); await p.click('#cpAll'); R.eq('すべての HEX', await c(), [(await hexes(p)).join(' ')]);
    await p.click(`#cl .cr:nth-child(${i}) .pc`); await p.key('Ctrl+C'); R.eq('Ctrl+C', await c(), ['hsl(194.8, 49.6%, 24.1%)']); await p.ev(() => { navigator.clipboard.writeText = () => Promise.reject(1); }); await said(p); await p.click('#cpAll'); R.is('コピーできないとき', (await said(p))[0].startsWith('コピーできませんでした'));
  },
  async 色数(R, open) {
    const p = await open(); await p.ev(async () => { const c = new OffscreenCanvas(600, 400), x = c.getContext('2d'); for (let i = 0; i < 16; i++) { x.fillStyle = `hsl(${i * 47 % 360} ${40 + i * 3}% ${20 + i * 4}%)`; x.fillRect(i % 4 * 150, Math.floor(i / 4) * 100, 150, 100); } await openPhoto(new File([await c.convertToBlob()], 'x.png')); });
    R.eq('初めは 8 色', (await now(p)).colors.length, 8); const before = await hexes(p); await p.click('#cR'); for (let i = 0; i < 2; i++) await p.key('Left'); const n = (await now(p)).count; R.is('← で減る', n < 8, n); R.is('新しい色は出ない', (await hexes(p)).every(h => before.includes(h)));
    await p.fill('#cN', '１２'); R.eq('全角の数字', (await now(p)).colors.length, 12); await p.fill('#cN', '99'); R.eq('上限', (await now(p)).count, 12); await p.fill('#cN', 'x'); R.eq('読めない入力', await p.ev(() => $('#cN').value), '12'); await p.dbl('#cnt label'); R.eq('ダブルクリックで 8', (await now(p)).count, 8); R.eq('元の色に戻る', await hexes(p), before);
    await p.key('Ctrl+Z'); R.eq('取り消し', (await now(p)).count, 12); await p.key('Ctrl+Shift+Z'); R.eq('やり直し', (await now(p)).count, 8); await pic(p, FIVE); R.eq('次の写真にも色数を使う', (await now(p)).count, 8);
  },
  async 色を採る(R, open) {
    const p = await open(); await pic(p, FIVE); await p.move(...await at(p, .1, .5)); R.eq('拡大鏡', await p.ev(() => [$('#loupe').hidden, $('#loupe span').textContent]), [false, '#1f4d5c']);
    await p.click(...await at(p, .1, .5)); await p.click(...await at(p, .7, .5)); let s = await now(p); R.eq('2 色', s.picks.map(c => c.hex), ['#1f4d5c', '#6a8f4e']); R.is('場所', Math.abs(s.picks[0].x - .1) < .01 && Math.abs(s.picks[0].y - .5) < .01, s.picks[0]); R.eq('写真に印', await p.ev(() => $$('.mk').length), 2);
    await said(p); await p.click(...await at(p, .1, .3)); R.eq('同じ色は足さない', [(await now(p)).picks.length, await said(p)], [2, ['#1f4d5c は、もう採っています']]);
    await p.click('#oS [data-v="11"]'); await p.click(...await at(p, .3, .3)); R.is('境目は平均', !FIVE.some(f => f[0] === s.hex) && !['#1f4d5c', '#d8d4cc'].includes((await now(p)).picks[2]?.hex), (await now(p)).picks[2]); await p.key('Delete'); R.eq('Delete で外す', (await now(p)).picks.length, 2);
    await p.key('Ctrl+Z'); R.eq('取り消し', (await now(p)).picks.length, 3); await p.click('#pl .cr:nth-child(1) .ib'); R.eq('外すボタン', (await now(p)).picks[0].hex, '#6a8f4e'); R.eq('色と割合は変わらない', (await now(p)).colors, s.colors);
    await p.ev(() => { for (let i = 0; i < 20; i++) take({ hex: '#0000' + (16 + i).toString(16), x: 1, y: 1 }); }); R.eq('12 色まで', (await now(p)).picks.length, 12); await p.click(...await at(p, .52, .55)); R.is('一杯のとき', (await said(p)).at(-1).startsWith('採った色は 12 色までです'));
  },
  async 読みやすさ(R, open) {
    const p = await open(), t = () => p.ev(() => [$('#cxR').textContent, $('#cxG').textContent]); await pic(p, [['#ffffff', 0, 0, 1, 1], ['#767676', 0, 0, .3, 1], ['#777777', 0, 0, .001, .001]]); R.eq('初めは最も読みやすい組', await t(), ['21.00', 'AAA']);
    await p.click('#cxI [data-h="#767676"]'); R.eq('4.54 は AA', await t(), ['4.54', 'AA']); await p.click('#cxW'); R.eq('入れ替えても同じ', [await t(), await p.ev(() => $('#cxV').style.background)], [['4.54', 'AA'], 'rgb(118, 118, 118)']);
    await p.key('2'); R.eq('表の大きさ', await p.ev(() => [$$('#mx tbody tr').length, $$('#mx td button').length]), [3, 6]); await p.click('#mx [data-p="#000000#767676"]'); R.eq('表から選ぶ', [await t(), await p.ev(() => ctr)], [['4.62', 'AA'], { ink: '#000000', bg: '#767676' }]); await p.click('#aaOnly'); R.is('AA 以上だけ', await p.ev(() => $('#mx').classList.contains('aaonly'))); await p.key('1'); R.is('写真に戻る', await p.ev(() => $('#mx').hidden && !$('#ph').hidden));
  },
  async 写真の読み込みも取り消せる(R, open) { const p = await open(); await pic(p, FIVE, { name: 'a.png' }); for (const [n, c] of [['b', '#2f6fb0'], ['c', '#d94f30'], ['d', '#101010']]) await pic(p, [[c, 0, 0, 1, 1]], { name: n + '.png' }); for (const n of ['c', 'b', 'a']) { await p.key('Ctrl+Z'); await wait(120); const h = await seen(p, .1, .5), w = { a: '#1f4d5c', b: '#2f6fb0', c: '#d94f30' }[n]; R.is(n + ' に戻る', (await now(p)).name === n && [1, 3, 5].every(i => Math.abs(parseInt(h.slice(i, i + 2), 16) - parseInt(w.slice(i, i + 2), 16)) <= 2), h); /* 縮小画像は、色が 1 ほど変わる */ } R.is('古いものは縮小画像から', (await now(p)).low); await p.key('Ctrl+Y'); await wait(100); R.eq('やり直し', (await now(p)).name, 'b'); await calm(p); },
};
