// 文字の組・字幅・状態・作品のデータのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './load.mjs';
import { hand, handDoc } from './hand.mjs';
const{hex}=E,cp=c=>c.codePointAt(0),all=E.charsOf(E.newDoc('x').set);
const line=(P,w=50,o={})=>({w,sm:30,p:P.flatMap(([x,y,p=.5])=>[x,y,p]),...o});

test('文字の組は 94・83・86・32 の 295 字で、重ならない',()=>{
  assert.deepEqual(E.GROUPS.map(g=>g.cps.length),[94,83,86,32]);assert.equal(new Set(all).size,295);
});
test('範囲に足せる字だけを拾う',()=>{
  for(const c of '漢é𠮷Ω①')assert.ok(E.canAdd(cp(c)),c);
  for(const c of [' ','　','\n','\u200b','\u3099','\ufe0f','😀','～','－'])assert.ok(!E.canAdd(cp(c)),JSON.stringify(c));
});
test('英数字の枠と全角の枠',()=>{
  assert.ok(E.isProp(cp('g'))&&E.isProp(cp('é'))&&!E.isProp(cp('×'))&&!E.isProp(cp('あ')));
  assert.equal(E.cellOf(cp('g')).y0,-250);assert.equal(E.cellOf(cp('あ')).y0,-120);
});
test('カーニングの効く組は、Chrome での実測と同じ',()=>{
  for(const s of ['AV','ああ','あア','アあ','あ、','、あ','「あ','あ「','漢漢','漢、','「漢','漢」','A(','1.','あー','ア…','あ×','あ→','A×','漢→','あ1','あ!','ア！'])assert.ok(E.kernWorks(...[...s].map(cp)),s);
  for(const s of ['あ漢','漢あ','Aあ','あA','A、','漢ー'])assert.ok(!E.kernWorks(...[...s].map(cp)),s);
});
test('字幅：英数字は形に合わせ、決めた値があればそれを使う',()=>{
  const d=E.newDoc('x'),A=hand(E,cp('A')),b=E.boundsOf(A.c),m=E.metrics(cp('A'),A,d.def);assert.equal(m.adv,Math.round(60+b[2]-b[0]+60));
  assert.equal(E.metrics(cp('A'),{...A,m:{l:10,r:-20}},d.def).adv,Math.round(b[2]-b[0]-10));assert.deepEqual((({adv,dx})=>({adv,dx}))(E.metrics(cp('あ'),{...A,m:{w:900,x:-30}},d.def)),{adv:900,dx:-30});
});
test('状態：まだ・できた・直す',()=>{
  const g=hand(E,cp('あ'));assert.equal(E.stateOf(null),'none');assert.equal(E.stateOf({c:[]}),'none');assert.equal(E.stateOf(g),'done');assert.equal(E.stateOf({...g,flag:1}),'fix');
  const h={c:E.inkShape([line([[500,900],[500,1200]])])};assert.equal(E.stateOf(h),'fix');assert.deepEqual(E.issuesOf(h),['high']);assert.equal(E.stateOf({...h,ok:['high']}),'done');
});
test('作品を保存して読み直しても同じ。壊れた所は飛ばす',()=>{
  const d=handDoc(E,all.slice(90,110));d.kern=[[65,86,-50]];d.set.add=[cp('漢')];d.glyphs['0041']={...hand(E,65),m:{l:20,r:30},flag:1};const r=E.checkDoc(JSON.parse(JSON.stringify(d)));assert.equal(r.skip,0);assert.deepEqual(r.doc,JSON.parse(JSON.stringify(d)));
  const x=JSON.parse(JSON.stringify(d));x.glyphs['3042']={c:[[{x:'a',y:0},{x:1,y:1}]]};x.glyphs['zz']={c:[]};x.glyphs['0042']=null;x.info.ver='abc';x.info.lic.kind='constructor';x.set.groups=['hira','?'];x.set.off='x';x.kern=[[65,86,1e9],[65,86,1],null];x.test.size=NaN;
  const y=E.checkDoc(x);assert.equal(y.skip,3);assert.equal(y.doc.info.ver,'1.000');assert.equal(y.doc.info.lic.kind,'all');assert.deepEqual(y.doc.set.groups,['hira']);assert.deepEqual(y.doc.kern,[[65,86,500]]);assert.equal(y.doc.test.size,48);
  for(const v of [null,1,'x',[],{},{v:2}])assert.equal(E.checkDoc(v),null);
});
test('index.html は、今の src と keep.js・applink.js から作ったもの',async()=>{
  const fs=await import('node:fs'),rd=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n/g,'\n'),h=rd('../index.html');
  assert.ok(h.includes(rd('../../keep.js')),'keep.js が古い。node glyphia/tools/build.mjs で作り直す');assert.ok(h.includes(rd('../../applink.js')),'applink.js が古い。node glyphia/tools/build.mjs で作り直す');for(const f of fs.readdirSync(new URL('../src/',import.meta.url)).filter(f=>/\.(js|css)$/.test(f)))assert.ok(h.includes(rd('../src/'+f)),f+' が古い');
  assert.match(h,/connect-src blob: data:;/);assert.doesNotMatch(h,/unsafe-eval/);
});
