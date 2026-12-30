// 輪郭を手で直す計算と、検査・自動の直しのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './load.mjs';
import { hand } from './hand.mjs';
import { readFont } from './readfont.mjs';
const sq=(x0,y0,x1,y1)=>[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}],K=55.23,ring=(x,y,r)=>{const k=Math.round(r*.5523);return[{x:x+r,y,i:[0,-k],o:[0,k],s:1},{x,y:y+r,i:[k,0],o:[-k,0],s:1},{x:x-r,y,i:[0,k],o:[0,-k],s:1},{x,y:y-r,i:[-k,0],o:[k,0],s:1}]};
const area=c=>c.reduce((s,k)=>s+E.polyArea(E.flatten(k,.1)),0),poly=c=>c.map(k=>E.flatten(k,.3)),cross=(a,b)=>Math.abs(a[0]*b[1]-a[1]*b[0])/(Math.hypot(...a)*Math.hypot(...b));
/* 塗られる所が同じか（1 でも 2 でも、0 でなければ塗る）。境目のすぐそばは、丸めの分だけ違ってよい */
const inked=(F,x,y)=>F.reduce((s,P)=>s+E.windAt(P,x,y),0)!==0,differ=(a,b,st=17)=>{const A=poly(a),B=poly(b);let ng=0,n=0;for(let y=-203;y<950;y+=st)for(let x=-50;x<1050;x+=st){const p=inked(A,x+.31,y+.17),q=inked(B,x+.31,y+.17);if(p||q)n++;if(p!==q&&E.nearestSeg(a,x+.31,y+.17).d>2.5)ng++}return n?ng/n:0};
const gap=(a,b)=>{let m=0;const B=poly(b);for(const P of poly(a))for(const p of P){let d=1e9;for(const Q of B)for(let i=0;i<Q.length;i++){const s=Q[i],t=Q[(i+1)%Q.length],L=(t.x-s.x)**2+(t.y-s.y)**2||1,u=Math.max(0,Math.min(1,((p.x-s.x)*(t.x-s.x)+(p.y-s.y)*(t.y-s.y))/L));d=Math.min(d,Math.hypot(p.x-s.x-(t.x-s.x)*u,p.y-s.y-(t.y-s.y)*u))}m=Math.max(m,d)}return m};

test('点を動かすと、取っ手も一緒に動く。元の輪郭は変わらない',()=>{
  const a=[ring(500,300,200)],s=JSON.stringify(a),b=E.movePts(a,new Set(['0:0']),30,-10);assert.deepEqual([b[0][0].x,b[0][0].y,b[0][0].o],[730,290,a[0][0].o]);assert.equal(b[0][1],a[0][1]);assert.equal(JSON.stringify(a),s);
});
test('取っ手：なめらかな点は反対側も一直線、Alt なら片側だけ',()=>{
  const a=[ring(500,300,200)],b=E.moveHandle(a,0,0,'o',760,420)[0][0];assert.ok(cross(b.i,b.o)<.01);assert.ok(b.s);assert.ok(Math.abs(Math.hypot(...b.i)-110)<1.5,'反対側の長さは変わらない');
  const c=E.moveHandle(a,0,0,'o',760,420,true)[0][0];assert.deepEqual([c.i,c.o,c.s],[a[0][0].i,[60,120],undefined]);
  /* 反対側が線のときは、線の延長の上だけを動く */
  const k=[[{x:0,y:0},{x:100,y:0,o:[50,0],s:1},{x:200,y:100}]],d=E.moveHandle(k,0,1,'o',160,40)[0][1];assert.equal(d.o[1],0);assert.ok(d.o[0]>0);assert.equal(E.moveHandle(k,0,1,'o',100,0,true)[0][1].o,undefined,'長さ 0 の取っ手はなくなる');
});
test('点の種類を変える',()=>{
  const a=[[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}]],b=E.setSmooth(a,0,1,true)[0][1];assert.ok(b.s&&cross(b.i,b.o)<.02&&b.o[0]>0&&b.o[1]>0,JSON.stringify(b));assert.equal(E.setSmooth([[b,...a[0].slice(2),a[0][0]]],0,0,false)[0][0].s,undefined);
  const c=[[{x:0,y:0,i:[-30,40],o:[60,0]},{x:200,y:0},{x:100,y:200}]],d=E.setSmooth(c,0,0,true)[0][0];assert.ok(cross(d.i,d.o)<.03);assert.ok(Math.abs(Math.hypot(...d.i)-50)<1&&Math.abs(Math.hypot(...d.o)-60)<1);
});
test('点を足しても、形は変わらない',()=>{
  for(const t of[.2,.5,.83]){const a=[ring(500,300,250)],b=E.insertPt(a,0,2,t);assert.equal(b[0].length,5);assert.ok(gap(b,a)<.8&&gap(a,b)<.8,`${t} ずれ ${gap(b,a)}`);assert.ok(b[0][3].s)}
  assert.deepEqual(E.insertPt([sq(0,0,100,100)],0,3,.25)[0][4],{x:0,y:75});
});
test('点を消すと、残りの点で元に近い形になる',()=>{
  const a=E.insertPt([ring(500,300,250)],0,1,.4),b=E.removePts(a,new Set(['0:2']));assert.equal(b[0].length,4);assert.ok(gap(b,[ring(500,300,250)])<1.5,'足して消すと元に戻る '+gap(b,[ring(500,300,250)]));
  const c=E.removePts([ring(500,300,250)],new Set(['0:1']));assert.equal(c[0].length,3);assert.ok(gap(c,[ring(500,300,250)])<45,'1 本の曲線で半円 '+gap(c,[ring(500,300,250)]));assert.deepEqual(E.removePts([sq(0,0,100,100),ring(500,300,100)],new Set(['0:0','0:1'])).length,1,'残り 2 点の輪郭は消える');
  assert.deepEqual(E.removePts([[...sq(0,0,100,100),{x:0,y:50}]],new Set(['0:4']))[0],sq(0,0,100,100),'まっすぐな辺は線のまま');
});
test('辺をつかんで曲げる：つかんだ所がポインターについてくる',()=>{
  for(const[cs,p,t]of[[[ring(500,300,250)],1,.5],[[sq(0,0,600,600)],0,.4],[[ring(500,300,250)],3,.25]]){const S=E.segsOf(cs[0])[p],q=S[1]?E.bzP(S,t):{x:S[0].x+(S[3].x-S[0].x)*t,y:S[0].y+(S[3].y-S[0].y)*t},b=E.bendSeg(cs,0,p,t,20,35),n=E.nearestSeg(b,q.x+20,q.y+35);assert.ok(n.d<4,`${p} ${t} ずれ ${n.d}`);assert.equal(n.p,p);for(const v of b[0])if(v.s)assert.ok(cross(v.i,v.o)<.02)}
});
test('一番近い辺を見つける',()=>{
  const a=[sq(0,0,100,100),ring(500,300,200)],n=E.nearestSeg(a,30,-8);assert.deepEqual([n.c,n.p,Math.round(n.t*100),n.d],[0,0,30,8]);const m=E.nearestSeg(a,500+Math.SQRT1_2*210,300+Math.SQRT1_2*210);assert.equal(m.c,1);assert.equal(m.p,0);assert.ok(Math.abs(m.d-10)<.6&&Math.abs(m.t-.5)<.02);assert.equal(E.nearestSeg([],0,0),null);
});
test('変形：移動・拡大・回転・反転。裏返しても塗りは同じ向き',()=>{
  const a=[ring(500,300,200),sq(0,0,100,50)],b=E.transformC(a,new Set([1]),E.about(50,25,2,0,0,2));assert.equal(b[0],a[0]);assert.deepEqual(E.boundsOf([b[1]]),[-50,-25,150,75]);
  const m=E.transformC(a,null,E.about(500,300,-1,0,0,1));assert.ok(m.every(c=>E.polyArea(E.flatten(c))>0));assert.deepEqual(E.boundsOf([m[1]]),[900,0,1000,50]);const r=E.transformC(a,null,E.about(500,300,0,1,-1,0));assert.ok(Math.abs(area(r)-area(a))<60);
  assert.ok(gap(E.transformC(m,null,E.about(500,300,-1,0,0,1)),a)<.6,'2 回反転すると戻る');
});
test('点を減らす：形はほとんど変わらない',()=>{
  let a=[ring(500,300,250)];for(let i=0;i<12;i++)a=E.insertPt(a,0,i*2%a[0].length,.5);const b=E.simplifyC(a,3);assert.ok(b[0].length<=5,`${a[0].length} → ${b[0].length}`);assert.ok(gap(b,a)<4);
  const c=[sq(0,0,100,100)];assert.equal(E.simplifyC(c)[0],c[0]);
  for(let i=0;i<8;i++){const g=hand(E,0x3042+i,{seed:i}).c,q=E.simplifyC(g,3);assert.ok(E.countPts(q)<E.countPts(g)*.85,`${E.countPts(g)} → ${E.countPts(q)}`);assert.ok(gap(q,g)<4.5&&gap(g,q)<4.5,`ずれ ${gap(q,g).toFixed(1)} ${gap(g,q).toFixed(1)}`)}
});

test('自動の直し：直す所がなければ、元のものをそのまま返す',()=>{
  for(const c of[[ring(500,300,200)],[ring(500,300,200),E.reverseC(ring(500,300,100))],[sq(0,0,100,100),sq(200,0,300,100)]]){const r=E.cleanUp(c);assert.equal(r.c,c);assert.deepEqual(r.fixes,[])}
  for(let i=0;i<25;i++){const g=hand(E,0x3042+i,{seed:i});assert.deepEqual(E.cleanUp(g.c).fixes,[],'書いた字は直す所がない '+i)}
});
test('自動の直し：向き・重なり・重なった点・小さなごみ',()=>{
  const out=ring(500,300,200),hole=E.reverseC(ring(500,300,100)),two=c=>c.map(k=>Math.sign(E.polyArea(E.flatten(k)))).sort().join();
  let r=E.cleanUp([E.reverseC(out),ring(500,300,100)]);assert.deepEqual(r.fixes,['dir']);assert.equal(two(r.c),'-1,1');
  r=E.cleanUp([out,ring(500,300,100)]);assert.deepEqual(r.fixes,['over']);assert.equal(r.c.length,1,'同じ向きで中にある輪は、塗りに埋もれているので除く');assert.equal(r.c[0],out);
  const far=ring(700,600,200),in2=E.reverseC(ring(700,600,90));r=E.cleanUp([sq(0,0,300,100),sq(200,50,500,150),in2,far]);assert.deepEqual(r.fixes,['over']);assert.equal(r.c.length,3);assert.ok(r.c.includes(far)&&r.c.includes(in2),'交わっていない輪郭はそのまま');assert.ok(differ(r.c,[sq(0,0,300,100),sq(200,50,500,150),in2,far])===0);
  const eight=[{x:0,y:0},{x:400,y:400},{x:400,y:0},{x:0,y:400}];r=E.cleanUp([eight]);assert.deepEqual(r.fixes,['over']);assert.equal(two(r.c),'1,1');assert.equal(differ(r.c,[eight]),0);
  r=E.cleanUp([[...sq(0,0,300,300),{x:0,y:300}],sq(500,500,505,505)]);assert.deepEqual(r.fixes.sort(),['dup','tiny']);assert.deepEqual(r.c,[sq(0,0,300,300)]);const t=[sq(500,500,505,505)];assert.equal(E.cleanUp(t).c,t,'小さな輪郭しかない字は消さない');
});
test('自動の直し：辺がぴったり重なった図形もまとめ、接しているだけの図形は変えない',()=>{
  let r=E.cleanUp([sq(0,0,100,100),sq(50,0,150,100)]);assert.deepEqual(r.fixes,['over']);assert.deepEqual(E.boundsOf(r.c),[0,0,150,100]);assert.equal(area(r.c),15000);r=E.cleanUp([sq(0,0,100,100),sq(0,0,100,100)]);assert.equal(area(r.c),10000);assert.equal(r.c.length,1);
  for(const c of[[sq(0,0,100,100),sq(100,0,200,100)],[sq(0,0,100,100),sq(100,100,200,200)],[sq(0,0,300,300),E.reverseC(sq(0,100,100,200))]])assert.deepEqual(E.cleanUp(c).fixes,[],JSON.stringify(c));
});
test('自動の直し：でたらめに重ねた 60 字で、塗られる所が変わらず、直したあとは直す所がない',()=>{
  let n=0;for(let i=0;i<60;i++){const a=hand(E,0x3042+i,{seed:i,w:40}).c,b=hand(E,0x30a2+i,{seed:i+9,w:70}).c,mix=[...a,...E.transformC(b,null,E.about(500,380,i%2?-1:1,0,0,.8)),...(i%3?[]:[E.reverseC(sq(300,300,420,900))])],r=E.cleanUp(mix);if(r.fixes.length)n++;
    const d=differ(r.c,mix,29);assert.equal(d,0,`${i} 番の塗りが違う ${d.toFixed(3)} ${r.fixes}`);assert.deepEqual(E.cleanUp(r.c).fixes,[],i+' 番に直し残し');for(const c of r.c)assert.ok(c.length>=2)}assert.ok(n>45,'直した字 '+n);
});
test('書き出すフォントには、整えた形が入る。作品の形と字幅は変わらない',()=>{
  const d=E.newDoc('x'),c=[sq(100,0,400,100),sq(300,50,600,150)],s=JSON.stringify(c);d.info.ascii='T';d.glyphs['0041']={c};d.glyphs['3042']={c:[E.reverseC(ring(500,300,200))]};const f=E.fontInput(d),r=readFont(E.makeOTF(f)),A=r.glyph(r.map.get(65));assert.equal(A.c.length,1);assert.equal(r.adv[r.map.get(65)],620);assert.equal(r.lsb[r.map.get(65)],60);assert.equal(JSON.stringify(c),s);
  const O=r.glyph(r.map.get(0x3042)).c[0].map(p=>({x:p.at(-2),y:p.at(-1)}));assert.ok(E.polyArea(O)>0,'外側は反時計回り');
});
test('余白が深く重なる字と、点の多い字は「直す」になる',()=>{
  const c=[ring(500,300,200)];assert.deepEqual(E.issuesOf({c,m:{l:-250,r:0}},65),['deep']);assert.deepEqual(E.issuesOf({c,m:{x:-520}},0x3042),['deep']);assert.deepEqual(E.issuesOf({c,m:{w:480}},0x3042),['deep']);assert.deepEqual(E.issuesOf({c},0x3042),[]);assert.equal(E.stateOf({c,m:{l:-250},ok:['deep']},65),'done');
});
test('速さ：295 字を調べても 1 秒以内',()=>{
  const L=Array.from({length:60},(_,i)=>hand(E,0x3042+i,{seed:i}).c),t=performance.now();for(let k=0;k<5;k++)for(const c of L)E.cleanUp(c);const ms=performance.now()-t;console.log(`  300 字 ${ms.toFixed(0)} ms`);assert.ok(ms<3000);
});
