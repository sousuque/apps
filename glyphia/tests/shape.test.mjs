// 書いた線から輪郭を作るところのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './load.mjs';
import { hand } from './hand.mjs';
const all=E.charsOf(E.newDoc('x').set);
const line=(P,w=50,o={})=>({w,sm:30,p:P.flatMap(([x,y,p=.5])=>[x,y,p]),...o});
const area=c=>c.reduce((s,k)=>s+E.polyArea(E.flatten(k)),0);

test('書いた線の形：まっすぐな線は、太さと長さが合い、点が少ない',()=>{
  const c=E.inkShape([line([[200,300],[800,300]],100)]),b=E.boundsOf(c);assert.equal(c.length,1);assert.ok(c[0].length<=10,'点 '+c[0].length);
  for(const[i,v]of[150,250,850,350].entries())assert.ok(Math.abs(b[i]-v)<2,b.join());assert.ok(Math.abs(area(c)-(600*100+Math.PI*2500))<600,area(c));
});
test('線が交わると 1 つの形になり、囲んだ所は穴になる',()=>{
  const c=E.inkShape([line([[200,0],[500,700]]),line([[500,700],[800,0]]),line([[310,250],[690,250]])]),s=c.map(k=>Math.sign(E.polyArea(E.flatten(k))));
  assert.deepEqual(s.sort(),[-1,1]);assert.ok(E.countPts(c)<=24,'点 '+E.countPts(c));
});
test('消した線の所だけが削れる',()=>{
  const a=[line([[100,400],[900,400]],100)],c=E.inkShape([...a,line([[500,200],[500,600]],80,{e:1})]);assert.equal(c.length,2);
  assert.ok(Math.abs(area(E.inkShape(a))-area(c)-80*100)<400);assert.deepEqual(E.inkShape([...a,line([[0,400],[1000,400]],200,{e:1})]),[]);
  assert.equal(E.inkShape([line([[500,100],[500,700]])],E.inkShape(a)).length,1,'前からあった輪郭に書き足す');
});
test('筆圧で太さが変わり、点が増えすぎない',()=>{
  const P=Array.from({length:41},(_,i)=>[100+20*i,400+100*Math.sin(i*.15),i/40]),c=E.inkShape([line(P,90,{pr:1})]),b=E.boundsOf(c);
  assert.equal(c.length,1);assert.ok(c[0].length<=30,'点 '+c[0].length);assert.ok(b[2]-900>55&&100-b[0]<35,b.join());
});
test('でたらめな線 80 字：輪郭の向き・大きさ・点の数がおかしくならない',()=>{
  let pts=0;for(let i=0;i<80;i++){
    const g=hand(E,all[i*2%295],{seed:i,w:20+i%5*30}),L=g.src.ops.map(E.inkLoop);assert.ok(g.c.length,'形がある '+i);pts+=E.countPts(g.c);
    let out=0;for(const c of g.c){assert.ok(c.length>=2);for(const p of c)assert.ok(Number.isInteger(p.x)&&Number.isInteger(p.y));const s=E.polyArea(E.flatten(c));if(s>0)out++;assert.ok(Math.abs(s)>50,'小さすぎる輪郭 '+s)}
    assert.ok(out>=1);
    /* 塗られる所を点で調べ、もとの線の内側と比べる */
    const F=g.c.map(c=>E.flatten(c)),wind=(P,x,y)=>{let w=0;for(let j=0;j<P.length;j++){const a=P[j],b=P[(j+1)%P.length];if((a.y<=y)!==(b.y<=y)&&(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x>x)w+=b.y>a.y?1:-1}return w};
    let ng=0,n=0;for(let y=-200;y<900;y+=31)for(let x=5;x<1000;x+=31){const a=F.reduce((s,P)=>s+wind(P,x,y),0),b=L.some(P=>wind(P,x,y)!==0);n++;if(a!==0&&a!==1)assert.fail('巻き数 '+a);if((a!==0)!==b)ng++}
    assert.ok(ng/n<.006,`${i} 番の形が違う ${ng}/${n}`);
  }
  assert.ok(pts/80<60,'平均の点 '+pts/80);
});
test('曲線の当てはめ：もとの線からのずれは 2 単位以内（端がふくらまない）',()=>{
  const near=(p,L)=>{let m=1e9;for(let i=0;i<L.length;i++){const a=L[i],b=L[(i+1)%L.length],dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));m=Math.min(m,Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t))}return m};
  const step=P=>P.slice(1).flatMap(([x,y],k)=>Array.from({length:5},(_,i)=>[P[k][0]+(x-P[k][0])*(i+1)/5,P[k][1]+(y-P[k][1])*(i+1)/5]));
  for(const P of [[[470,800],[430,60]],[[250,650],[720,680]],[[650,560],[480,120],[250,200],[330,420],[640,440],[760,250],[600,60]],[[200,200],[800,210]]])for(const w of [20,50,120]){
    const op=line([P[0],...step(P)],w),raw=E.boolLoops(E.boolPieces([{sets:[E.mkSet([E.inkLoop(op)],'nonzero')]}]),l=>l[0]).filter(l=>Math.abs(E.polyArea(l))>=100),fit=E.inkShape([op]).map(c=>E.flatten(c,.1));
    let worst=0;for(const c of fit)for(const p of c)worst=Math.max(worst,Math.min(...raw.map(l=>near(p,l))));for(const l of raw)for(const p of l)worst=Math.max(worst,Math.min(...fit.map(c=>near(p,c))));
    assert.ok(worst<2.3,`太さ ${w}：${worst.toFixed(2)}`);
  }
});
test('外枠は、曲線のふくらみまで入れて測る',()=>{
  const b=E.boundsOf([[{x:0,y:0,o:[0,100]},{x:100,y:0,i:[0,100]}]]);assert.ok(Math.abs(b[3]-75)<1e-6&&b[1]===0,b.join());
});
