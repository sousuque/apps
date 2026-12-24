// 英語の辞書に抜けがないこと、差し込みの数がそろっていることを確かめる
import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { jsStrings, htmlStrings, script, JA } from './i18n-extract.mjs';

const from = script.indexOf('const I18N=EN?{') + 'const I18N=EN?'.length;
const to = script.indexOf('}:{};', from) + 1;
const dict = new Function('return ' + script.slice(from, to))();
const rest = script.slice(0, from) + script.slice(to);
const count = s => (s.match(/\{\}/g) || []).length;

test('差し込みの数が日本語と英語で同じ', () => {
  for (const [ja, en] of Object.entries(dict)) assert.strictEqual(count(en), count(ja), ja);
});

test('画面の文言がすべて辞書にある', () => {
  // テンプレートの中身（作品に入る文字）と、文字の組み方に使う一覧は訳さない
  const a = rest.indexOf('const TEMPLATES'), b = rest.indexOf('\n];', a);
  const skip = x => (x.at > a && x.at < b) || x.s === 'あA' || x.s === '日本語' || x.s === '言語 / Language' || /^[ぁァ「、]/.test(x.s) && x.s.length > 20;
  const missing = jsStrings(rest).filter(x => JA.test(x.s) && !skip(x) && !(x.s in dict)).map(x => x.s);
  const html = htmlStrings().filter(s => !(s in dict) && s !== '言語 / Language');
  assert.deepStrictEqual([...new Set([...missing, ...html])], []);
});

test('連結に使う前後の空白が英語にも残っている', () => {
  for (const [ja, en] of Object.entries(dict)) {
    if (/^ /.test(ja)) assert.ok(/^[ ,.]/.test(en), JSON.stringify(ja));
    if (/(: | )$/.test(ja)) assert.ok(/ $/.test(en), JSON.stringify(ja));
    if (/：$/.test(ja)) assert.ok(/ $/.test(en), JSON.stringify(ja));
  }
});

test('共通の部品（applink.js・keep.js）が atelia で出す文も辞書にある', () => {
  for (const f of ['../../applink.js', '../../keep.js']) {
    const code = readFileSync(new URL(f, import.meta.url), 'utf8');
    const miss = [...code.matchAll(/\bL\('((?:[^'\\]|\\.)+)'/g), ...(f.includes('keep') ? code.matchAll(/why: '([^']+)'/g) : [])].map(m => m[1]).filter(s => JA.test(s) && !(s in dict));
    assert.deepStrictEqual([...new Set(miss)], [], f);
  }
});
