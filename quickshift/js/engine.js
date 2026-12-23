/* Worker の割り当て。画像は並列、動画と音声は 1 件ずつ */
import {S,emit,jobFor,status} from "./store.js";
import {targetSize,OUT} from "./formats.js";
class Cancel extends Error{}

class Pool{
  constructor(file,n){this.url=new URL(`./workers/${file}.js`,import.meta.url);this.n=n;this.all=[];this.idle=[];this.wait=[];this.seq=0}
  /* make は順番が来たときに呼ぶ。{msg,transfer} を返す */
  run(make,{pri=1,onStart,onMessage}={}){
    const t={make,pri,seq:this.seq++,onStart,onMessage};
    t.promise=new Promise((ok,ng)=>{t.ok=ok;t.ng=ng});
    t.cancel=()=>{if(t.over)return;t.over=true;const i=this.wait.indexOf(t);if(i>=0)this.wait.splice(i,1);else if(t.w)this.drop(t.w);t.ng(new Cancel)};
    t.raise=p=>{t.pri=p;this.sort()};
    this.wait.push(t);this.sort();queueMicrotask(()=>this.pump());return t;
  }
  sort(){this.wait.sort((a,b)=>a.pri-b.pri||a.seq-b.seq)}
  worker(){const w=new Worker(this.url,{type:"module"});this.all.push(w);w.onerror=e=>{e.preventDefault();const t=w.task;this.drop(w);if(t&&!t.over){t.over=true;t.ng(Object.assign(new Error("変換できませんでした（変換の部品を動かせません）"),{detail:e.message}))}};w.onmessage=({data:m})=>this.message(w,m);return w}
  drop(w){w.terminate();this.all=this.all.filter(x=>x!==w);this.idle=this.idle.filter(x=>x!==w);queueMicrotask(()=>this.pump())}
  message(w,m){const t=w.task;if(!t||t.over)return;if(!("ok"in m)){t.onMessage&&t.onMessage(m);return}
    t.over=true;w.task=null;this.idle.push(w);if(m.ok)t.ok(m);else t.ng(Object.assign(new Error(m.error),{detail:m.detail,unsupported:m.unsupported}));this.pump()}
  async pump(){
    while(this.wait.length){
      const w=this.idle.pop()||(this.all.length<this.n?this.worker():null);if(!w)return;
      const t=this.wait.shift();w.task=t;t.w=w;t.onStart&&t.onStart();
      Promise.resolve().then(t.make).then(({msg,transfer=[]})=>{if(!t.over)w.postMessage({id:t.seq,...msg},transfer)}).catch(e=>{if(t.over)return;t.over=true;w.task=null;this.idle.push(w);t.ng(e);this.pump()});
    }
  }
}
const cores=navigator.hardwareConcurrency||4;
const P={image:new Pool("image",Math.max(1,Math.min(4,cores-1))),media:new Pool("media",1),probe:new Pool("media",1),ffmpeg:new Pool("ffmpeg",1)};

/* ---------- SVG は Worker で読めないので、ここで絵にして渡す ---------- */
async function svgInfo(it){
  if(it.svg)return it.svg;
  const d=new DOMParser().parseFromString(await it.file.text(),"image/svg+xml"),r=d.documentElement;if(r.localName!=="svg"||d.querySelector("parsererror"))throw new Error("SVG を開けませんでした（書き方に誤りがあります）");
  const px=a=>{const m=/^\s*([\d.]+)\s*(px|pt|mm|cm|in)?\s*$/.exec(r.getAttribute(a)||"");return m?m[1]*({pt:4/3,mm:96/25.4,cm:96/2.54,in:96}[m[2]]||1):0},vb=(r.getAttribute("viewBox")||"").trim().split(/[\s,]+/).map(Number);
  let w=px("width"),h=px("height");const ok=vb.length===4&&vb[2]>0&&vb[3]>0;
  if(ok&&!w&&!h){w=vb[2];h=vb[3]}else if(ok&&!w)w=h*vb[2]/vb[3];else if(ok&&!h)h=w*vb[3]/vb[2];
  w=w||300;h=h||150;if(!ok)r.setAttribute("viewBox",`0 0 ${w} ${h}`);
  return it.svg={w:Math.max(1,Math.round(w)),h:Math.max(1,Math.round(h)),doc:d};
}
export async function drawSvg(it,size){
  const s=await svgInfo(it),t=targetSize(s.w,s.h,size,true);if(t.w>16384||t.h>16384)throw new Error("大きすぎます（1 辺 16384px まで）");
  const d=s.doc.cloneNode(true),r=d.documentElement,k=t.w/t.sw,q=t.h/t.sh;
  r.setAttribute("width",s.w*k);r.setAttribute("height",s.h*q);if(size&&size.fit==="fill")r.setAttribute("preserveAspectRatio","none");
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(d)],{type:"image/svg+xml"}));
  try{const i=new Image;i.src=url;await i.decode().catch(()=>{throw new Error("SVG を開けませんでした")});
    const c=new OffscreenCanvas(t.w,t.h);c.getContext("2d").drawImage(i,-t.sx*k,-t.sy*q,s.w*k,s.h*q);return{bitmap:c.transferToImageBitmap(),ow:s.w,oh:s.h}}
  finally{URL.revokeObjectURL(url)}
}
async function imageMsg(it,op,job){
  if(it.type==="svg"){const r=await drawSvg(it,op==="decode"?null:job.size);return{msg:{op,job,type:"svg",ready:true,...r},transfer:[r.bitmap]}}
  return{msg:{op,job,file:it.file,type:it.type}};
}
/* 比較に使う、元の画像（大きさは変えない） */
export async function original(it){
  if(it.type==="svg"){const s=await svgInfo(it),k=Math.max(1,Math.min(4,2000/Math.max(s.w,s.h)));return(await drawSvg(it,{m:"scale",v:k*100})).bitmap}
  if(it.type!=="tiff")return createImageBitmap(it.file,{imageOrientation:"from-image"});
  return(await P.image.run(()=>imageMsg(it,"decode"),{pri:0}).promise).bitmap;
}
export async function decodeBlob(blob,format){
  if(format!=="tiff")return createImageBitmap(blob);
  return(await P.image.run(()=>({msg:{op:"decode",file:blob,type:"tiff"}}),{pri:0}).promise).bitmap;
}

/* ---------- 調べる ---------- */
export const caps=()=>P.probe.run(()=>({msg:{op:"caps"}}),{pri:0}).promise.then(m=>{S.caps=m.caps;emit()}).catch(()=>{});
async function probe(it){
  if(it.probing)return;it.probing=true;
  try{const m=await P.probe.run(()=>({msg:{op:"probe",file:it.file,type:it.type}})).promise;it.info=m.info;
    if(it.kind==="video"&&!m.info.vcodec&&m.info.acodec){it.kind="audio";it.own=null;if(!S.items.some(i=>i.kind==="video")&&S.tab==="video")S.tab="audio"}}
  catch(e){if(!(e instanceof Cancel)){it.info={};it.error={key:"*",msg:e.message,detail:e.detail}}}
  it.probing=false;emit();
}
/* まだ調べていないファイルを調べ、画像は見込みサイズを出す。手の空いた Worker で、順番はいちばん後 */
export function estimates(){
  for(const it of S.items){
    if(it.error&&it.error.key==="*")continue;
    if(it.kind!=="image"){if(!it.info||!(it.info.duration||it.info.external))probe(it);continue}
    const{key,job}=jobFor(it);if(it.est&&it.est.key===key||it.results.has(key))continue;
    if(it.guess){if(it.guess.key===key)continue;if(!it.guess.t.w)it.guess.t.cancel();else continue}
    const g=it.guess={key};g.t=P.image.run(()=>imageMsg(it,"estimate",job),{pri:3});
    g.t.promise.then(m=>{it.info={w:m.ow,h:m.oh};it.est={key,size:m.size,w:m.w,h:m.h}},e=>{if(!(e instanceof Cancel))it.error={key:it.info?key:"*",msg:e.message,detail:e.detail}}).finally(()=>{if(it.guess===g)it.guess=null;emit()});
  }
}

/* ---------- 変換 ---------- */
function put(it,key,r){it.results.delete(key);it.results.set(key,r);const max=it.kind==="image"?4:2;while(it.results.size>max)it.results.delete(it.results.keys().next().value)}
async function convert(it,run){
  const mark=()=>{const c=jobFor(it);run.key=c.key;run.job=c.job;run.state="running";emit()};
  const msg=m=>{if("progress"in m)run.p=m.progress;if("note"in m)run.note=m.note;emit()};
  const start=(pool,make)=>{run.t=pool.run(make,{pri:run.pri,onStart:mark,onMessage:msg});return run.t.promise};
  if(it.kind==="image"){const m=await start(P.image,()=>imageMsg(it,"convert",run.job));it.info={w:m.ow,h:m.oh};return m}
  try{return await start(P.media,()=>({msg:{op:"convert",file:it.file,type:it.type,job:run.job,info:it.info&&(it.info.duration||it.info.external)?it.info:null}}))}
  catch(e){if(!e.unsupported||run.dead)throw e;run.p=0;return start(P.ffmpeg,()=>({msg:{file:it.file,job:run.job}}))}
}
/* 1 件を始める。preview は選んでいる画像の見本 */
export function begin(it,{preview=false}={}){
  const{key,job}=jobFor(it);
  if(it.results.has(key))return Promise.resolve();
  if(it.run){if(it.run.key===key){if(!preview)it.run.preview=false;return it.run.done}if(!it.run.preview)return it.run.done;abort(it)}
  const run=it.run={key,job,state:"queued",p:0,note:"",preview,pri:preview?0:1};it.error=null;
  run.done=convert(it,run).then(m=>{put(it,run.key,{blob:m.blob,w:m.w,h:m.h,format:run.job.format,saved:false})},e=>{if(!(e instanceof Cancel)){it.error={key:run.key,msg:e.message,detail:e.detail};console.warn(it.name,e.detail||e)}})
    .finally(()=>{if(it.run===run)it.run=null;emit()});
  emit();return run.done;
}
export function abort(it){const r=it.run;if(!r)return;r.dead=true;it.run=null;if(r.t)r.t.cancel();emit()}

/* まとめて変換。1 件が失敗しても続ける */
export async function convertAll(items){
  const list=items.filter(i=>status(i)!=="done");if(!list.length)return null;
  const b=S.batch||(S.batch={items:new Set,t0:performance.now(),stopped:false});
  const fresh=!b.items.size;list.forEach(i=>b.items.add(i));
  const all=list.map(i=>begin(i));emit();await Promise.all(all);
  if(!fresh||b.stopped)return null;
  /* 途中で足された分も待つ */
  while([...b.items].some(i=>i.run&&!i.run.preview)&&!b.stopped)await Promise.all([...b.items].map(i=>i.run&&i.run.done));
  if(b.stopped)return null;
  if(S.batch===b)S.batch=null;emit();
  const live=[...b.items].filter(i=>S.items.includes(i));return{done:live.filter(i=>i.results.size&&!i.error).length,failed:live.filter(i=>i.error).length};
}
export function stopAll(){if(S.batch){S.batch.stopped=true;S.batch=null}for(const i of S.items)if(i.run)abort(i);emit()}
export const outName=it=>jobFor(it).job.format;
export const mimeOf=f=>OUT[f].mime;
