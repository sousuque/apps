// フォントの書き出しのテスト。書いたものを、別に作った読み取り（readfont.mjs）で読み戻して比べる
import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './load.mjs';
import { hand, handDoc, base } from './hand.mjs';
import { readFont } from './readfont.mjs';
const{hex}=E,cp=c=>c.codePointAt(0),all=base(E);
const FULL=handDoc(E,all),full=()=>({...FULL,glyphs:{...FULL.glyphs},kern:[]});
const font=(d,o)=>{const f=E.fontInput(d,{now:Date.UTC(2026,11,26),...o});return{f,r:readFont(E.makeOTF(f))}};

test('全部の字のフォント：表・検査値・字幅・名前・輪郭が、作品と合う',()=>{
  const d=full();d.info={...d.info,family:'手書きの試験',ascii:'Tegaki Test',by:'作者',ver:'1.234'};d.kern=[[cp('A'),cp('V'),-80],[cp('あ'),cp('い'),-30],[cp('あ'),cp('う'),25]];
  const{f,r}=font(d);assert.deepEqual(r.bad,[]);assert.equal(r.N,298+f.vert.length);assert.deepEqual(r.tables,['CFF ','GPOS','GSUB','OS/2','VORG','cmap','head','hhea','hmtx','maxp','name','post','vhea','vmtx']);
  assert.equal(r.names.en1,'Tegaki Test');assert.equal(r.names.ja1,'手書きの試験');assert.equal(r.names.en6,'TegakiTest-Regular');assert.equal(r.ps,'TegakiTest-Regular');assert.equal(r.names.ja9,'作者');assert.equal(r.names.en5,'Version 1.234');assert.ok(Math.abs(r.ver-1.234)<1e-4);
  assert.equal(r.fsType,0);assert.equal(r.cpr,(1<<17)|1);assert.equal(r.ur[0]&1,1);assert.equal(r.ur[1]>>>16&7,7);assert.deepEqual([r.asc,r.desc],[1000,-300]);
  assert.equal(r.map.get(0xff5e),r.map.get(0x301c));assert.equal(r.map.get(0xff0d),r.map.get(0x2212));assert.equal(r.adv[r.map.get(0x20)],300);assert.equal(r.map.get(0xa0),r.map.get(0x20));assert.equal(r.adv[r.map.get(0x3000)],1000);
  for(const c of all){const i=r.map.get(c),g=d.glyphs[hex(c)],m=E.metrics(c,g,d.def),q=r.glyph(i);
    assert.equal(r.adv[i],m.adv,hex(c));assert.equal(q.w,m.adv);if(!E.isProp(c))assert.equal(m.adv,1000);else assert.ok(Math.abs(r.lsb[i]-60)<=1,`${hex(c)} の余白 ${r.lsb[i]}`);
    assert.deepEqual(q.c.map(k=>k[0]),g.c.map(k=>[k[0].x+m.dx,k[0].y]));for(const[j,k]of q.c.entries()){const e=k[k.length-1].slice(-2),z=g.c[j],l=z[z.length-1],back=l.o||z[0].i;assert.deepEqual(e,back?k[0]:[l.x+m.dx,l.y])}}
  const k=(a,b)=>r.kern.get(r.map.get(cp(a))+','+r.map.get(cp(b)));assert.deepEqual([k('A','V'),k('あ','い'),k('あ','う'),r.kern.size],[-80,-30,25,3]);assert.equal(f.kern.length,3);
});
test('字が足りなくても書き出せる：1 字だけ・英数字だけ・かなだけ・飛び飛び・空',()=>{
  for(const[n,L]of Object.entries({'1 字':[cp('あ')],英数字:E.GROUPS[0].cps,かな:E.GROUPS[1].cps,飛び飛び:all.filter((_,i)=>i%6===0).slice(0,50),空:[]})){
    const d=E.newDoc('x');for(const c of L)d.glyphs[hex(c)]=FULL.glyphs[hex(c)];const{f,r}=font(d);assert.deepEqual(r.bad,[],n);assert.equal(f.cps.length,L.length);assert.ok(!r.tables.includes('GPOS'));for(const c of all)assert.equal(r.map.has(c),L.includes(c),n+hex(c))}
});
test('漢字と、U+10000 以上の字も入れられる',()=>{
  const d=handDoc(E,[cp('漢'),cp('𠮷'),cp('あ')]);d.set.add=[cp('漢'),cp('𠮷')];const{r}=font(d);assert.deepEqual(r.bad,[]);assert.deepEqual(r.forms,[4,12]);assert.ok(r.map.get(cp('𠮷'))>0&&r.map.get(cp('漢'))>0);assert.ok(r.ur[1]>>>27&1&&r.ur[1]>>>25&1);
});
test('「𠮟塡剝頰」の形は「叱填剥頬」にも入る。右の字を自分で書いたら、その形を使う',()=>{
  const A=[...'𠮟塡剝頰'].map(cp),B=[...'叱填剥頬'].map(cp),d=handDoc(E,[...A,cp('大')],{groups:['joyo']});d.kern=[[A[0],cp('大'),-40]];
  const a=font(d);assert.deepEqual(a.r.bad,[]);assert.equal(a.f.cps.length,5,'字数は増えない');A.forEach((c,i)=>{assert.ok(a.r.map.get(c)>0);assert.equal(a.r.map.get(B[i]),a.r.map.get(c),E.chr(c))});assert.equal(a.r.kern.get(a.r.map.get(B[0])+','+a.r.map.get(cp('大'))),-40,'字間も同じに効く');
  /* 範囲に足しただけで、まだ書いていない間は、左の形のまま */
  const e={...d,set:E.rangeWith(d.set,[B[0],B[2]])};assert.deepEqual(e.set.add,[B[0],B[2]]);assert.equal(font(e).r.map.get(B[0]),font(e).r.map.get(A[0]));assert.deepEqual(E.checkDoc(JSON.parse(JSON.stringify(e))).doc.set,e.set,'読み直しても、足した字は残る');
  /* 書いたら、別の形になる。ほかの 3 字はそのまま */
  const own={...e,glyphs:{...e.glyphs,[hex(B[0])]:hand(E,B[0],{seed:5})}},o=font(own),shape=c=>JSON.stringify(o.r.glyph(o.r.map.get(c)).c);assert.deepEqual(o.r.bad,[]);assert.equal(o.f.cps.length,6);assert.notEqual(o.r.map.get(B[0]),o.r.map.get(A[0]));assert.notEqual(shape(B[0]),shape(A[0]));for(const i of[1,2,3])assert.equal(o.r.map.get(B[i]),o.r.map.get(A[i]));
  /* 「直す」の字を除くと、また左の形になる。範囲から外した形は使わない */
  const s=font({...own,glyphs:{...own.glyphs,[hex(B[0])]:{...own.glyphs[hex(B[0])],flag:1}}},{skip:true});assert.equal(s.r.map.get(B[0]),s.r.map.get(A[0]));
  /* 右の字だけを書いた作品では、左の字は増えない。左を書いていなければ、右も入らない */
  const r=handDoc(E,[B[2]]);r.set.add=[B[2]];const q=font(r).r;assert.ok(q.map.get(B[2])>0);assert.ok(!q.map.has(A[2]));assert.ok(!font(handDoc(E,[cp('大')],{groups:['joyo']})).r.map.has(B[0]));
});
test('範囲から外した字と、除くと決めた「直す」の字は入らない',()=>{
  const d=handDoc(E,[cp('あ'),cp('い'),cp('A')]);d.set.off=[cp('い')];d.glyphs[hex(cp('A'))].flag=1;assert.deepEqual(font(d).f.cps,[cp('A'),cp('あ')]);assert.deepEqual(font(d,{skip:true}).f.cps,[cp('あ')]);
});
test('カーニング 5,000 組（表を分ける）',()=>{
  const d=full();let n=0;for(const a of all)for(const b of all)if(n<5000)d.kern.push([a,b,-1-n++%400]);const{r}=font(d);assert.deepEqual(r.bad,[]);assert.equal(r.kern.size,5000);for(const[a,b,v]of d.kern)assert.equal(r.kern.get(r.map.get(a)+','+r.map.get(b)),v);
});
test('版番号と、中身が変わったかの印',()=>{
  assert.equal(E.nextVer('1.000'),'1.001');assert.equal(E.nextVer('1.999'),'2.000');const d=handDoc(E,[cp('あ')]),a=E.fontMark(d);assert.equal(E.fontMark({...d,info:{...d.info,ver:'2.000'}}),a);assert.notEqual(E.fontMark({...d,def:{...d.def,space:310}}),a);
});
test('速さ：295 字を 0.3 秒以内に書き出し、1 字だけ変えたときはもっと速い',()=>{
  const d=full(),t0=performance.now();E.makeOTF(E.fontInput(d));const t1=performance.now()-t0;d.glyphs['3042']=hand(E,cp('あ'),{seed:9});const t2=performance.now();E.makeOTF(E.fontInput(d));const t3=performance.now()-t2;
  console.log(`  書き出し ${t1.toFixed(0)} ms、2 回目 ${t3.toFixed(0)} ms`);assert.ok(t1<300&&t3<150);
});
