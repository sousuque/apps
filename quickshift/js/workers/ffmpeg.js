/* 予備の変換（FFmpeg.wasm）。ブラウザの機能で変換できないときだけ、部品を読んで使う */
import {OUT} from "../formats.js";
import {CORE} from "../../vendor/ffmpeg-core.js";
let core,note;
class Known extends Error{}
async function part(url,integrity,type){
  let r;try{r=await fetch(url,{integrity,credentials:"omit",referrerPolicy:"no-referrer"});if(!r.ok)throw 0}catch{throw new Known("変換の部品を読み込めませんでした（通信を確認してください）")}
  return URL.createObjectURL(new Blob([await r.arrayBuffer()],{type}));
}
const load=()=>core??=(async()=>{
  note("部品を読み込み中…");
  const[js,wasmURL]=await Promise.all([part(CORE.js,CORE.jsHash,"text/javascript"),part(CORE.wasm,CORE.wasmHash,"application/wasm")]);
  return(await import(js)).default({mainScriptUrlOrBlob:`${js}#${btoa(JSON.stringify({wasmURL}))}`});
})().catch(e=>{core=null;throw e});

const CRF={avc:{high:18,std:23,low:28},hevc:{high:22,std:27,low:32},vp9:{high:28,std:34,low:42},vp8:{high:8,std:14,low:28}};
function args(j){
  if(j.type==="gif")return["-an","-filter_complex",`fps='min(${j.fps},source_fps)',scale='min(${j.w},iw)':-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${j.colors}[p];[b][p]paletteuse`,"-loop",j.loop?"0":"-1"];
  const ac={mp3:"libmp3lame",m4a:"aac",aac:"aac",ogg:"libopus",wav:"pcm_s16le",flac:"flac",mp4:"aac",mov:"aac",mkv:"aac",webm:"libopus"}[j.format],lossy=!["wav","flac"].includes(j.format);
  if(j.type==="audio")return["-vn","-c:a",ac,...(lossy?["-b:a",j.bitrate+"k"]:[]),...(j.rate?["-ar",""+j.rate]:[]),"-ac",""+(j.ch||2)];
  const r=j.res,vf=[r?`scale='if(gt(iw,ih),-2,trunc(min(${r},iw)/2)*2)':'if(gt(iw,ih),trunc(min(${r},ih)/2)*2,-2)'`:"scale='trunc(iw/2)*2':'trunc(ih/2)*2'"];
  if(j.fps)vf.push(`fps='min(${j.fps},source_fps)'`);
  const c=j.codec,q=j.quality==="keep"?"high":j.quality,crf=q==="custom"?["-b:v",j.vbr+"k"]:["-crf",""+(CRF[c]||CRF.avc)[q],...(c==="vp9"?["-b:v","0"]:c==="vp8"?["-b:v","4M"]:[])],
    enc={avc:["libx264","-preset","veryfast"],hevc:["libx265","-preset","veryfast","-tag:v","hvc1"],vp9:["libvpx-vp9","-deadline","realtime","-cpu-used","8"],vp8:["libvpx","-deadline","realtime","-cpu-used","8"]}[c];
  if(!enc)throw new Known("このブラウザでは AV1 に変換できません（ほかのコーデックを選んでください）");
  return["-vf",vf.join(","),"-c:v",...enc,...crf,"-pix_fmt","yuv420p",...(j.mute?["-an"]:["-c:a",ac,"-b:a",(j.abr||192)+"k","-ac","2",...(ac==="libopus"?["-ar","48000"]:[])]),"-map_metadata","-1",...(["mp4","mov"].includes(j.format)?["-movflags","+faststart"]:[])];
}
onmessage=async({data:m})=>{
  note=t=>postMessage({id:m.id,note:t});const log=[];
  try{
    const a=args(m.job),f=await load(),out="/out."+OUT[m.job.format].ext;note("");
    f.setLogger(({message})=>{log.push(message);if(log.length>40)log.shift()});f.setProgress(({progress:p})=>{if(p>=0&&p<=1)postMessage({id:m.id,progress:p})});
    try{f.FS.mkdir("/in")}catch{}
    const name="in."+(/\.(\w{1,5})$/.exec(m.file.name)||[,"bin"])[1];
    f.FS.mount(f.FS.filesystems.WORKERFS,{blobs:[{name,data:m.file}]},"/in");
    let ret;try{await f.exec("-nostdin","-y","-i","/in/"+name,...a,out);ret=f.ret}finally{f.reset();f.FS.unmount("/in")}
    if(ret!==0){const t=log.join("\n");throw new Known(/does not contain any stream|matches no streams/.test(t)?m.job.type==="audio"?"音声が入っていません":"映像が入っていません":"変換できませんでした（この形式には対応していません）")}
    const d=f.FS.readFile(out);f.FS.unlink(out);
    postMessage({id:m.id,ok:true,blob:new Blob([d],{type:OUT[m.job.format].mime}),detail:log.join("\n")});
  }catch(e){postMessage({id:m.id,ok:false,error:e instanceof Known?e.message:"変換できませんでした（メモリが足りない可能性があります）",detail:String(e&&e.stack||e)+"\n"+log.join("\n")})}
};
