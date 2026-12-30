// 用紙の寸法・識別コード・PDF と、写真から作った輪郭の正しさのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { E } from './load.mjs';
import { check } from './scan200.mjs';
import { hand } from './hand.mjs';
import { paper, shoot } from './photo.mjs';
const all=E.GROUPS.flatMap((_,i)=>[0,1].flatMap(k=>E.pagesOf(E.groupSheet(i,k),E.GROUPS[i].name)));

test('組の用紙は、標準で 4 枚、大きめで 7 枚',()=>{
  assert.deepEqual([0,1].map(k=>all.filter(p=>p.kind===k).length),[4,7]);assert.deepEqual(E.SHEETS.map(s=>s.cap),[120,63]);
  for(const k of[0,1])assert.deepEqual(all.filter(p=>p.kind===k).flatMap(p=>p.chars),E.GROUPS.flatMap(g=>g.cps));
});
test('印刷ずみの用紙が読めるように、寸法と番号を変えない',()=>{
  const p=all[0],b=E.boxAt(E.SHEETS[0],37),q=E.boxAt(E.SHEETS[1],20);assert.deepEqual([b.x,b.y,q.x,q.y],[142,94,170.5,87.5]);assert.deepEqual(E.MARKS,[[15,15],[195,15],[195,282],[15,282]]);
  assert.equal(E.codeBits({id:2,kind:1,page:1}).join(''),'1001100000000000000100001'+E.codeBits({id:2,kind:1,page:1}).slice(25).join(''));assert.equal(E.codeBits(p).length,34);
});
test('識別コード：書いて読むと戻り、1 マスの間違いは必ず見つける',()=>{
  for(const p of[{id:0,kind:0,page:0},{id:3,kind:1,page:0},{id:65535,kind:1,page:15},{id:1024,kind:0,page:7}]){const b=E.codeBits(p);assert.deepEqual(E.readBits(b),p);for(let i=0;i<34;i++){const c=[...b];c[i]^=1;assert.equal(E.readBits(c),null,'マス '+i)}}
});
test('番号から用紙が分かる。選んだ字の用紙は、その作品だけ',()=>{
  const L=[{id:5000,kind:0,chars:Array.from({length:130},(_,i)=>0x4e00+i)}];assert.equal(E.findPage({id:1,kind:0,page:0}).chars[1],0x3042);assert.equal(E.findPage({id:5000,kind:0,page:1},L).chars.length,10);
  for(const c of[{id:5000,kind:1,page:0},{id:5000,kind:0,page:2},{id:9,kind:0,page:0},{id:0,kind:0,page:1}])assert.equal(E.findPage(c,L),null);
});
test('書く枠と、そのまわりの切り出す所には、何も印刷しない',()=>{
  for(const p of all){const S=E.SHEETS[p.kind],{rects,dots}=E.sheetShapes(p),T=E.sheetTexts(p),m=E.CROP-1e-6;
    p.chars.forEach((_,i)=>{const b=E.boxAt(S,i),hit=(x0,y0,x1,y1)=>x1>b.x-m&&x0<b.x+S.box+m&&y1>b.y-m&&y0<b.y+S.box+m;
      for(const[x,y,w,h]of rects)assert.ok(!hit(x,y,x+w,y+h),`${p.name} ${i} に ${[x,y,w,h]}`);for(const[x,y,r]of dots)assert.ok(!hit(x-r,y-r,x+r,y+r));for(const t of T)if(!t.a)assert.ok(!hit(t.x,t.y-t.s*.8,t.x+t.s,t.y+t.s*.12),`${p.name} ${i} に「${t.t}」`)});
    for(const[x,y,w,h]of rects)assert.ok(x>=5&&y>=5&&x+w<=205&&y+h<=292)}
});
test('PDF：表の位置が合い、枚数と大きさが正しい',async()=>{
  const img={w:21,h:30,data:new Uint8Array(630).fill(200)},u=await E.makePDF([{page:all[0],img},{page:all[1],img:null}],'手書き'),s=Buffer.from(u).toString('latin1');assert.ok(s.startsWith('%PDF-1.5')&&s.trimEnd().endsWith('%%EOF'));
  const x=+/startxref\n(\d+)/.exec(s)[1];assert.equal(s.slice(x,x+4),'xref');s.slice(x).split('\n').slice(3).filter(l=>/ n $/.test(l)).forEach((l,i)=>assert.ok(s.startsWith(`${i+1} 0 obj`,+l.slice(0,10)),`${i+1} 番の位置`));
  assert.match(s,/\/Count 2/);assert.match(s,/MediaBox\[0 0 595\.276 841\.89\]/);assert.match(s,/FEFF624B66F8304D/);const st=/5 0 obj\n<<\/Filter\/FlateDecode\/Length (\d+)>>\nstream\n/.exec(s),a=st.index+st[0].length;assert.match(zlib.inflateSync(u.subarray(a,a+ +st[1])).toString(),/re f/);
});
test('写真から作った輪郭は、元の形と面積・外枠が合う',()=>{
  const page=E.pagesOf(E.groupSheet(1,0),'x')[0],pick=page.chars.filter((_,i)=>i%7===0),G={};for(const c of pick)G[c]=hand(E,c,{w:55,seed:3}).c;const P=shoot(E,paper(E,page,G),{W:2550,H:3400,tilt:[.15,-.2],roll:2,shade:.4,blur:.7,noise:4,bend:2,seed:9}),s=E.scanSheet(P);assert.ok(s.ok);
  const C=E.cutCells(P,s),ar=c=>c.reduce((t,k)=>t+E.polyArea(E.flatten(k)),0);let d=0,n=0,pts=0;assert.deepEqual(C.cells.filter(c=>c.crop).map(c=>c.cp),pick,'書いた枠だけに中身がある');
  for(const c of C.cells){if(!c.crop)continue;const r=E.traceCrop(c.crop,c.cp,{th:C.th,blur:C.blur,d:0,sm:50}),a=E.boundsOf(G[c.cp]),b=E.boundsOf(r.c),z=ar(r.c)/ar(G[c.cp])-1;assert.ok(Math.abs(z)<.07,`${E.hex(c.cp)} 面積 ${z.toFixed(3)}`);assert.ok(a.every((v,i)=>Math.abs(v-b[i])<16),`${E.hex(c.cp)} 外枠 ${a.map(Math.round)} ${b}`);d+=z;n++;pts+=E.countPts(r.c);assert.ok(!r.cut);for(const k of r.c)for(const p of k)assert.ok(Number.isInteger(p.x)&&Number.isInteger(p.y))}
  assert.ok(Math.abs(d/n)<.03,'平均の面積の差 '+d/n);assert.ok(pts/n<70,'点 '+pts/n);console.log(`  面積の差 平均 ${(d/n*100).toFixed(1)}%、点 平均 ${(pts/n).toFixed(0)}`);
});
test('切り分けた中身が、枠の文字と合う（1,000 万画素の写真 2 枚）',()=>{
  for(const seed of[7,12]){const r=check(seed,true);assert.ok(r.ok,r.why);assert.equal(r.wrong,0);assert.ok(r.low>.9,'一番低い一致 '+r.low)}
});
test('はみ出した字に印が付き、枠の外だけの汚れは拾わない。点は残る',()=>{
  const page=E.pagesOf(E.groupSheet(1,0),'x')[0],[a,b,c]=page.chars,sq=(x0,y0,x1,y1)=>[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];
  const P=shoot(E,paper(E,page,{[a]:[sq(300,300,1040,360)],[b]:[sq(1012,0,1030,500)],[c]:[sq(480,370,512,402)]}),{W:2100,H:2800,tilt:[0,0],roll:0,blur:.5,noise:3}),s=E.scanSheet(P),C=E.cutCells(P,s),t=i=>C.cells[i].crop?E.traceCrop(C.cells[i].crop,C.cells[i].cp,{th:C.th,blur:C.blur,d:0,sm:50}):{c:[]};
  assert.ok(t(0).cut&&t(0).c.length===1);assert.equal(t(1).c.length,0);assert.equal(t(2).c.length,1);assert.equal(C.cells.slice(4).filter(q=>q.crop&&E.traceCrop(q.crop,q.cp,{th:C.th,blur:C.blur,d:0,sm:50}).c.length).length,0,'ほかは空欄');
});
test('写真に用紙がないとき・何も書いていない用紙・粗い写真',()=>{
  const g=new Uint8Array(900*1200);for(let i=0;i<g.length;i++)g[i]=120+(i*7919%97);assert.equal(E.scanSheet({g,W:900,H:1200}).why,'marks');
  const page=E.pagesOf(E.groupSheet(3,0),'x')[0],img=paper(E,page,{}),P=shoot(E,img,{W:1700,H:2300,noise:6,shade:.5}),s=E.scanSheet(P);assert.ok(s.ok);const C=E.cutCells(P,s);assert.equal(C.cells.filter(c=>c.crop&&E.traceCrop(c.crop,c.cp,{th:C.th,blur:C.blur,d:0,sm:50}).c.length).length,0);
  assert.equal(E.scanSheet(shoot(E,img,{W:900,H:1200,blur:.4})).why,'coarse');
});
test('用紙と画像の記録を読み直しても同じ。壊れたものは除く',()=>{
  const d=E.newDoc('x'),im={img:'0123456789abcdef0123456789abcdef',x:3,y:4,mg:14,th:.41,blur:.9,d:10,sm:50},c=hand(E,0x3042).c;d.glyphs['3042']={c,src:{kind:'sheet',im},cut:1};d.glyphs['3044']={c,src:{kind:'pen',ops:[],base:c,im}};d.sheets=[{id:2000,kind:1,chars:[0x6f22],made:d.made}];d.scans=[{img:im.img,name:'英数字',at:d.made}];
  const j=JSON.parse(JSON.stringify(d));assert.deepEqual(E.checkDoc(j).doc,j);assert.deepEqual([...new Set(E.imgsOf(d))],[im.img]);assert.deepEqual(E.issuesOf(d.glyphs['3042']),['cut']);
  const x=JSON.parse(JSON.stringify(d));x.sheets=[{id:3,kind:0,chars:[65]},{id:2000,kind:9,chars:[65]},{id:2001,kind:0,chars:['a']},{id:2002,kind:0,chars:[65]},{id:2002,kind:0,chars:[66]}];x.scans=[{img:'../x'}];x.glyphs['3042'].src.im.img='x';const y=E.checkDoc(x).doc;assert.deepEqual(y.sheets.map(s=>s.id),[2002]);assert.deepEqual(y.scans,[]);assert.ok(!y.glyphs['3042'].src&&y.glyphs['3042'].c.length);
});
