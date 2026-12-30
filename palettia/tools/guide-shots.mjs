// ガイドの画像（guide-img/）を撮り直す（node palettia/tools/guide-shots.mjs）。
// guide.html の「1 つ目の配色を作る」を、書いてある手順のとおりに操作しながら撮るので、手順が今の画面で通るかの確認にもなる。画面の見た目や操作を変えたら動かす
import { shoot } from '../../.guide/shoot.mjs';
await shoot('palettia', async g => {
  const { ev, ok, press, shot, key } = g; await shot('home');
  g.say('1. 写真を開く'); await g.file('#fPhoto', ['guide-media/photo.jpg', '湖の朝.jpg']); await g.until(() => cur?.name === '湖の朝' && $('#busy').hidden); await g.wait(500); ok('8 色に分かれる', await ev(() => cur.colors.length === 8), await ev(() => cur.colors.map(c => c.hex + ' ' + Math.round(c.share * 100) + '%').join('、'))); await shot('screen');
  g.say('2. 色数'); await g.fill('#cN', 6); ok('6 色', await ev(() => cur.colors.length === 6), await ev(() => cur.colors.map(c => c.hex).join('、')));
  g.say('3. どこにあるか見る'); await press('#t3 .tb', null, 1); ok('鮮やかな色が選ばれる', await ev(() => sel === cur.theme.vivid)); await shot('where'); await key('Escape');
  g.say('4. 色を採る'); const at = (x, y) => ev((x, y) => { const r = cv.getBoundingClientRect(); return [r.x + r.width * x, r.y + r.height * y]; }, x, y); await g.p.click(...await at(.74, .518)); await g.wait(300); ok('屋根の赤が採れる', await ev(() => cur.picks.length === 1), await ev(() => cur.picks[0]?.hex)); await g.p.mouse('mouseMoved', ...await at(.74, .52)); await g.wait(200); await shot('pick', { keep: true });
  g.say('5. 読みやすさ'); await key('Escape'); await press('#cxM'); ok('組み合わせの表', await ev(() => mode === 'mx' && $$('#mx td button').length > 40)); await press('#aaOnly'); await shot('matrix'); await press('#aaOnly'); await press('#vMode .chip', '写真');
  g.say('6. 保存'); await press('#eSave'); await g.fill('#dN', '湖の朝の 6 色'); await g.until(() => list.length === 1 && !dlg.open); await g.wait(2800); ok('保存される', await ev(() => list[0].name === '湖の朝の 6 色' && cur.ent.saved)); await shot('saved');
  g.say('7. 書き出す'); await press('#eExport'); await g.wait(1800); await shot('export'); await press('#dlg button', '書き出す'); await g.until(() => window.__made.length > 0); const m = await g.made(true); ok('画像ができる', /湖の朝の 6 色.*\.png$/.test(m.name) && m.w === 1600, JSON.stringify(m));
});
