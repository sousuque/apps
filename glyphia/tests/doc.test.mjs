// 文字の組・字幅・状態・作品のデータのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './load.mjs';
import { hand, handDoc, base } from './hand.mjs';
const{hex}=E,cp=c=>c.codePointAt(0),all=base(E);
const line=(P,w=50,o={})=>({w,sm:30,p:P.flatMap(([x,y,p=.5])=>[x,y,p]),...o});

test('文字の組は、かな・英数字・記号の 295 字と、常用漢字 2,136 字・人名用漢字 864 字で、重ならない',()=>{
  assert.deepEqual(E.GROUPS.map(g=>g.cps.length),[94,83,86,32,2136,864]);assert.equal(new Set(E.GROUPS.flatMap(g=>g.cps)).size,3295);assert.deepEqual(E.charsOf(E.newDoc('x').set),E.GROUPS.flatMap(g=>g.cps),'新しい作品には、はじめから全部入る');assert.ok(E.MAX_CHARS>3295);
});
test('漢字の一覧：並びの要と、見分けにくい字',()=>{
  const J=E.GROUPS[4].cps,N=E.GROUPS[5].cps,at=(L,i,s)=>assert.equal(L.slice(i,i+[...s].length).map(E.chr).join(''),s);at(J,0,'亜哀挨愛曖');at(J,-0+J.length-5,'脇惑枠湾腕');at(N,0,'丑丞乃之乎');at(N,650,'黛鼎亞惡爲');
  for(const c of '𠮟塡剝頰')assert.ok(J.includes(cp(c)),c);for(const c of '叱填剥頬')assert.ok(!E.GROUP_OF.has(cp(c))&&E.canAdd(cp(c)),c);assert.equal([...'叱填剥頬'].map(c=>E.HINT.get(cp(c))).join(),'𠮟の異体,塡の異体,剝の異体,頰の異体');assert.ok(N.includes(cp('勒'))&&N.includes(cp('渾')));
  for(const c of[...J,...N])assert.ok(E.canAdd(c)&&/\p{Script=Han}/u.test(E.chr(c)),hex(c));
  /* ふつうの漢字と見かけの同じ互換漢字は、番号で持つ。別の字に変わっていないこと */
  const F=N.filter(c=>c>=0xf900&&c<=0xfaff);assert.equal(F.length,57);for(const c of F){const n=E.chr(c).normalize('NFC').codePointAt(0);assert.ok(J.includes(n)||N.includes(n),hex(c));assert.equal(E.HINT.get(c),E.chr(n)+'の異体')}assert.equal(E.HINT.get(cp('亞')),'亜の異体');
});
test('漢字は 1 字ずつ足せる。組を入れると組に出て、外すと足した字に戻る',()=>{
  const s={groups:['hira'],add:[],off:[]},a=E.rangeWith(s,[cp('漢'),cp('丑'),cp('犇'),cp('漢')]);assert.deepEqual(a,{groups:['hira'],add:[cp('漢'),cp('丑'),cp('犇')],off:[]});assert.deepEqual(E.rangeOf(a).map(g=>[g.id,g.cps.length]),[['hira',83],['add',3]]);
  const b={...a,groups:['hira','joyo']};assert.deepEqual(E.rangeOf(b).map(g=>[g.id,g.cps.length]),[['hira',83],['joyo',2136],['add',2]]);assert.equal(new Set(E.charsOf(b)).size,E.charsOf(b).length);assert.equal(E.rangeWith(b,[cp('漢')]),b);
  /* 組から外した字は、足すと戻る */
  const o={groups:['joyo'],add:[],off:[cp('漢')]};assert.ok(!E.inRange(o,cp('漢')));assert.deepEqual(E.rangeWith(o,[cp('漢')]),{groups:['joyo'],add:[],off:[]});
  /* 上限 */
  const many=Array.from({length:706},(_,i)=>0x3400+i),all=E.newDoc('x').set;assert.equal(E.rangeWith(all,many),null);assert.equal(E.charsOf(E.rangeWith(all,many.slice(1))).length,4000);
});
test('漢字の組ができる前の作品：足した漢字が範囲に残り、組は増えない',()=>{
  const d=handDoc(E,[cp('漢'),cp('あ')]);d.set={groups:['latin','hira','kata','sym'],add:[cp('漢'),cp('丑'),cp('𠮷')],off:[cp('ゐ')]};const r=E.checkDoc(JSON.parse(JSON.stringify(d))).doc;assert.deepEqual(r.set,d.set);assert.ok(E.inRange(r.set,cp('漢')));assert.equal(E.charsOf(r.set).length,295-1+3);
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
