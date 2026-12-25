// PDF・AI の読み取りの単体テスト。目次・圧縮・関数・文字の対応と、壊れたファイル
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './util.mjs';
import { PACK, page, pdf, cat } from './pdfmake.mjs';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const M = load(['PSD_BROKEN', 'inflateSome', 'PDF_BROKEN', 'PdfName', 'PdfRef', 'PdfStream', 'PDF_DELIM', 'PdfLex', 'latin1', 'findBytes', 'PdfDoc', 'pdfPredict', 'pdfLzw', 'pdfA85', 'pdfFunc', 'pdfCalc', 'GLYPHS', 'ACCENT', 'glyphChar', 'pdfCMap', 'jpegPlanes'], { clamp });
const u8 = b => new Uint8Array(b), txt = b => Buffer.from(b).toString('latin1');
const contents = async b => { const D = await M.PdfDoc.open(u8(b)), P = await D.pagesRoot(), pg = await D.get((await D.get(P.Kids))[0]); return txt(await D.data(await D.get(pg.Contents))); };

test('目次のどの形でも、壊れていても、中身にたどり着く', async () => {
  for (const kind of ['table', 'stream', 'none', 'bad']) assert.equal(await contents(page('0 0 10 10 re f', { kind, pack: ['FlateDecode'] })), '0 0 10 10 re f', kind);
  // 前にごみが付いていても、長さが間違っていても読む
  assert.equal(await contents(cat('junk\n', page('1 g', { kind: 'table' }))), '1 g'); assert.equal(await contents(Buffer.from(page('0 0 9 9 re f').toString('latin1').replace(/\/Length \d+>>stream\r\n0 0 9/, '/Length 3>>stream\r\n0 0 9'), 'latin1')), '0 0 9 9 re f');
});
test('圧縮を、重ねたものも解く', async () => {
  const src = Buffer.from(Array.from({ length: 9000 }, (_, i) => i % 7 < 3 ? 65 : i * 31 & 255)); const D = await M.PdfDoc.open(u8(page('')));
  for (const pack of [['FlateDecode'], ['LZWDecode'], ['ASCII85Decode'], ['ASCIIHexDecode'], ['RunLengthDecode'], ['ASCII85Decode', 'FlateDecode'], ['ASCIIHexDecode', 'LZWDecode']]) { let b = src; for (const k of [...pack].reverse()) b = PACK[k](b); const o = await D.data(new M.PdfStream({ Filter: pack.map(k => new M.PdfName(k)) }, u8(b))); assert.deepEqual(Buffer.from(o), src, pack.join()); }
});
test('文字列・名前・数の書き方', () => {
  const L = new M.PdfLex(u8(Buffer.from('(a\\(b\\)\\101\\n(c)) <4142 4> /A#20B -.5 +3 --7 [1 0 R 2] <</K true/L null>> % x\n12', 'latin1'))), n = () => L.val();
  assert.equal(txt(n()), 'a(b)A\n(c)'); assert.equal(txt(n()), 'AB@'); assert.equal(n().n, 'A B'); assert.equal(n(), -.5); assert.equal(n(), 3); assert.equal(n(), -7); const a = n(); assert.ok(a[0] instanceof M.PdfRef && a[0].n === 1 && a[1] === 2); assert.deepEqual({ ...n() }, { K: true, L: null }); assert.equal(n(), 12); assert.equal(n(), undefined);
});
test('関数（直線・つなぎ・表・計算）', async () => {
  const f = async s => { const D = await M.PdfDoc.open(u8(page('', { more: [s] }))); return M.pdfFunc(D, new M.PdfRef(5)); }, near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-3, `${a} ${b}`));
  near((await f('<</FunctionType 2/Domain[0 1]/C0[0 1]/C1[1 0]/N 2>>'))([.5]), [.25, .75]);
  near((await f('<</FunctionType 3/Domain[0 1]/Bounds[.25]/Encode[0 1 1 0]/Functions[<</FunctionType 2/Domain[0 1]/C0[0]/C1[1]/N 1>><</FunctionType 2/Domain[0 1]/C0[0]/C1[1]/N 1>>]>>'))([.625]), [.5]);
  near((await f({ d: '/FunctionType 0/Domain[0 1]/Range[0 1]/Size[3]/BitsPerSample 8', b: Buffer.from([0, 255, 0]) }))([.25]), [.5]);
  near((await f({ d: '/FunctionType 4/Domain[0 1 0 1]/Range[0 1 0 1]', b: '{ 2 copy add 2 div 3 1 roll exch pop dup .5 gt { pop 1 } { 2 mul } ifelse }' }))([.2, .4]), [.3, .8]);
});
test('文字の対応表と、字の名前', () => {
  const m = M.pdfCMap(u8(Buffer.from('1 begincodespacerange <00> <80> <8140> <ffff> endcodespacerange 2 beginbfchar <01> <3042> <8140> <D842DFB7> endbfchar 2 beginbfrange <10> <12> <0041> <20> <21> [<0061> <00660069>] endbfrange 1 begincidrange <30> <33> 100 endcidrange /WMode 1 def', 'latin1')));
  assert.equal(m.uni.get(1), 'あ'); assert.equal(m.uni.get(0x8140), '𠮷'); assert.equal(m.uni.get(0x12), 'C'); assert.equal(m.uni.get(0x21), 'fi'); assert.equal(m.cid.get(0x32), 102); assert.equal(m.v, true); assert.equal(m.span.length, 2);
  assert.deepEqual(['space', 'eacute', 'uni3042', 'u20BB7', 'A.alt', 'xyz'].map(M.glyphChar), [' ', 'é', 'あ', '𠮷', 'A', '']);
});
test('開けないものは、理由を返す', async () => {
  const no = (b, re) => assert.rejects(() => M.PdfDoc.open(u8(b)), re); await no(Buffer.from('%!PS-Adobe-3.0 EPSF-3.0\n%%Creator: Adobe Illustrator(R) 8.0\n'), /PDF 互換ではない/); await no(Buffer.from('hello'), /AI・PDF ファイルではありません/); await no(page('', { trailer: '/Encrypt<</Filter/Standard/V 1>>' }), /保護された/); await no(Buffer.from('%PDF-1.4\nnothing here'), /壊れている/);
});
test('途中で切れたファイルと、でたらめに変えたファイルで、止まらずに理由を返す', async () => {
  let seed = 11, ok = 0, ng = 0; const rnd = n => (seed = seed * 48271 % 2147483647) % n;
  const run = async b => { const t = process.cpuUsage(); try { const D = await M.PdfDoc.open(u8(b)), P = await D.pagesRoot(); for (const k of (await D.get(P.Kids)) || []) { const pg = await D.get(k), s = pg && await D.get(pg.Contents); if (s instanceof M.PdfStream) { const L = new M.PdfLex(await D.data(s)); while (L.next() !== undefined); } } ok++; } catch (e) { assert.ok(e instanceof Error && e.message, String(e)); ng++; } assert.ok(process.cpuUsage(t).user / 1000 < 1500, '時間がかかりすぎ'); };
  for (const kind of ['table', 'stream']) { const src = page('q 1 0 0 1 5 5 cm 0 0 10 10 re f Q BT /F1 12 Tf (abc) Tj ET', { kind, pack: ['FlateDecode'], more: ['<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'] }); for (let n = 0; n < src.length; n += 9) await run(src.subarray(0, n)); for (let i = 0; i < 400; i++) { const b = Buffer.from(src); for (let k = 0; k < 1 + rnd(5); k++) b[rnd(b.length)] = rnd(256); await run(b); } }
  // 自分を指す参照と、自分を指す目次
  await run(pdf(['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[2 0 R]/Count 1>>', '3 0 R'])); assert.ok(ok > 100 && ng > 20, `${ok} ${ng}`);
});
