// 性能と見た目の確認用。開発サーバーの画面のコンソール（または自動操作）で
//   await import('/tests/bench.js'); await bench.run()
// のように使う（前の版と比べるときは node atelia/tests/perf.mjs）。index.html を読み直して内部の関数に触れるようにするので、確認が終わったら再読み込みする。
const src = await (await fetch(location.pathname.replace(/[^/]*$/, 'index.html'), { cache: 'no-store' })).text();
const hooked = src.replace(/window\.__e=s=>eval\(s\);\n/, '').replace(/\}\)\(\);\s*<\/script>/, 'window.__e=s=>eval(s);})();</script>');
document.open(); document.write(hooked); document.close();
await new Promise(r => setTimeout(r, 1500));

window.__e(`window.__bench=(kind)=>{
  const doc=createDocObj({name:'bench',w:4000,h:4000,unit:'px',dpi:72});const ab=doc.children[0];
  const ic=document.createElement('canvas');ic.width=ic.height=1200;const x=ic.getContext('2d');
  const g=x.createLinearGradient(0,0,1200,1200);g.addColorStop(0,'#c33');g.addColorStop(1,'#36c');x.fillStyle=g;x.fillRect(0,0,1200,1200);
  for(let i=0;i<400;i++){x.fillStyle='hsl('+i*7+',60%,50%)';x.fillRect((i*97)%1200,(i*53)%1200,40,40)}
  doc.assets.a1={id:'a1',type:'image',data:ic.toDataURL('image/jpeg',.9),w:1200,h:1200,name:'b'};
  const kids=[],P=c=>({type:'solid',color:c,alpha:.9,visible:true});
  for(let i=0;i<50;i++){
    const pos={x:(i*577)%3000,y:(i*911)%3000,w:1000,h:900,rotation:i%5*7};
    let n;
    if(i%5===0)n=mkNode('image',Object.assign({asset:'a1',ix:0,iy:0,iw:1000,ih:900},pos));
    else if(i%5===1){n=mkNode('text',Object.assign({},pos));n.text.content='atelia 性能テスト';n.text.size=120;n.fills=[P('#222222')]}
    else{n=mkNode(['rect','ellipse','star'][i%3],Object.assign({},pos));n.fills=[{type:'linear',angle:45,visible:true,stops:[{pos:0,color:'#ffcc00',alpha:1},{pos:1,color:'#cc0066',alpha:.7}]}]}
    if(kind==='fx'&&i%5===2)n.effects=[{type:'shadow',visible:true,color:'#000000',alpha:.4,x:10,y:20,blur:40},{type:'innerShadow',visible:true,color:'#ffffff',alpha:.6,x:6,y:6,blur:20}];
    if(kind==='blend'&&i%5===3&&i<30)n.blend='multiply';
    if(kind==='adj'&&i%5===0)n.adj={brightness:20,contrast:10,saturation:20};
    kids.push(n);
  }
  if(kind==='layer'){const n=mkNode('adjust',{x:0,y:0,w:4000,h:4000});n.adj={brightness:20,saturation:30,temperature:25};kids.splice(25,0,n)}
  ab.children=kids;loadDoc(doc);return new Promise(r=>setTimeout(r,1500));
};
window.__view=(zoom)=>{if(zoom){S.view.z=zoom;S.view.x=-1500*zoom;S.view.y=-1500*zoom}else fitAll()};
window.__frame=(overlay=true)=>{render(overlay);ctx.getImageData(0,0,1,1)};
/* 動かすオブジェクトを選んで、ドラッグ中の状態にする */
window.__drag=(i)=>{const n=S.doc.children[0].children.filter(k=>k.type!=='adjust')[i];S.sel=[n.id];drag={mode:'move',start:{x:0,y:0},ids:[n.id],moved:true};return n};
window.__end=()=>{drag=null};
window.__time=(i,cached,count=14)=>{
  const n=__drag(i),x0=n.x,t=[];if(!cached)__end();
  __frame();
  for(let k=0;k<count;k++){n.x+=5;const a=performance.now();__frame();t.push(performance.now()-a)}
  __end();n.x=x0;t.sort((a,b)=>a-b);return+t[t.length>>1].toFixed(1);
};
/* キャッシュを使った描画と使わない描画の画素を比べる */
window.__diff=(i)=>{
  const n=__drag(i);__frame(false);n.x+=40;n.y+=25;__frame(false);
  const a=ctx.getImageData(0,0,cv.width,cv.height).data;
  __end();FXCACHE.clear();invalidateRender();__frame(false);
  const b=ctx.getImageData(0,0,cv.width,cv.height).data;
  n.x-=40;n.y-=25;
  let max=0,cnt=0;for(let k=0;k<a.length;k++){const d=Math.abs(a[k]-b[k]);if(d>max)max=d;if(d>2)cnt++}
  return{max,over2:cnt,of:a.length};
};
`);
window.bench = {
  async run() {
    const out = {};
    for (const kind of ['plain', 'fx', 'blend', 'adj', 'layer']) {
      await window.__bench(kind);
      for (const [label, z] of [['fit', 0], ['100%', 1]]) {
        window.__e(`__view(${z})`);
        const top = 47, mid = 12;
        out[`${kind} ${label}`] = {
          diffTop: window.__e(`__diff(${top})`), diffMid: window.__e(`__diff(${mid})`),
          full: window.__e(`__time(${top},false)`), cachedTop: window.__e(`__time(${top},true)`), cachedMid: window.__e(`__time(${mid},true)`),
        };
      }
    }
    return out;
  },
};

window.__e(`
/* WebGL と CPU の色調補正が同じ結果になるかを調べる */
window.__adj=()=>{
  const w=300,h=200,src=document.createElement('canvas');src.width=w;src.height=h;const x=src.getContext('2d');
  for(let i=0;i<w;i+=10)for(let j=0;j<h;j+=10){x.fillStyle='rgba('+(i*255/w|0)+','+(j*255/h|0)+','+((i+j)%256)+','+(j>150?0.5:1)+')';x.fillRect(i,j,10,10)}
  const cases={temperature:{temperature:40},tint:{tint:-50},vibrance:{vibrance:60},levels:{blackIn:30,whiteIn:220,gamma:1.4},curve:{curve:{rgb:[[0,0],[128,170],[255,255]],r:[[0,20],[255,235]]}},
    balance:{balance:{shadows:[30,0,-20],mid:[-10,25,0],highlights:[0,0,40]}},gmap:{gmap:{type:'linear',stops:[{pos:0,color:'#1f2a44',alpha:1},{pos:1,color:'#ffd27a',alpha:1}]}},
    posterize:{posterize:5},threshold:{threshold:120},sharpen:{sharpen:50},mix:{brightness:15,contrast:20,saturation:-30,temperature:20,sharpen:30,blur:1}};
  const out={};
  for(const[name,a]of Object.entries(cases)){
    const p=runAdjust(src,w,h,a,1,false).getContext('2d').getImageData(0,0,w,h).data;
    const q=runAdjust(src,w,h,a,1,true).getContext('2d').getImageData(0,0,w,h).data;
    let max=0,sum=0;for(let k=0;k<p.length;k++){const d=Math.abs(p[k]-q[k]);sum+=d;if(d>max)max=d}
    out[name]={max,avg:+(sum/p.length).toFixed(3)};
  }
  return{gl:!!adjustGL(w,h),out};
};
`);
