/* 重い計算を裏のスレッドで動かす。使えなければ、画面の側で動かす */
let WK=null,wkN=0;const wkJobs=new Map();
function worker(){
  if(WK!==null)return WK;
  try{
    const u=URL.createObjectURL(new Blob([$('#engine').textContent,'\nonmessage=e=>{const{id,op,a}=e.data;try{const r=JOBS[op](a,t=>postMessage({id,t})),x=[];if(r.flat instanceof Uint8Array)x.push(r.flat.buffer);postMessage({id,r},x)}catch(e){postMessage({id,e:String(e&&e.stack||e)})}}'],{type:'text/javascript'}));
    WK=new Worker(u);WK.onmessage=({data:m})=>{const j=wkJobs.get(m.id);if(!j)return;if('t'in m)return j.tick&&j.tick(m.t);wkJobs.delete(m.id);m.e?j.rej(new Error(m.e)):j.res(m.r)};
    WK.onerror=e=>{console.warn(e.message);for(const j of wkJobs.values())j.rej(new Error('worker'));wkJobs.clear();WK=false};
  }catch(e){console.warn(e);WK=false}
  return WK;
}
/* 仕事をやめたとき（stop）のほかの失敗は、呼んだ側で必ず知らせる */
const stopped=e=>e?.message==='stop';
function job(op,a,{tick,move=[]}={}){
  const w=worker();if(!w)return new Promise(r=>setTimeout(r)).then(()=>JOBS[op](a,t=>tick&&tick(t)));
  return new Promise((res,rej)=>{const id=++wkN;wkJobs.set(id,{res,rej,tick});w.postMessage({id,op,a},move)});
}
/** 進めている計算をやめる。次に使うときに、新しいスレッドを作る */
function stopJobs(){if(WK){WK.terminate();WK=null}for(const j of wkJobs.values())j.rej(new Error('stop'));wkJobs.clear()}
/* 画像と、切り抜き（墨の濃さ）の行き来 */
function grayCanvas(g,W,H){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),d=x.createImageData(W,H);for(let i=0,j=0;i<g.length;i++,j+=4){d.data[j]=d.data[j+1]=d.data[j+2]=g[i];d.data[j+3]=255}x.putImageData(d,0,0);return c}
const toBlob=(c,t,q)=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(new Error('画像を作れません')),t,q));
const cropBlob=q=>toBlob(grayCanvas(q.ink.map(v=>255-v),q.w,q.h),'image/png');
const cropMem=new Map();
/** 字の元の画像を読み込む（前に読んだものは覚えておく） */
async function cropOf(im){let q=cropMem.get(im.img);if(!q){q=(async()=>{const b=await getImg(im.img);if(!b)return null;const m=await createImageBitmap(b),c=document.createElement('canvas');c.width=m.width;c.height=m.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(m,0,0);const d=x.getImageData(0,0,c.width,c.height).data,ink=new Uint8Array(c.width*c.height);for(let i=0;i<ink.length;i++)ink[i]=255-d[i*4];return{w:c.width,h:c.height,ink}})().catch(e=>{console.warn(e);return null});cropMem.set(im.img,q);if(cropMem.size>40)cropMem.delete(cropMem.keys().next().value)}const r=await q;return r&&{...r,x:im.x,y:im.y,mg:im.mg,tr:im.tr}}
/** 写真を開き、明るさの画像（RGB の一番暗い成分）と、画面用の小さな絵にする */
class Say extends Error{}
async function openPhoto(file){
  if(/\.pdf$/i.test(file.name)||file.type==='application/pdf')throw new Say('PDF は読めません。画像（JPEG・PNG）で保存し直してください');
  let b;try{b=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{throw new Say(/hei[cf]/i.test(file.type+file.name)?'HEIC の写真は、このブラウザでは開けません。JPEG で保存し直してください（iPhone は、設定 → カメラ → フォーマット →「互換性優先」）':'開けませんでした（対応していない形式か、壊れています）')}
  const f=Math.min(1,Math.sqrt(24e6/(b.width*b.height))),W=Math.round(b.width*f),H=Math.round(b.height*f);if(W<50||H<50)throw new Say('写真が小さすぎます');
  const g=new Uint8Array(W*H),c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true}),BH=512;c.width=W;c.height=Math.min(BH,H);
  for(let y=0;y<H;y+=BH){const h=Math.min(BH,H-y);x.fillStyle='#fff';x.fillRect(0,0,W,h);x.imageSmoothingQuality='high';x.drawImage(b,0,-y,W,H);const d=x.getImageData(0,0,W,h).data;for(let i=0,j=y*W;i<W*h*4;i+=4,j++)g[j]=Math.min(d[i],d[i+1],d[i+2])}
  const v=Math.min(1,1400/Math.max(W,H)),view=document.createElement('canvas');view.width=Math.round(W*v);view.height=Math.round(H*v);const vx=view.getContext('2d');vx.imageSmoothingQuality='high';vx.drawImage(b,0,0,view.width,view.height);b.close();c.width=0;
  return{g,W,H,view,vf:v};
}
