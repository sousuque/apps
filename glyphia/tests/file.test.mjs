// SVG の図形・1 文字ずつの画像・作品ファイル（.glyp）のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './load.mjs';
import { hand } from './hand.mjs';
import { fillPoly, mask, alike } from './photo.mjs';
const ID=[1,0,0,1,0,0],UP=[1,0,0,-1,0,0],area=c=>c.reduce((s,k)=>s+E.polyArea(E.flatten(k,.1)),0),C=(d,m=UP,even)=>E.ruled(E.subsToC(E.parsePath(d).subs,m),even),near=(a,b,t=1)=>assert.ok(a.every((v,i)=>Math.abs(v-b[i])<=t),`${a} ≠ ${b}`);

test('path：絶対・相対・続けた数・詰めた書き方',()=>{
  const box=d=>{const b=E.boundsOf(C(d));return[b[0],-b[3],b[2],-b[1]].map(v=>v+0)};
  for(const d of['M10 20H110V70H10Z','m10 20h100v50h-100z','M10,20 110,20 110,70 10,70z','m10 20 100 0 0 50-100 0z','M10 20L110 20L110 70L10 70'])assert.deepEqual(box(d),[10,20,110,70],d);
  assert.equal(E.parsePath('M0 0L100 0L100 100L0 30').open,30);assert.equal(E.parsePath('M0 0L100 0L100 100Z').open,0);assert.equal(E.parsePath('M0 0L100 0 100 100zM200 0h50v50z').subs.length,2);
  near(box('M0 50C0 0 100 0 100 50S200 100 200 50V200H0Z'),[0,12.5,200,200]);near(box('M0 50Q50 0 100 50T200 50V200H0Z'),[0,25,200,200]);
  for(const d of['','M','x','M0 0','M0 0L1','M0 0 L nan 3','M10 10Z','M0 0A5 5 0 2 0 9 9'])assert.ok(Array.isArray(E.parsePath(d).subs),d);
});
test('path：弧。印を詰めて書いたものも読める',()=>{
  for(const d of['M0 50A50 50 0 0 1 100 50A50 50 0 0 1 0 50Z','M0 50a50 50 0 01100 0a50 50 0 01-100 0z']){const c=C(d);assert.ok(Math.abs(area(c)-Math.PI*2500)<25,`${d} ${area(c)}`);near(E.boundsOf(c),[0,-100,100,0])}
  assert.ok(Math.abs(area(C('M0 50A50 50 0 1 1 50 100L50 50Z'))-Math.PI*2500*.75)<25,'大きいほうの弧');near(E.boundsOf(C('M0 0A10 10 0 0 1 100 0Z')),[0,0,100,50],1.5);
});
test('基本の図形と、変形',()=>{
  const at=o=>(k,d=0)=>o[k]??d;assert.ok(Math.abs(area(C(E.shapeD('rect',at({x:10,y:10,width:1000,height:500,rx:100}))))-(500000-(4-Math.PI)*10000))<200);assert.ok(Math.abs(area(C(E.shapeD('ellipse',at({cx:50,cy:50,rx:40,ry:20}))))-Math.PI*800)<10);assert.equal(area(C(E.shapeD('polygon',null,'0,0 100,0 100,100'))),5000);assert.equal(E.shapeD('rect',at({width:0,height:5})),'');
  const p=(t,x,y)=>{const m=E.parseTransform(t);return[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]].map(v=>Math.round(v*1000)/1000+0)};assert.deepEqual(p('translate(10,20) scale(2)',5,5),[20,30]);assert.deepEqual(p('rotate(90)',10,0),[0,10]);assert.deepEqual(p('rotate(90 50 50)',100,50),[50,100]);assert.deepEqual(p('matrix(1 0 0 1 3 4)',1,1),[4,5]);assert.deepEqual(p('',1,2),[1,2]);assert.equal(E.parseTransform('foo(1)'),null);assert.equal(E.parseTransform('scale(2) bad'),null);
});
test('塗りの決まりと、重ねた明るい図形',()=>{
  const two='M0 0H300V300H0ZM100 100H200V200H100Z';assert.equal(area(C(two)),90000,'nonzero で同じ向きなら埋まる');assert.equal(area(C(two,UP,true)),80000,'evenodd なら穴になる');assert.equal(area(C('M0 0H300V300H0ZM100 100V200H200V100Z')),80000);assert.ok(Math.abs(area(C('M0 0H200V200H0ZM100 100H300V300H100Z',UP,true))-60000)<200,'交わる evenodd');
  const s=(d,light)=>({c:C(d),light});assert.equal(area(E.layerC([s('M0 0H300V300H0Z'),s('M100 100H200V200H100Z',true)])),80000);assert.equal(area(E.layerC([s('M0 0H100V100H0Z'),s('M50 0H150V100H50Z')])),15000);assert.deepEqual(E.layerC([s('M0 0H100V100H0Z',true)]),[]);assert.ok(Math.abs(area(E.layerC([s('M0 0H300V300H0Z'),s('M100 100H200V200H100Z',true),s('M120 120H150V150H120Z')]))-80900)<5,'穴の中にもう一度');
});
test('字の大きさに合わせる',()=>{
  const c=C('M0 0H50V100H0Z');near(E.boundsOf(E.fitToCell(c,65)),[325,0,675,700]);near(E.boundsOf(E.fitToCell(c,0x3042)),[275,-70,725,830]);near(E.boundsOf(E.fitToCell(C('M0 0H900V10H0Z'),65)),[50,0,950,10]);assert.deepEqual(E.fitToCell([],65),[]);
});
test('1 文字の画像：影があっても、元の形になる',()=>{
  for(const[cp,n]of[[0x3042,640],[65,500]]){const g=hand(E,cp,{w:60,seed:4}).c,B=E.cellOf(cp),img={g:new Uint8Array(n*n).fill(235),W:n,H:n};fillPoly(img,g.map(k=>E.flatten(k,1).map(p=>[p.x/1000*n,(B.y1-p.y)/1000*n])),50);for(let y=0;y<n;y++)for(let x=0;x<n;x++)img.g[y*n+x]*=1-.5*(x+y)/(2*n);
    const q=E.inkSquare(img.g,n),r=E.traceCrop(q.crop,cp,{th:q.th,blur:.7,d:0,sm:30});assert.ok(alike(mask(E,g,cp),mask(E,r.c,cp))>.99);assert.ok(Math.abs(area(r.c)/area(g)-1)<.05,'面積 '+area(r.c)/area(g));assert.ok(!r.cut)}
  const e=E.inkSquare(new Uint8Array(400*400).fill(200),400);assert.equal(E.traceCrop(e.crop,65,{th:e.th,blur:.7,d:0,sm:30}).c.length,0,'白紙');const full=E.inkSquare(new Uint8Array(100*100).fill(0),100,true);assert.ok(area(E.traceCrop(full.crop,0x3042,{th:.4,blur:.5,d:0,sm:30}).c)>9.5e5,'枠いっぱいの黒');
});
test('ZIP：書いて読むと戻る。壊れたものは見つける',async()=>{
  const F=[['work.json',new TextEncoder().encode('{"あ":1}'.repeat(500)),true],['img/a.png',Uint8Array.from({length:3000},(_,i)=>i*7),false],['空',new Uint8Array(0),false]],z=await E.zip(F,Date.UTC(2026,11,30)),m=await E.unzip(z);assert.equal(m.size,3);for(const[n,d]of F)assert.deepEqual(m.get(n),d,n);assert.ok(z.length<3800);assert.equal((await E.unzip(z,n=>n==='work.json')).size,1);
  assert.equal(E.crc32(new TextEncoder().encode('123456789')),0xcbf43926);const bad=z.slice();bad[z.length-1500]^=1;await assert.rejects(E.unzip(bad));for(const u of[new Uint8Array(0),new Uint8Array(50),z.subarray(0,z.length-30),new TextEncoder().encode('PK こわれた')])await assert.rejects(E.unzip(u));
});
test('作品ファイル：形・設定・画像がすべて戻る',async()=>{
  const d=E.newDoc('持ち運び'),k='0123456789abcdef0123456789abcdef',png=Uint8Array.of(0x89,0x50,1,2,3),im={img:k,x:1,y:2,mg:14,th:.4,blur:.9,d:0,sm:50};d.glyphs['3042']={c:hand(E,0x3042).c,src:{kind:'sheet',im}};d.glyphs['0041']={...hand(E,65),m:{l:10,r:20}};d.glyphs['3044']={c:hand(E,0x3044).c,src:{kind:'svg',im:{...im,mg:0,tr:1024,fit:1}}};d.kern=[[65,86,-40]];d.sheets=[{id:3000,kind:0,chars:[0x6f22],made:d.made}];
  const u=await E.packWork('abcd1234ef',d,new Map([[k,png]])),r=await E.unpackWork(u),j=JSON.parse(JSON.stringify(d));assert.equal(r.id,'abcd1234ef');assert.equal(r.skip,0);assert.deepEqual(r.doc,j);assert.deepEqual(r.imgs.get(k),{data:png,type:'image/png'});
  const w=o=>E.zip([['work.json',new TextEncoder().encode(JSON.stringify(o)),true],['img/../x.png',png,false]]);await assert.rejects(E.unpackWork(await w({app:'other',doc:d})));await assert.rejects(E.unpackWork(await w({app:'glyphia',doc:{v:9}})));await assert.rejects(E.unpackWork(await E.zip([['a',png,false]])));const t=await E.unpackWork(await w({app:'glyphia',id:'../x',doc:d}));assert.equal(t.id,'');assert.equal(t.imgs.size,0);
});
