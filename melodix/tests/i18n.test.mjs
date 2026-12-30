// 英語の辞書（index.html の WORDS）に抜けがないことを、コードの中の文から確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { jsStrings, htmlTexts, parts, markup, source, JA } from './i18n-extract.mjs';

const words = source.split('<script id="words">')[1].split('</script>')[0], WORDS = new Function(words + ';return WORDS')();
// 訳す仕組みだけを取り出して、英語にした状態で動かす
const a = parts.app.indexOf('const EN='), b = parts.app.indexOf('const TRA=', a);
const { tr, $t } = new Function('store', words + parts.app.slice(a, b) + ';return{tr,$t}')({ get: () => 'en' });
const keys = Object.keys(WORDS), bare = keys.map(k => k.replace(/\{t?\}/g, '\u0000'));
// 文 s（差し込みは {}）が訳せるか。そのまま訳せるか、つないで使う文の一部なら、どれかの文の中にあればよい
const covered = s => /：$/.test(s) ? !JA.test(tr(s + 'オン')) && !JA.test(tr(s + 'オフ')) || bare.some(k => k.includes(s)) : !JA.test(tr(s.replace(/\{\}/g, 'X'))) || s.split('{}').filter(x => JA.test(x)).every(x => bare.some(k => k.includes(x)));

test('コードと画面の文が、すべて辞書にある', () => {
  const miss = new Set(); const see = s => { for (const x of /<[a-z]/i.test(s) ? htmlTexts('>' + s + '<') : [s]) if (JA.test(x) && !covered(x.trim())) miss.add(x); };
  for (const x of htmlTexts(markup)) see(x); for (const k of ['core', 'engine', 'app']) for (const { s } of jsStrings(parts[k])) if (JA.test(s)) see(s);
  miss.delete('日本語'); assert.deepEqual([...miss], []);
});
test('共通の部品（applink.js・keep.js）が Melodix で出す文も、辞書にある', () => {
  // ほかのアプリでだけ使う文（素材・レイヤー・写真の色・音源・PDF・フォント）と、言葉の置き換えの表は除く
  const other = /コンポジション|Moxion|写真|色|音源|^を|^でプロ|アートボード|^素材|^プロジェクト$|^作品$|^楽譜$|^曲$|^の|^に|^曲が|^差し替わ|PDF|フォント|^ページ$|^本$/, miss = [];
  for (const f of ['applink.js', 'keep.js']) for (const { s } of jsStrings(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'))) if (JA.test(s) && !(s in WORDS) && !other.test(s)) miss.push(s); assert.deepEqual([...new Set(miss)], []); assert.ok('素材ビンに入ります。あとから moviedit で「{} で直す」を選ぶと、ここに戻って直せます。' in WORDS);
});
test('差し込みの数が、日本語と英語で合う。英語に日本語が残っていない', () => {
  for (const k of keys) { const n = (k.match(/\{t?\}/g) || []).length, v = WORDS[k], plain = (v.match(/\{\}/g) || []).length, num = [...v.matchAll(/\{(\d)\}/g)].map(m => +m[1]); assert.ok(num.length ? !plain && new Set(num).size === n && Math.max(...num) === n : plain === n, k);
    if (k !== '日本語') assert.ok(!JA.test(v.replace(/“[^”]*”/g, '')), k + ' → ' + v); assert.ok(!/[（）「」。、：]/.test(v), v); }
});
test('同じ文を、辞書に 2 回書いていない', () => { const L = [...words.matchAll(/(?:^|,)"((?:[^"\\]|\\.)*)":"/gm)].map(m => m[1]); assert.deepEqual(L.filter((k, i) => L.indexOf(k) !== i), []); });
test('差し込みのある文を、形に当てはめて訳す。利用者の付けた名前は訳さない', () => {
  const eq = (s, v) => assert.equal(tr(s), v); eq('EQ：オン', 'EQ: on'); eq('コンプ：オフ', 'Compressor: off'); eq('再生（Space）', 'Play (Space)'); eq('音量 −3.0 dB', 'Volume −3.0 dB'); eq('グリッド 1/8 三連', 'Grid 1/8 triplet'); eq('コンプ、リバーブ', 'Compressor, Reverb'); eq(' 小節 ', ' Bar ');
  eq('「ドラム」を削除します。版の履歴も一緒に消え、この操作は元に戻せません。読み込んだ元のファイルは消えません。', '“ドラム” and its version history will be deleted. This can\'t be undone. The original files you imported aren\'t affected.'); eq('ベースの音量', 'ベース volume'); eq('音色 マイ音色', 'Preset: マイ音色'); eq('「a.mid」を開けませんでした（ノートがありません）', 'Couldn\'t open “a.mid” (it has no notes)');
  eq('この作品に足すときは、曲の頭に置き、テンポと拍子は今の作品のもの（120 BPM・4/4）を使います。', "If you add it to this project, it goes at the start of the song and your project's tempo and time signature (120 BPM, 4/4) are kept."); eq('知らない文です', '知らない文です'); eq('A4 −12', 'A4 −12');
  assert.equal($t`${'ベース'} の変更を反映`, 'Apply changes from ベース'); assert.equal($t`${8} か所のうち ${6} か所が拍に乗ります${' (2 on a bar line)'}。ずれは平均 ${'9 ms'}・最大 ${'20 ms'}`, '6 of 8 markers land on the beat (2 on a bar line). Off by 9 ms on average, 20 ms at most');
});
