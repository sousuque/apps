/* 動画・音声の変換（WebCodecs）。止めるときは Worker ごと終わらせる */
import {OUT,AUDIO_CODEC,LOSSLESS_AUDIO,videoPlan} from "../formats.js";
import * as M from "../../vendor/media.js";
class Known extends Error{}
/* ここでは変換できない → FFmpeg に回す */
class Unsupported extends Error{}
const BROKEN="ファイルを開けませんでした（壊れている可能性があります）";
/* Mediabunny が読める入れ物。これで開けなければ壊れているとみなす */
const NATIVE=["mp4","mov","webm","mkv","ts","mp3","m4a","aac","ogg","wav","flac"];

/* ブラウザに無いエンコーダーを WASM で補う */
let caps;
const ready=()=>caps??=(async()=>{
  if(!await M.canEncodeAudio("mp3"))M.registerMp3Encoder();
  if(!await M.canEncodeAudio("flac"))M.registerFlacEncoder();
  if(!await M.canEncodeAudio("aac"))M.registerAacEncoder();
  const v={},a={};
  await Promise.all([...["avc","hevc","vp9","av1","vp8"].map(async c=>v[c]=await M.canEncodeVideo(c,{width:1280,height:720}).catch(()=>false)),...["mp3","aac","opus","flac"].map(async c=>a[c]=await M.canEncodeAudio(c).catch(()=>false))]);
  return{video:v,audio:a};
})();
const open=file=>new M.Input({source:new M.BlobSource(file),formats:M.ALL_FORMATS});

/* ---------- 動く GIF ---------- */
async function gif(file){
  const{GifReader}=await import("../../vendor/gif.js");let r;
  try{r=new GifReader(new Uint8Array(await file.arrayBuffer()));if(!r.numFrames())throw 0}catch{throw new Known(BROKEN)}
  const w=r.width,h=r.height,n=r.numFrames(),delay=[];for(let i=0;i<n;i++){const d=r.frameInfo(i).delay;delay.push((d<2?10:d)/100)}
  const duration=delay.reduce((a,b)=>a+b,0);
  function*frames(){
    const px=new Uint8ClampedArray(w*h*4);let t=0;
    for(let i=0;i<n;i++){const f=r.frameInfo(i),keep=f.disposal===3?px.slice():null;r.decodeAndBlitFrameRGBA(i,px);yield{px,t,d:delay[i]};t+=delay[i];
      if(f.disposal===2)for(let y=f.y;y<f.y+f.height;y++)px.fill(0,(y*w+f.x)*4,(y*w+f.x+f.width)*4);else if(keep)px.set(keep)}
  }
  return{w,h,n,duration,fps:n/duration,frames};
}

async function probe({file,type}){
  if(type==="gif"){const g=await gif(file);return{w:g.w,h:g.h,fps:g.fps,duration:g.duration,vcodec:"gif",vbr:0,frames:g.n}}
  await ready();const input=open(file);
  try{
    if(!await input.canRead().catch(()=>false)){if(NATIVE.includes(type))throw new Known(BROKEN);return{external:true}}
    const v=await input.getPrimaryVideoTrack(),a=await input.getPrimaryAudioTrack(),o={};
    if(!v&&!a)throw new Known("映像も音声も入っていません");
    o.duration=await input.computeDuration([v,a].filter(Boolean));
    if(v){o.w=await v.getDisplayWidth();o.h=await v.getDisplayHeight();o.vcodec=await v.getCodec()||"?";o.fps=(await v.computeFrameRateMetrics({targetPacketCount:120})).bestGuessFrameRate}
    if(a){o.acodec=await a.getCodec()||"?";o.rate=await a.getSampleRate();o.ch=await a.getNumberOfChannels();const b=(await a.computePacketStats(200)).averageBitrate;o.abr=isFinite(b)?b:0}
    if(v&&o.duration)o.vbr=Math.max(0,file.size*8/o.duration-(o.abr||0));
    return o;
  }finally{input.dispose()}
}

const format=f=>({mp4:()=>new M.Mp4OutputFormat({fastStart:"in-memory"}),m4a:()=>new M.Mp4OutputFormat({fastStart:"in-memory"}),mov:()=>new M.MovOutputFormat({fastStart:"in-memory"}),webm:()=>new M.WebMOutputFormat(),mkv:()=>new M.MkvOutputFormat(),mp3:()=>new M.Mp3OutputFormat(),aac:()=>new M.AdtsOutputFormat(),ogg:()=>new M.OggOutputFormat(),wav:()=>new M.WavOutputFormat(),flac:()=>new M.FlacOutputFormat()})[f]();
const rate=bitrate=>new M.Quality({bitrate});

async function convert(m,progress){
  const{file,job,type}=m,cap=await ready(),info=m.info||await probe(m);
  if(type==="gif")return job.type==="gif"?gifToGif(file,job,progress):gifToVideo(file,job,info,cap,progress);
  if(info.external)throw new Unsupported;
  if(job.type==="gif")return videoToGif(file,job,progress);
  const input=open(file);
  try{
    const target=new M.BufferTarget(),output=new M.Output({format:format(job.format),target}),o={input,output,tracks:"primary",showWarnings:false,copy:{shiftTolerance:.1}};
    let size={};
    if(job.type==="audio"){
      if(!info.acodec)throw new Known("音声が入っていません");
      const codec=AUDIO_CODEC[job.format],less=LOSSLESS_AUDIO.includes(job.format),sr=job.rate||(!less&&info.rate>48000?48000:0),ch=job.ch||(!less&&info.ch>2?2:0),
        copy=info.acodec===codec&&(!sr||sr===info.rate)&&(!ch||ch===info.ch)&&(less||info.abr<=job.bitrate*1050);
      if(!less&&cap.audio[codec]===false)throw new Unsupported;
      o.video={discard:true};o.audio=copy?{}:{codec,...(less?{}:{quality:rate(job.bitrate*1000)}),...(sr?{sampleRate:sr}:{}),...(ch?{numberOfChannels:ch}:{}),...(job.format==="wav"||job.format==="flac"?{sampleFormat:"s16"}:{})};
      o.tags=({raw,...t})=>t;
    }else{
      if(!info.vcodec)throw new Known("映像が入っていません");
      const p=videoPlan(job,info),ac=AUDIO_CODEC[job.format];size={w:p.w,h:p.h};
      if(!p.copy&&!await M.canEncodeVideo(p.codec,{width:p.w,height:p.h,quality:rate(p.vbr)}).catch(()=>false))throw new Unsupported;
      o.video=p.copy?{}:{codec:p.codec,quality:rate(p.vbr),width:p.w,height:p.h,fit:"fill",forceTranscode:true,...(p.cut?{frameRate:p.fps}:{})};
      o.audio=!p.audio?{discard:true}:p.acopy?{}:{codec:ac,quality:rate(p.abr),...(ac==="opus"?{sampleRate:48000}:info.rate>48000?{sampleRate:48000}:{}),...(info.ch>2?{numberOfChannels:2}:{})};
      o.tags={};
    }
    const c=await M.Conversion.init(o);
    if(!c.isValid||c.discardedTracks.some(t=>!["discarded_by_user","max_track_count_reached","max_track_count_of_type_reached"].includes(t.reason)))throw new Unsupported;
    c.onProgress=progress;await c.execute();
    return{buf:target.buffer,...size};
  }finally{input.dispose()}
}

/* ---------- GIF を書く。前のコマと同じ画素は透明にして軽くする ---------- */
async function gifWriter(w,h,job){
  const{GIFEncoder,quantize,applyPalette}=await import("../../vendor/gif.js"),g=GIFEncoder({initialCapacity:1<<20}),shown=new Uint8ClampedArray(w*h*4);let first=true;
  return{add(d,cs){
    const pal=quantize(d,Math.max(2,job.colors-1)),ix=applyPalette(d,pal),T=pal.length;
    if(!first)for(let i=0,p=0;i<ix.length;i++,p+=4){
      if(Math.abs(d[p]-shown[p])+Math.abs(d[p+1]-shown[p+1])+Math.abs(d[p+2]-shown[p+2])<14)ix[i]=T;else{shown[p]=d[p];shown[p+1]=d[p+1];shown[p+2]=d[p+2]}
    }else shown.set(d);
    g.writeFrame(ix,w,h,{palette:[...pal,[0,0,0]],delay:cs*10,repeat:job.loop?0:-1,transparent:!first,transparentIndex:T,dispose:1});first=false;
  },end(){g.finish();return g.bytes()}};
}
const fitW=(job,w,h)=>{const W=Math.min(job.w,w);return[W,Math.max(1,Math.round(h*W/w))]};
async function videoToGif(file,job,progress){
  const input=open(file);
  try{
    const v=await input.getPrimaryVideoTrack();if(!v)throw new Known("映像が入っていません");if(!await v.canDecode())throw new Unsupported;
    const dw=await v.getDisplayWidth(),dh=await v.getDisplayHeight(),[w,h]=fitW(job,dw,dh),start=await v.getFirstTimestamp(),dur=await v.computeDuration()-start,src=(await v.computeFrameRateMetrics({targetPacketCount:120})).bestGuessFrameRate||job.fps,
      fps=Math.min(job.fps,src),n=Math.max(1,Math.round(dur*fps)),sink=new M.CanvasSink(v,{width:w,height:h,fit:"fill",poolSize:2}),g=await gifWriter(w,h,job);
    let i=0;const times=(function*(){for(let k=0;k<n;k++)yield start+k/fps})();
    for await(const f of sink.canvasesAtTimestamps(times)){if(f)g.add(f.canvas.getContext("2d",{willReadFrequently:true}).getImageData(0,0,w,h).data,Math.round((i+1)*100/fps)-Math.round(i*100/fps));progress(++i/n)}
    return{buf:g.end(),w,h};
  }finally{input.dispose()}
}
/* GIF の透けているところは白にする */
function painter(w,h,W,H){
  const a=new OffscreenCanvas(w,h),b=new OffscreenCanvas(W,H),x=a.getContext("2d"),y=b.getContext("2d",{willReadFrequently:true});y.imageSmoothingQuality="high";
  return{canvas:b,paint(px){x.putImageData(new ImageData(px,w,h),0,0);y.fillStyle="#fff";y.fillRect(0,0,W,H);y.drawImage(a,0,0,W,H)},data:()=>y.getImageData(0,0,W,H).data};
}
async function gifToGif(file,job,progress){
  const s=await gif(file),[w,h]=fitW(job,s.w,s.h),p=painter(s.w,s.h,w,h),g=await gifWriter(w,h,job),step=1/job.fps;let i=0,next=0,hold=0,pend=null;
  const flush=()=>{if(pend)g.add(pend,Math.max(2,Math.round(hold*100)))};
  for(const f of s.frames()){if(f.t+1e-6>=next){flush();p.paint(f.px);pend=p.data();hold=f.d;next=f.t+step-1e-3}else hold+=f.d;progress(++i/s.n)}
  flush();return{buf:g.end(),w,h};
}
async function gifToVideo(file,job,info,cap,progress){
  if(job.type==="audio")throw new Known("音声が入っていません");
  const s=await gif(file),p=videoPlan({...job,quality:job.quality==="keep"?"high":job.quality},{...info,vbr:0,acodec:null});
  if(!cap.video[p.codec])throw new Unsupported;
  const target=new M.BufferTarget(),output=new M.Output({format:format(job.format),target}),c=painter(s.w,s.h,p.w,p.h),src=new M.CanvasSource(c.canvas,{codec:p.codec,quality:rate(Math.max(p.vbr,200000))});
  output.addVideoTrack(src);await output.start();let i=0,next=0;
  for(const f of s.frames()){if(!p.cut||f.t+1e-6>=next){c.paint(f.px);await src.add(f.t,f.d);next=f.t+1/p.fps-1e-3}progress(++i/s.n)}
  await output.finalize();return{buf:target.buffer,w:p.w,h:p.h};
}

onmessage=async({data:m})=>{
  let last=0;const progress=p=>{const t=performance.now();if(t-last>80||p>=1){last=t;postMessage({id:m.id,progress:Math.min(1,p)})}};
  try{
    if(m.op==="caps")postMessage({id:m.id,ok:true,caps:await ready()});
    else if(m.op==="probe")postMessage({id:m.id,ok:true,info:await probe(m)});
    else{const r=await convert(m,progress);postMessage({id:m.id,ok:true,w:r.w,h:r.h,blob:new Blob([r.buf],{type:OUT[m.job.format].mime})})}
  }catch(e){
    const un=e instanceof Unsupported||(e&&["NotSupportedError","EncodingError"].includes(e.name));
    postMessage({id:m.id,ok:false,unsupported:un,error:e instanceof Known?e.message:"変換できませんでした（ファイルが壊れているか、メモリが足りません）",detail:String(e&&e.stack||e)})
  }
};
