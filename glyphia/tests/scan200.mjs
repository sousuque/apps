// 合成した写真で、用紙の読み取りと文字の割り当てを確かめる。200 枚を 4 つのテストに分けて並行で動かす
import { E } from './load.mjs';
import { paper, shoot, letters, mask, cropMask, alike } from './photo.mjs';
const rnd=seed=>{let s=seed*69621%2147483647||1;for(let i=0;i<5;i++)s=s*16807%2147483647;return()=>(s=s*16807%2147483647)/2147483647};
const CUSTOM=[{id:4321,kind:0,chars:[...'漢字手書文本作永遠鬱゛Aあア。'].map(c=>c.codePointAt(0))},{id:60001,kind:1,chars:Array.from({length:150},(_,i)=>0x4e00+i*7)}];
const inked=new Map();
/* 用紙ごとに、書き込んだ紙面を 1 つだけ作って使い回す */
function sheetOf(i){let v=inked.get(i);if(v)return v;const kind=i&1,q=i>>1,sh=q<4?E.groupSheet(q,kind):CUSTOM[kind],L=E.pagesOf(sh,'x'),page=L[i%L.length],G={};
  page.chars.forEach((c,k)=>{const b=E.cellOf(c),f=(a,m)=>150+(c*a+k*m)%700;G[c]=E.inkShape([{w:50,sm:0,p:[f(7,3),b.y0+f(11,5),.5,f(13,17),b.y0+f(3,29),.5]},{w:50,sm:0,p:[f(19,7),b.y0+f(23,11),.5,f(29,31),b.y0+f(31,13),.5]}])});
  v={page,G,img:paper(E,page,G,{ppm:7,ink:30+i*8})};inked.set(i,v);return v}
export function photoOf(seed,big){
  const R=rnd(seed),v=sheetOf(Math.floor(R()*10)),land=R()<.25,W=big?2700:1800,H=big?3600:2400,o={ppm:7,W:land?H:W,H:land?W:H,roll:[0,0,0,90,180,270][Math.floor(R()*6)]+(R()-.5)*24,tilt:[(R()-.5)*.6,(R()-.5)*.6],zoom:.88+R()*.1,shift:[R()*2-1,R()*2-1],shade:R()*.6,blur:.4+R()*.8,noise:2+R()*6,bend:(R()-.5)*12,seed};
  if(land&&!(o.roll>45&&o.roll<135||o.roll>225&&o.roll<315)){[o.W,o.H]=[W,H]}else if(!land&&(o.roll>45&&o.roll<135||o.roll>225&&o.roll<315)){[o.W,o.H]=[H,W]}
  return{...v,o,P:shoot(E,v.img,o)};
}
/** 1 枚を読み、用紙が合うかと、枠の位置のずれ（mm）を返す */
export function check(seed,ink){
  const{page,G,P,o}=photoOf(seed,ink),s=E.scanSheet(P,{sheets:CUSTOM}),S=E.SHEETS[page.kind],r={seed,why:s.why,ok:s.ok&&s.page.id===page.id&&s.page.page===page.page&&s.page.kind===page.kind,dots:s.dots?.join('/'),bent:s.bent,res:s.res,o};
  if(!r.ok)return r;let worst=0;const h=.5/s.res;
  page.chars.forEach((_,i)=>{const b=E.boxAt(S,i);for(const[u,v]of[[0,0],[1,0],[.5,.5],[0,1],[1,1]]){const x=b.x+u*S.box,y=b.y+v*S.box,a=s.map.at(x,y),t=P.put(x,y);worst=Math.max(worst,Math.hypot(a[0]-t[0],a[1]-t[1])/s.res)}});r.off=worst;
  if(ink){const C=E.cutCells(P,s),M=page.chars.map(c=>mask(E,G[c],c));r.wrong=0;r.low=1;for(const c of C.cells){const m=cropMask(E,c.crop),L=M.map(k=>alike(k,m)),mx=Math.max(...L);if(L[c.i]<mx-1e-6)r.wrong++;r.low=Math.min(r.low,L[c.i])}}
  return r;
}
export function run(from,n,test,assert){
  test(`合成した写真 ${from}〜${from+n-1}：用紙と向きが合い、枠のずれが 0.6 mm 以内`,()=>{
    const L=Array.from({length:n},(_,i)=>check(from+i)),bad=L.filter(r=>!r.ok||r.off>.6),off=L.filter(r=>r.ok).map(r=>r.off).sort((a,b)=>a-b);
    console.log(`  ${from}〜: 読めた ${L.filter(r=>r.ok).length}/${n}、ずれ 中央 ${off[off.length>>1]?.toFixed(2)} 最大 ${off.at(-1)?.toFixed(2)} mm、曲がりを直した ${L.filter(r=>r.bent).length}`);
    assert.deepEqual(bad.map(r=>`${r.seed} ${r.why||''} ずれ${r.off?.toFixed(2)} 点${r.dots} 傾き${r.o.tilt.map(v=>v.toFixed(2))} 回転${r.o.roll|0} 影${r.o.shade.toFixed(2)} ぼけ${r.o.blur.toFixed(1)} 雑音${r.o.noise.toFixed(1)} 曲がり${r.o.bend.toFixed(1)}`),[]);
  });
}
