// node atelia/tests/perf.mjs [回数]　… 前の版（lib.mjs の BASE）と今の版の速さを、同じ条件で交互に測って比べる
process.env.GPU = '1';
const { start, wait } = await import('./lib.mjs');
const times = +process.argv[2] || 2, B = await start(), sum = { 前: {}, 今: {} };
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  for (let i = 0; i < times; i++) for (const [who, url] of [['前', '/__base/atelia/'], ['今', '/atelia/']]) {
    const p = await B.open('/blank'), S = sum[who], put = (k, v) => (S[k] ||= []).push(+v.toFixed(1));
    await p.goto(url); await wait(600);
    put('起動（読み込みから操作できるまで）', await p.ev(() => performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd));
    await p.ev(async () => { await import('/atelia/tests/bench.js?' + Math.random()); });
    const r = await p.ev('(async()=>JSON.stringify(await window.bench.run()))()');
    for (const [k, v] of Object.entries(JSON.parse(r))) { put(k + '：全体を描く', v.full); put(k + '：動かす', v.cachedTop); if (v.diffTop.over2 > 0 && !k.startsWith('adj')) put(k + '：キャッシュの違い', v.diffTop.max); }
    for (const kind of ['plain', 'fx', 'adj']) { // 拡大縮小と、書き出し
      await p.ev(`(async()=>{await __bench('${kind}');fitAll()})()`);
      put(kind + '：拡大縮小', await p.ev(() => { const t = []; for (let i = 0; i < 16; i++) { zoomAt(i % 2 ? 1.1 : .92, 500, 400); const a = performance.now(); __frame(); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[8]; }));
      put(kind + '：PNG を書き出す', await p.ev(async () => { const t = []; for (let i = 0; i < 3; i++) { const a = performance.now(), c = await renderWarm(() => renderArtboardCanvas(artboards()[0], 1, false, null)); c.getContext('2d').getImageData(0, 0, 1, 1); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[1]; }));
    }
    await p.close();
  }
} finally { await B.stop(); }
console.log('ミリ秒（中央値）\t前\t今\t比');
for (const k in sum.今) { const a = med(sum.前[k] || [NaN]), b = med(sum.今[k]); console.log([k, a, b, (b / a).toFixed(2)].join('\t')); }
