/* SVG か画像を、開いている字に入れる（仕様書の 16.1・16.2） */
const colorCx=document.createElement('canvas').getContext('2d');
/* 色 → 明るさ（0〜255）。塗らないなら null、読めなければ undefined */
function lightOf(v){
  v=String(v).trim();if(!v||v==='none'||v==='transparent')return null;if(/^(currentcolor|inherit|context-fill)$/i.test(v))return 0;if(/^url/i.test(v))return undefined;
  const get=b=>{colorCx.fillStyle=b;colorCx.fillStyle=v;return colorCx.fillStyle},a=get('#000001');if(a!==get('#fffffe'))return undefined;
  const n=a[0]==='#'?[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)).concat(1):numsOf(a);if(n[3]===0)return null;if(n[3]<1)return undefined;return n[0]*.299+n[1]*.587+n[2]*.114;
}
/** SVG の文 → { box: [x, y, 幅, 高さ], shapes: 塗りだけの図形の並び。線・ぼかしなどがあれば null, text: 絵として描くための文 } */
function readSVG(text){
  const D=new DOMParser().parseFromString(text,'image/svg+xml'),root=D.documentElement;if(root.localName!=='svg'||D.querySelector('parsererror'))throw new Say('SVG を読めませんでした（壊れているようです）');
  const L=[],style=!!D.querySelector('style');let plain=true;const skip=new Set(['title','desc','metadata','defs','symbol','script','linearGradient','radialGradient','namedview']);
  const walk=(el,st,m)=>{
    if(!plain||skip.has(el.localName))return;const css=Object.fromEntries((el.getAttribute('style')||'').split(';').map(s=>s.split(':').map(t=>t.trim())).filter(p=>p.length===2)),get=k=>css[k]??el.getAttribute(k);
    if(get('display')==='none')return;if(style&&el.getAttribute('class'))return void(plain=false);for(const k of['filter','clip-path','mask','mix-blend-mode'])if(get(k)&&!/^(none|normal)$/.test(get(k)))return void(plain=false);
    const s={...st};for(const[k,a]of[['fill','fill'],['rule','fill-rule'],['stroke','stroke'],['sw','stroke-width'],['vis','visibility'],['fo','fill-opacity']]){const v=get(a);if(v!=null&&v!=='inherit')s[k]=v}
    const o=get('opacity');if(o!=null&&parseFloat(o)<1){if(parseFloat(o)===0)return;return void(plain=false)}const t=get('transform');if(t){const q=parseTransform(t);if(!q)return void(plain=false);m=mul(m,q)}
    if(el===root||el.localName==='g'||el.localName==='a'){for(const c of el.children)walk(c,s,m);return}
    const d=el.localName==='path'?el.getAttribute('d')||'':['rect','circle','ellipse','polygon','polyline'].includes(el.localName)?shapeD(el.localName,(k,z=0)=>{const v=parseFloat(el.getAttribute(k));return Number.isFinite(v)?v:z},el.getAttribute('points')):null;
    if(d===null){if(el.localName==='line'&&lightOf(s.stroke)==null)return;return void(plain=false)}if(s.vis==='hidden'||!d)return;
    if(lightOf(s.stroke)!==null&&parseFloat(s.sw)!==0)return void(plain=false);const l=lightOf(s.fill);if(l===null||parseFloat(s.fo)===0)return;if(l===undefined||parseFloat(s.fo)<1)return void(plain=false);L.push({d,m,even:s.rule==='evenodd',light:l>=128});
  };
  walk(root,{fill:'#000',rule:'nonzero',stroke:'none',sw:'1',vis:'',fo:'1'},[1,0,0,1,0,0]);
  let box=numsOf(root.getAttribute('viewBox')||'');if(box.length!==4||!(box[2]>0&&box[3]>0)){const w=parseFloat(root.getAttribute('width')),h=parseFloat(root.getAttribute('height'));box=w>0&&h>0&&!/%/.test(root.getAttribute('width'))?[0,0,w,h]:null}
  if(!box&&plain&&L.length){const b=boundsOf(L.flatMap(s=>subsToC(parsePath(s.d).subs,mul([1,0,0,-1,0,0],s.m))));if(b)box=[b[0],-b[3],b[2]-b[0]||1,b[3]-b[1]||1]}box||=[0,0,300,150];
  /* 絵として描くときの大きさを、はっきり書いておく。画像として読むので、スクリプトも外の参照も動かない */
  root.setAttribute('viewBox',box.join(' '));const k=1024/Math.max(box[2],box[3]);root.setAttribute('width',box[2]*k);root.setAttribute('height',box[3]*k);root.setAttribute('preserveAspectRatio','xMidYMid meet');
  return{box,shapes:plain?L:null,text:new XMLSerializer().serializeToString(D)};
}
/** 塗りだけの SVG → 輪郭。o = { inv: 明るい所を文字にする, fit } */
function vectorC(S,cp,o){
  const[x,y,w,h]=S.box,B=cellOf(cp),k=1000/Math.max(w,h),M=[k,0,0,-k,500-(x+w/2)*k,B.y1-500+(y+h/2)*k];let open=0;
  let L=S.shapes.map(s=>{const p=parsePath(s.d),m=mul(M,s.m);open=Math.max(open,p.open*Math.sqrt(Math.abs(m[0]*m[3]-m[1]*m[2])));return{c:ruled(subsToC(p.subs,m),s.even),light:s.light}}).filter(s=>s.c.length);
  /* 画面全体を覆う図形は背景。暗い背景なら、明るい図形を文字とする */
  const W=w*k,H=h*k,full=s=>{const b=boundsOf(s.c);return s.c.length===1&&b[2]-b[0]>=W*.98&&b[3]-b[1]>=H*.98&&Math.abs(polyArea(flatten(s.c[0])))>=W*H*.96};let inv=!!o.inv;while(L.length>1&&full(L[0])){if(!L[0].light)inv=!inv;L=L.slice(1)}
  if(inv)L=L.map(s=>({...s,light:!s.light}));const c=layerC(L);return{c:o.fit?fitToCell(c,cp):c,open:open>20};
}
/* 絵を、枠いっぱいの正方形（1 辺 n）の明るさにする。at = [x, y, 1 辺]（元の絵の画素）。inv なら明るい所を墨にする */
function squareOf(img,w,h,n,at,inv,pen){
  const c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d',{willReadFrequently:true}),k=n/at[2];x.fillStyle=inv?'#000':'#fff';x.fillRect(0,0,n,n);x.imageSmoothingQuality='high';x.drawImage(img,-at[0]*k,-at[1]*k,w*k,h*k);
  const d=x.getImageData(0,0,n,n).data,g=new Uint8Array(n*n);for(let i=0,j=0;j<g.length;i+=4,j++){const v=pen?(inv?Math.max(d[i],d[i+1],d[i+2]):Math.min(d[i],d[i+1],d[i+2])):d[i]*.299+d[i+1]*.587+d[i+2]*.114;g[j]=inv?255-v:v}c.width=0;return g;
}
const loadImg=blob=>new Promise((res,rej)=>{const u=URL.createObjectURL(blob),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);res(i)};i.onerror=()=>{URL.revokeObjectURL(u);rej(new Say('絵として描けませんでした'))};i.src=u});
const isSVG=f=>/\.svgz?$/i.test(f.name)||f.type==='image/svg+xml';
/* SVG の文を読む。縮めたもの（.svgz）は元に戻す */
async function svgText(f){const b=new Uint8Array(await f.arrayBuffer());if(b[0]!==0x1f||b[1]!==0x8b)return new TextDecoder().decode(b);const r=new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),L=[];let n=0;for(;;){const{done,value}=await r.read();if(done)break;n+=value.length;if(n>40e6)throw new Say('ファイルが大きすぎます');L.push(value)}return new Blob(L).text()}
/* 墨のある所を囲む正方形（at の中の割合で [x, y, 1 辺]）。まわりに少し余白を取る */
function inkSpot(q,n){const lv=q.th*255,g=q.crop.ink;let x0=n,y0=n,x1=-1,y1=-1;for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(g[y*n+x]>=lv){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}if(x1<0)return null;const s=Math.max(x1-x0,y1-y0,n*.02)*1.12;return[((x0+x1)/2-s/2)/n,((y0+y1)/2-s/2)/n,s/n]}
/** 開いている字に、SVG か画像を入れる画面 */
async function shapeDialog(file){
  if(!A.doc||A.view!=='edit'||A.cur==null){toast('編集の画面で、入れる字を開いてください');return}if(phoneOnly('SVG と画像の読み込み'))return;endDraw();
  const cp=A.cur,O={fit:false,inv:false,d:0,sm:0,add:false},R={c:[]};let S=null,img=null,w=0,h=0,at=null,q=null,n=0,gen=0,timer=0;
  try{
    if(file.size>40e6)throw new Say('ファイルが大きすぎます');
    if(isSVG(file)){S=readSVG(await svgText(file));if(S.shapes&&!S.shapes.length)throw new Say('塗られた形が見つかりません');img=await loadImg(new Blob([S.text],{type:'image/svg+xml'}));w=img.naturalWidth||1024;h=img.naturalHeight||1024}
    else{const P=await openPhoto(file);img=P.view;w=img.width;h=img.height;O.sm=50}
  }catch(e){if(!(e instanceof Say))console.warn(e);toast(e instanceof Say?e.message:'読み込めませんでした',true);return}
  const vec=!!S?.shapes,side=Math.max(w,h);at=[(w-side)/2,(h-side)/2,side];if(S&&!vec){/* まわりが暗い絵なら、明るい所を文字とする */const g=squareOf(img,w,h,64,at,false,false);let s=0;for(let i=0;i<64;i++)s+=g[i]+g[63*64+i]+g[i*64]+g[i*64+63];O.inv=s/256<90}
  let zs=at[2];
  /* 枠に比べて小さく描いた SVG は、はじめから字の大きさに合わせる */
  if(vec){const b=boundsOf(vectorC(S,cp,O).c);O.fit=!!b&&Math.max(b[2]-b[0],b[3]-b[1])<580}else if(S){const g=inkSpot(inkSquare(squareOf(img,w,h,256,at,O.inv,false),256,true),256);O.fit=!!g&&g[2]/1.12<.58}
  const cur=G(cp),VW=260,B=cellOf(cp);
  const view=()=>{const c=$('#yC');if(!c)return;const x=c.getContext('2d'),k=c.width/side;x.setTransform(1,0,0,1,0,0);x.fillStyle=COL.ph;x.fillRect(0,0,c.width,c.height);/* 透明なところは紙の色にする。暗いテーマでも、黒い線が見えるように */x.fillStyle=O.inv?'#16181d':'#fff';x.fillRect((side-w)/2*k,(side-h)/2*k,w*k,h*k);x.drawImage(img,(side-w)/2*k,(side-h)/2*k,w*k,h*k);if(S)return;const X=(at[0]+(side-w)/2)*k,Y=(at[1]+(side-h)/2)*k,Z=at[2]*k;x.fillStyle=COL.bg;x.globalAlpha=.6;x.beginPath();x.rect(0,0,c.width,c.height);x.rect(X,Y+Z,Z,-Z);x.fill('evenodd');x.globalAlpha=1;for(const[col,l]of[[COL.bg,5],[COL.acc,2]]){x.strokeStyle=col;x.lineWidth=l;x.strokeRect(X,Y,Z,Z)}x.fillStyle=COL.bg;x.strokeStyle=COL.acc;x.lineWidth=2;for(const[a,b]of[[X,Y],[X+Z,Y],[X,Y+Z],[X+Z,Y+Z]]){x.fillRect(a-7,b-7,14,14);x.strokeRect(a-7,b-7,14,14)}};
  const result=()=>{const e=$('#yR');if(!e)return;const y=v=>-v;e.innerHTML=`<svg viewBox="0 ${-B.y1} 1000 1000" aria-hidden="true"><path d="M0 0H1000${isProp(cp)?`M0 ${y(EM.cap)}H1000M0 ${y(EM.xh)}H1000`:`M500 ${-B.y1}V${-B.y0}M50 ${-B.y1+50}h900v900h-900z`}" fill="none" stroke="var(--line)" stroke-width="4"/><path d="${pathD(O.add&&hasShape(cur)?[...cur.c,...R.c]:R.c)}" fill="var(--ink)"/></svg>`;const m=$('#yN');if(m)m.textContent=R.c.length?`輪郭 ${R.c.length}・点 ${countPts(R.c)}${R.open?'。閉じていない線を、まっすぐにつないで閉じました。':''}`:'文字になる暗い所がありません。「明るい所を文字にする」か「濃さ」を変えてみてください。';const b=$('#dlg button[type=submit]');if(b)b.disabled=!R.c.length};
  const make=async src=>{const me=++gen;
    if(vec){Object.assign(R,vectorC(S,cp,O));return result()}
    if(src||!q){n=S?1024:640;zs=at[2];q=inkSquare(squareOf(img,w,h,n,at,O.inv,!S),n,!!S);/* 大きさを合わせるときは、墨のある所を拡大して読み直す */if(O.fit){const g=inkSpot(q,n);if(g&&g[2]<.9){zs=g[2]*at[2];q=inkSquare(squareOf(img,w,h,n,[at[0]+g[0]*at[2],at[1]+g[1]*at[2],zs],O.inv,!S),n,!!S)}}}
    try{const[r]=await job('trace',{list:[{crop:q.crop,cp,th:q.th,blur:S?.6:Math.max(.6,.6*n/zs)}],d:O.d,sm:O.sm});if(me!==gen||!dlg.open)return;R.c=O.fit?fitToCell(r.c,cp):r.c;result()}catch(e){if(me!==gen||stopped(e))return;console.error(e);const m=$('#yN');if(m)m.textContent='輪郭を作れませんでした。'}};
  const soonMake=src=>{clearTimeout(timer);timer=setTimeout(()=>make(src),90)};
  dialog({title:`「${chr(cp)}」に入れる`,sub:S?vec?'SVG（曲線のまま）':'SVG（絵から輪郭を作る）':'画像',cls:'wide',ok:'入れる',body:`<div class="ldr"><figure><canvas id="yC" width="${VW*2}" height="${VW*2}" ${S?'':'tabindex="0" role="application" aria-label="切り抜く範囲。矢印で動かし、+ と - で大きさを変える"'}></canvas><figcaption>${S?esc(file.name):'文字を囲む（引いて動かす・角で大きさを変える）'}</figcaption></figure><figure><div id="yR"></div><figcaption id="yN" aria-live="polite">読み取っています…</figcaption></figure></div>
      <div class="chips" id="yF"><button class="chip" type="button" data-v="" aria-pressed="${!O.fit}">${S?'SVG の枠に合わせる':'囲んだ所を枠に合わせる'}</button><button class="chip" type="button" data-v="1" aria-pressed="${O.fit}">形を字の大きさに合わせる</button></div><div class="chips" style="margin-top:8px"><button class="chip" type="button" id="yI" aria-pressed="${O.inv}">明るい所を文字にする</button></div>${vec?'':`<div style="max-width:380px;margin-top:10px">${sliderHTML('yD','濃さ',-50,50,0,0)+sliderHTML('yS','なめらかさ',0,100,O.sm,O.sm)}</div>`}${hasShape(cur)?'<div class="chips" id="yA" style="margin-top:12px"><button class="chip" type="button" data-v="" aria-pressed="true">今の形と置きかえる</button><button class="chip" type="button" data-v="1" aria-pressed="false">今の形に足す</button></div>':''}<p class="hint" style="margin-top:14px">自分で書いたものか、使ってよいと決められているものを使ってください。</p>`,
    setup:d=>{
      view();make(true);pick($('#yF',d),v=>{O.fit=!!v;make(!vec)});$('#yI',d).addEventListener('click',e=>{O.inv=!O.inv;e.currentTarget.setAttribute('aria-pressed',O.inv);view();make(true)});if($('#yA',d))pick($('#yA',d),v=>{O.add=!!v;result()});if(!vec){wireSlider($('#yD',d),v=>{O.d=v;soonMake()});wireSlider($('#yS',d),v=>{O.sm=v;soonMake()})}if(S)return;
      const c=$('#yC',d),P=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)/r.width*side-(side-w)/2,(e.clientY-r.top)/r.height*side-(side-h)/2]};let g=null;
      c.addEventListener('pointerdown',e=>{const[x,y]=P(e),t=side*.06,cs=[[0,0],[1,0],[0,1],[1,1]].find(([a,b])=>Math.abs(at[0]+a*at[2]-x)<t&&Math.abs(at[1]+b*at[2]-y)<t),inside=x>at[0]&&y>at[1]&&x<at[0]+at[2]&&y<at[1]+at[2];c.setPointerCapture(e.pointerId);g=cs?{m:'size',fx:at[0]+(1-cs[0])*at[2],fy:at[1]+(1-cs[1])*at[2]}:inside&&at[2]<side*.97?{m:'move',dx:x-at[0],dy:y-at[1]}:{m:'size',fx:x,fy:y,fresh:true}});
      c.addEventListener('pointermove',e=>{if(!g)return;const[x,y]=P(e);if(g.m==='move')at=[x-g.dx,y-g.dy,at[2]];else{const s=Math.max(Math.abs(x-g.fx),Math.abs(y-g.fy));if(s<side*.03)return;at=[x<g.fx?g.fx-s:g.fx,y<g.fy?g.fy-s:g.fy,s]}view();soonMake(true)});for(const t of['pointerup','pointercancel'])c.addEventListener(t,()=>{g=null});
      c.addEventListener('keydown',e=>{const s=side*(e.shiftKey?.05:.01),m={ArrowLeft:[-s,0,0],ArrowRight:[s,0,0],ArrowUp:[0,-s,0],ArrowDown:[0,s,0],'+':[-s/2,-s/2,s],';':[-s/2,-s/2,s],'=':[-s/2,-s/2,s],'-':[s/2,s/2,-s]}[e.key];if(!m||at[2]+m[2]<side*.03||at[2]+m[2]>side*1.6)return;e.preventDefault();at=at.map((v,i)=>v+m[i]);view();soonMake(true)});
    },
    onOk:async()=>{
      clearTimeout(timer);await make();if(!R.c.length)return false;const add=O.add&&hasShape(cur);let src={kind:add?'hand':S?'svg':'image'};
      if(!vec&&!add){const k=await putImg(await cropBlob(q.crop));src.im={img:k,x:0,y:0,mg:0,th:+q.th.toFixed(4),blur:+(S?.6:Math.max(.6,.6*n/zs)).toFixed(3),d:O.d,sm:O.sm,tr:n,...(O.fit?{fit:1}:{})}}
      clearSel();commit(`${S?'SVG':'画像'}を入れる：${chr(cp)}`,{glyphs:{[hex(cp)]:{c:add?[...cur.c,...R.c]:R.c,src,...(R.open?{open:1}:{})}}});
    }});
}
const chooseShape=()=>{if(phoneOnly('SVG と画像の読み込み'))return;$('#fShape').click()};
$('#fShape').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)shapeDialog(f)});
/* 貼り付け：編集の画面で、SVG の文か画像を貼ると、開いている字に入れる */
addEventListener('paste',e=>{if(!A.id||IM||A.view!=='edit'||document.querySelector('dialog[open]')||e.target.matches?.('input,textarea'))return;const d=e.clipboardData,f=[...(d?.files||[])].find(f=>f.type.startsWith('image/')),t=d?.getData('text/plain')||'';if(f){e.preventDefault();shapeDialog(f)}else if(/<svg[\s>]/i.test(t.slice(0,4000))){e.preventDefault();shapeDialog(new File([t],'貼り付けた SVG.svg',{type:'image/svg+xml'}))}});
/* 画面のどこに落としても受け取る。作品ファイルは開き、編集の画面では開いている字に、ほかでは用紙の写真として読む */
{let n=0;const has=e=>!document.querySelector('dialog[open]')&&[...(e.dataTransfer?.types||[])].includes('Files'),off=()=>{n=0;$('#dropov').hidden=true};
  addEventListener('dragenter',e=>{if(!has(e))return;e.preventDefault();n++;$('#dropov').textContent=!A.id?'ドロップして作品ファイル（.glyp）を開く':IM||A.view!=='edit'?'ドロップして用紙の写真を取り込む':`ドロップして「${chr(A.cur)}」に入れる`;$('#dropov').hidden=false});addEventListener('dragover',e=>{if(has(e))e.preventDefault()});addEventListener('dragleave',e=>{if(has(e)&&--n<=0)off()});
  addEventListener('drop',e=>{const L=[...(e.dataTransfer?.files||[])];if(!L.length)return;e.preventDefault();off();if(!document.querySelector('dialog[open]'))takeFiles(L)})}
function takeFiles(L){
  const w=L.find(f=>/\.glyp$/i.test(f.name));if(w&&!IM)return openFile(w);if(!A.id){toast('開けるのは、作品ファイル（.glyp）です。写真や SVG は、作品を開いてから入れてください');return}
  if(IM)return openImport(L);const one=L.length===1&&(isSVG(L[0])||L[0].type.startsWith('image/'));if(A.view==='edit'&&one)return shapeDialog(L[0]);if(L.every(isSVG)){toast('SVG は、編集の画面で字を開いてから落としてください');return}openImport(L);
}
