// ガイドの画像（guide-img/）を撮り直す（node scanscore/tools/guide-shots.mjs）。
// guide.html の「見本で練習する」を、書いてある手順のとおりに操作しながら撮るので、手順が今の画面で通るかの確認にもなる。画面の見た目や操作を変えたら動かす
import { shoot } from '../../.guide/shoot.mjs';
await shoot('scanscore', async g => {
  const { p, ev, ok, press, shot, key, until, wait } = g;
  const at = (mi, k) => ev((mi, k) => { const m = A.doc.ms[mi], e = m.ev.filter(e => e.row === 0).sort((a, b) => a.x - b.x)[k], f = rowF(A.doc, m, 0), r = work.getBoundingClientRect(); return [r.left + A.x + e.x * A.z, r.top + A.y + yAt(f, e.x, e.h[0].p) * A.z]; }, mi, k);
  const sel = () => ev(() => selEv().map(([e]) => [e.h.map(h => h.midi), e.d]));
  await shot('home');
  g.say('1. 見本を読み取る'); await press('#hDemo'); await until(() => !busyOn && A.doc && A.doc.ms.length > 0 && $('#busy').hidden); ok('16 小節', await ev(() => A.doc.ms.length === 16)); await wait(500); ok('はじめの案内が出る', await ev(() => !!document.querySelector('.gbox'))); await press('.gbox button', 'スキップ'); await ev(() => $('#toasts').replaceChildren()); await shot('over');
  g.say('2. 見比べる'); await press('#modes .chip', '原本'); await shot('scan'); await press('#modes .chip', '読み取り'); ok('読み取り', await ev(() => A.mode === 'read')); await shot('read'); await press('#modes .chip', '重ねる');
  g.say('3. ドレミ'); await press('#bName'); ok('ドレミが出る', await ev(() => A.nm.on)); await shot('names');
  g.say('4. 聞く'); await press('#pPlay'); await until(() => SND.on); await wait(2600); await shot('play', { keep: true }); await press('#pPlay'); ok('止まる', await ev(() => !SND.on)); await press('#bName');
  g.say('5. 直す'); await p.click(...await at(1, 1)); await wait(200); ok('2 小節目の 2 つ目はソ', JSON.stringify(await sel()) === '[[[67],4]]', JSON.stringify(await sel())); await shot('note', { keep: true });
  await press('[data-do=up]'); ok('ラになる', (await sel())[0][0][0] === 69); await press('[data-do=dn]'); ok('ソに戻る', (await sel())[0][0][0] === 67);
  await press('#cD .chip', '8 分'); ok('要確認が出る', await ev(() => A.doc.ms[1].warn && !A.doc.ms[1].okd)); await shot('warn', { keep: true }); await key('Ctrl+z'); ok('取り消すと消える', await ev(() => !A.doc.ms.some(m => m.warn && !m.okd)) && (await sel())[0][1] === 4);
  g.say('6. 小節の設定'); await key('Escape'); const b = await at(4, 3), c = await at(5, 0); await p.click((b[0] + c[0]) / 2 - 18, b[1] + 100); await wait(300); ok('小節を選ぶ', await ev(() => A.sel.t === 'ms' && A.sel.a === 4)); await shot('bar', { keep: true }); await key('Escape');
  g.say('7. 題名とテンポ'); await g.fill('#fT', 'よろこびの歌'); await g.fill('#fB input, input#fB', 108); ok('題名とテンポ', await ev(() => A.doc.title === 'よろこびの歌' && A.doc.tempo === 108), await ev(() => A.doc.title + A.doc.tempo));
  g.say('8. 書き出す'); await press('#eExport'); await press('#xF .chip', 'PDF（音名入り）'); await shot('export'); await press('#dlg button', '書き出す'); await until(() => window.__made.length > 0); let m = await g.made(); ok('PDF', /\.pdf$/.test(m.name) && m.size > 1e4, JSON.stringify(m)); await until(() => !dlg.open);
  await press('#eExport'); await press('#xF .chip', 'MusicXML'); await press('#dlg button', '書き出す'); await until(() => window.__made.length > 0); m = await g.made(); ok('MusicXML', /\.musicxml$/.test(m.name), JSON.stringify(m));
}, { ready: () => document.querySelector('#hDemo') });
