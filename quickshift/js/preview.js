/* プレビュー：画像は変換前後の比較、動画と音声は再生 */
import {S,on,emit,jobFor,resultOf,status} from "./store.js";
import {$,$$,icon} from "./ui.js";
import {bytes,percent,OUT,targetSize,clamp,clock} from "./formats.js";
import {current} from "./queue.js";
import {begin,abort,original,decodeBlob} from "./engine.js";
const work=$("#work"),cv=$("#cmp"),g=cv.getContext("2d"),line=$("#cmpLine"),pa=$("#pillA"),pb=$("#pillB"),msg=$("#workMsg"),media=$("#media"),vid=$("#vid"),pic=$("#pic"),seek=$("#seek");
let it=null,mode="both",A=null,B=null,Bkey=null,loading=0,view={fit:true,k:1,x:0,y:0},cut=.5,timer=0,busy=null;
export const isImage=()=>!!it&&it.kind==="image",isMedia=()=>!!it&&it.kind!=="image"&&!media.hidden&&!vid.hidden;

/* ---------- 比較 ---------- */
/* 仕上がりの大きさと、元のどこを使うか */
function frame(){
  if(!A)return null;const o=it.info&&it.info.w?it.info:{w:A.width,h:A.height},t=targetSize(o.w,o.h,jobFor(it).job.size,it.type==="svg"),k=A.width/o.w,q=A.height/o.h;
  return{w:t.w,h:t.h,sx:t.sx*k,sy:t.sy*q,sw:t.sw*k,sh:t.sh*q};
}
function place(f){
  const W=work.clientWidth,H=work.clientHeight;
  if(view.fit){const k=Math.min((W-48)/f.w,(H-48)/f.h);view.k=Math.max(.001,it.type==="svg"?k:Math.min(k,Math.max(1,Math.min(8,240/Math.max(f.w,f.h)))))}
  const w=f.w*view.k,h=f.h*view.k;
  if(view.fit)view.x=view.y=0;else{view.x=clamp(view.x,-Math.max(0,(w-W)/2+80),Math.max(0,(w-W)/2+80));view.y=clamp(view.y,-Math.max(0,(h-H)/2+80),Math.max(0,(h-H)/2+80))}
  return{x:(W-w)/2+view.x,y:(H-h)/2+view.y,w,h,W,H};
}
let tile=null;
function checker(){if(tile)return tile;const c=new OffscreenCanvas(16,16),x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,16,16);x.fillStyle="#c9ccd1";x.fillRect(0,0,8,8);x.fillRect(8,8,8,8);return tile=g.createPattern(c,"repeat")}
let vis=[0,1];
function draw(){
  const d=devicePixelRatio||1,W=work.clientWidth,H=work.clientHeight;if(cv.width!==Math.round(W*d)||cv.height!==Math.round(H*d)){cv.width=Math.round(W*d);cv.height=Math.round(H*d)}
  g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,W,H);const f=isImage()&&frame();line.hidden=!f||mode!=="both";if(!f)return;
  const r=place(f),x0=Math.max(0,r.x),x1=Math.min(W,r.x+r.w),px=mode==="a"?x1:mode==="b"?x0:x0+(x1-x0)*cut;vis=[x0,x1];
  g.imageSmoothingEnabled=view.k<2;g.imageSmoothingQuality="high";
  const part=(a,b,fn)=>{if(b<=a)return;g.save();g.beginPath();g.rect(a,0,b-a,H);g.clip();g.fillStyle=checker();g.fillRect(r.x,r.y,r.w,r.h);fn();g.restore()};
  const before=()=>g.drawImage(A,f.sx,f.sy,f.sw,f.sh,r.x,r.y,r.w,r.h);
  part(x0,px,before);part(px,x1,()=>B?g.drawImage(B,r.x,r.y,r.w,r.h):before());
  if(mode==="both"){line.style.transform=`translateX(${px}px)`;line.style.top=Math.max(0,r.y)+"px";line.style.height=Math.min(H,r.y+r.h)-Math.max(0,r.y)+"px";line.setAttribute("aria-valuenow",Math.round(cut*100))}
  $("#zoomVal").textContent=Math.round(view.k*100)+"%";
}
export function zoom(k,cx,cy){
  if(!isImage()||!A)return;const f=frame(),r=place(f),K=clamp(k,.1,16),W=work.clientWidth,H=work.clientHeight;cx??=W/2;cy??=H/2;
  const u=(cx-r.x)/view.k,v=(cy-r.y)/view.k;view.fit=false;view.k=K;view.x=cx-u*K-(W-f.w*K)/2;view.y=cy-v*K-(H-f.h*K)/2;draw();
}
export const zoomBy=m=>zoom(view.k*m),fitView=()=>{view.fit=true;draw()},actual=()=>zoom(1);
export function moveCut(d){cut=clamp(cut+d,0,1);draw()}

/* つかんで境目を動かす。Space・中ボタン・2 本指では表示を動かす */
let space=false;const pts=new Map;let pinch=null;
export function setSpace(v){space=v;cv.style.cursor=v?"grab":""}
work.addEventListener("pointerdown",e=>{if(!isImage()||!A||e.button>1)return;if(e.target!==cv&&!line.contains(e.target))return;e.preventDefault();line.focus({preventScroll:true});work.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.offsetX,y:e.offsetY,pan:space||e.button===1});
  if(pts.size===2){const[a,b]=[...pts.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),k:view.k}}else if(pts.size===1&&!space&&e.button===0&&mode==="both")drag(e)});
const at=e=>{const r=work.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
function drag(e){const[x]=at(e);cut=clamp((x-vis[0])/(vis[1]-vis[0]||1),0,1);draw()}
work.addEventListener("pointermove",e=>{const p=pts.get(e.pointerId);if(!p)return;const[x,y]=at(e),dx=x-p.x,dy=y-p.y;p.x=x;p.y=y;
  if(pts.size===2&&pinch){const[a,b]=[...pts.values()];view.x+=dx/2;view.y+=dy/2;zoom(pinch.k*Math.hypot(a.x-b.x,a.y-b.y)/(pinch.d||1),(a.x+b.x)/2,(a.y+b.y)/2)}
  else if(p.pan||mode!=="both"){if(view.fit)return;view.x+=dx;view.y+=dy;draw()}else if(!pinch)drag(e)});
for(const n of["pointerup","pointercancel"])work.addEventListener(n,e=>{pts.delete(e.pointerId);if(!pts.size)pinch=null});
work.addEventListener("wheel",e=>{if(!isImage()||!A)return;e.preventDefault();const[x,y]=at(e);if(e.ctrlKey||e.metaKey)zoom(view.k*Math.exp(-e.deltaY*(e.deltaMode?.05:.0022)),x,y);else if(!view.fit){view.x-=e.shiftKey?e.deltaY:e.deltaX;view.y-=e.shiftKey?0:e.deltaY;draw()}},{passive:false});
line.addEventListener("keydown",e=>{const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(d){e.preventDefault();e.stopPropagation();moveCut(d*(e.shiftKey?.1:.02))}});
new ResizeObserver(()=>{if(isImage())draw()}).observe(work);

/* ---------- 再生 ---------- */
let urls=[],shown=null;
function release(){urls.forEach(u=>URL.revokeObjectURL(u));urls=[]}
function playable(side){
  const res=resultOf(it),after=side==="b"&&res,key=it.id+(after?"b"+jobFor(it).key:"a");if(shown===key)return;shown=key;const t=vid.hidden?0:vid.currentTime||0,was=!vid.paused&&!vid.hidden;
  release();vid.pause();vid.removeAttribute("src");const blob=after?res.blob:it.file,u=URL.createObjectURL(blob);urls.push(u);const gif=after?res.format==="gif":it.type==="gif";
  pic.hidden=!gif;vid.hidden=gif;$("#transport").hidden=gif;msg.hidden=true;media.hidden=false;pic.removeAttribute("src");
  if(gif)pic.src=u;else{vid.src=u;vid.currentTime=t;if(was)vid.play().catch(()=>{});seek.value=0;tick()}
}
vid.addEventListener("error",()=>{if(!vid.getAttribute("src"))return;media.hidden=true;say("このブラウザでは再生できない形式です。\n変換はできます。")});
const total=()=>isFinite(vid.duration)?vid.duration:it&&it.info&&it.info.duration||0;
function tick(){const d=total();if(document.activeElement!==seek||!vid.paused)seek.value=d?vid.currentTime/d*1000:0;seek.style.setProperty("--b",seek.value/10+"%");$("#time").textContent=clock(vid.currentTime)+" / "+clock(d);const p=vid.paused,b=$("#play");if(b.dataset.p!==String(p)){b.dataset.p=p;b.innerHTML=icon(p?"play":"pause");b.setAttribute("aria-label",p?"再生":"停止");b.title=(p?"再生":"停止")+"（Space）"}}
for(const n of["timeupdate","play","pause","loadedmetadata","seeked","ended"])vid.addEventListener(n,()=>it&&tick());
seek.addEventListener("input",()=>{vid.currentTime=seek.value/1000*total();tick()});
export function play(){if(!isMedia())return;vid.paused?vid.play().catch(()=>{}):vid.pause()}
$("#play").addEventListener("click",play);

/* ---------- 全体 ---------- */
function say(t){msg.hidden=!t;msg.textContent=t||""}
function pills(){
  const show=isImage()&&A;pa.hidden=!show||mode==="b";pb.hidden=!show||mode==="a";if(!show)return;const r=resultOf(it),st=status(it),f=OUT[jobFor(it).job.format].label;
  pa.textContent=`変換前　${it.label} ${bytes(it.size)}`;pb.textContent=`変換後　${f} `+(r?`${bytes(r.blob.size)}（${percent(it.size,r.blob.size)}）`:st==="error"?"失敗":"変換中…");
}
async function open(n){
  clearTimeout(timer);if(it&&it.run&&it.run.preview)abort(it);const token=++loading;it=n;if(A)A.close();if(B)B.close();A=B=null;Bkey=null;view={fit:true,k:1,x:0,y:0};shown=null;release();vid.pause();vid.removeAttribute("src");pic.removeAttribute("src");media.hidden=true;say("");draw();
  if(!it){say(S.items.length?"キューからファイルを選んでください":"");return}
  if(it.kind==="image"){
    const wait=setTimeout(()=>{if(token===loading)say("読み込み中…")},300);
    try{const b=await original(it);if(token!==loading){b.close();return}A=b;say("")}catch(e){if(token===loading)say(e.message&&!/[a-z]{4}/i.test(e.message)?e.message:"画像を開けませんでした")}finally{clearTimeout(wait)}
    emit();draw();
  }
}
async function after(){
  const r=resultOf(it),{key}=jobFor(it);if(!r||Bkey===key||busy===key)return;busy=key;const token=loading;
  try{const b=await decodeBlob(r.blob,r.format);if(token!==loading||jobFor(it).key!==key){b.close();return}if(B)B.close();B=b;Bkey=key;draw();pills()}catch{if(token===loading)Bkey=key}finally{if(busy===key)busy=null}
}
let lastKey=null;
on(()=>{
  const n=S.items.length?current():null;if((n&&n.id)!==(it&&it.id)||(n&&it&&n.kind!==openKind)){openKind=n&&n.kind;open(n);lastKey=null}
  const img=isImage(),r=it&&resultOf(it),chips=$$("#modes .chip");
  chips[0].hidden=!img;chips.forEach(c=>{const on=c.dataset.m===(img?mode:side());c.setAttribute("aria-pressed",on)});chips[2].disabled=!img&&!r;chips[2].title=!img&&!r?"変換すると選べます":"";$("#modes").hidden=!it;
  $("#tip").textContent=!it?"":img?"ドラッグで境目を動かす。Ctrl+ホイールで拡大、Space+ドラッグで移動":"Space で再生と停止";$("#zoomer").hidden=!img;
  if(!it)return;
  if(img){
    const{key}=jobFor(it);if(key!==lastKey){lastKey=key;clearTimeout(timer);if(!r)timer=setTimeout(()=>{if(it&&it.kind==="image"&&A&&status(it)!=="error")begin(it,{preview:true})},250)}
    else if(A&&!r&&!it.run&&status(it)==="wait"){clearTimeout(timer);timer=setTimeout(()=>{if(it&&it.kind==="image"&&A&&!it.run&&status(it)==="wait")begin(it,{preview:true})},250)}
    after();pills();draw();
  }else{pills();line.hidden=true;if(it.error&&it.error.key==="*"){media.hidden=true;say(it.error.msg)}else playable(side())}
});
let openKind=null,want="a";
const side=()=>want==="b"&&it&&resultOf(it)?"b":"a";
$("#modes").addEventListener("click",e=>{const b=e.target.closest(".chip");if(!b)return;if(isImage())mode=b.dataset.m;else want=b.dataset.m==="b"?"b":"a";emit()});
addEventListener("themechange",()=>{tile=null;draw()});
