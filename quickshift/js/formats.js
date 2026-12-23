/* 形式の表、ファイルの判定、設定から変換の指示を作るところ。画面にも Worker にも依存しない */
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export const KINDS={image:"画像",video:"動画",audio:"音声"};
export const KIND_ICON={image:"image",video:"film",audio:"audio"};

/* 書き出せる形式 */
export const OUT={
  webp:{label:"WebP",ext:"webp",mime:"image/webp"},jpeg:{label:"JPEG",ext:"jpg",mime:"image/jpeg"},png:{label:"PNG",ext:"png",mime:"image/png"},
  avif:{label:"AVIF",ext:"avif",mime:"image/avif"},gif:{label:"GIF",ext:"gif",mime:"image/gif"},bmp:{label:"BMP",ext:"bmp",mime:"image/bmp"},tiff:{label:"TIFF",ext:"tiff",mime:"image/tiff"},
  mp4:{label:"MP4",ext:"mp4",mime:"video/mp4"},webm:{label:"WebM",ext:"webm",mime:"video/webm"},mov:{label:"MOV",ext:"mov",mime:"video/quicktime"},mkv:{label:"MKV",ext:"mkv",mime:"video/x-matroska"},
  mp3:{label:"MP3",ext:"mp3",mime:"audio/mpeg"},m4a:{label:"M4A",ext:"m4a",mime:"audio/mp4"},aac:{label:"AAC",ext:"aac",mime:"audio/aac"},ogg:{label:"OGG",ext:"ogg",mime:"audio/ogg"},wav:{label:"WAV",ext:"wav",mime:"audio/wav"},flac:{label:"FLAC",ext:"flac",mime:"audio/flac"}
};
export const IMAGE_OUT=["webp","jpeg","png","avif","gif","bmp","tiff"],VIDEO_OUT=["mp4","webm","mov","mkv","gif"],AUDIO_OUT=["mp3","m4a","aac","ogg","wav","flac"];
export const LOSSLESS_AUDIO=["wav","flac"];
export const CODEC={avc:"H.264",hevc:"HEVC",vp9:"VP9",av1:"AV1",vp8:"VP8"};
export const CONTAINER={mp4:["avc","hevc","vp9","av1"],mov:["avc","hevc"],webm:["vp9","av1","vp8"],mkv:["avc","hevc","vp9","av1","vp8"]};
/* 入れ物にそのまま入れられる音声 */
export const CONTAINER_AUDIO={mp4:["aac","mp3"],mov:["aac"],webm:["opus","vorbis"],mkv:["aac","opus","mp3","vorbis","flac"]};
export const AUDIO_CODEC={mp4:"aac",mov:"aac",webm:"opus",mkv:"aac",mp3:"mp3",m4a:"aac",aac:"aac",ogg:"opus",wav:"pcm-s16",flac:"flac"};

/* ---------- 設定の初期値 ---------- */
export const DEF={
  image:{format:"webp",q:{webp:80,jpeg:80,avif:60},lossless:false,pngColors:0,gifColors:256,bg:"#ffffff",size:"keep",scale:50,long:1920,w:1280,h:null,fit:"contain",noUp:true},
  video:{format:"mp4",codec:{mp4:"avc",mov:"avc",mkv:"avc",webm:"vp9"},res:0,fps:0,quality:"std",vbr:2500,mute:false,abr:128,gif:{w:480,fps:15,colors:256,loop:true},a:{bitrate:192,rate:0,ch:0}},
  audio:{format:"mp3",bitrate:192,rate:0,ch:0}
};
export function merge(base,patch){
  const o=structuredClone(base);
  for(const k in patch||{}){if(!(k in o))continue;const v=patch[k];o[k]=v&&typeof v==="object"&&o[k]&&typeof o[k]==="object"?merge(o[k],v):v}
  return o;
}
export const BUILTIN=[
  {id:"i-std",kind:"image",name:"標準（WebP 80）",s:{}},
  {id:"i-small",kind:"image",name:"小さく（AVIF 50・長辺 1920）",s:{format:"avif",q:{avif:50},size:"long",long:1920}},
  {id:"i-look",kind:"image",name:"見た目優先（JPEG 92）",s:{format:"jpeg",q:{jpeg:92}}},
  {id:"i-less",kind:"image",name:"可逆（PNG）",s:{format:"png"}},
  {id:"v-std",kind:"video",name:"標準（MP4 H.264）",s:{}},
  {id:"v-light",kind:"video",name:"軽くする（MP4・720p・低）",s:{res:720,quality:"low"}},
  {id:"v-web",kind:"video",name:"ウェブ用（WebM VP9）",s:{format:"webm"}},
  {id:"v-gif",kind:"video",name:"GIF にする",s:{format:"gif"}},
  {id:"a-std",kind:"audio",name:"標準（MP3 192）",s:{}},
  {id:"a-high",kind:"audio",name:"高音質（MP3 320）",s:{bitrate:320}},
  {id:"a-voice",kind:"audio",name:"声を小さく（OGG 64・モノラル）",s:{format:"ogg",bitrate:64,ch:1}},
  {id:"a-less",kind:"audio",name:"可逆（FLAC）",s:{format:"flac"}}
];

/* ---------- 入力の判定 ---------- */
const T=(type,kind,label)=>({type,kind,label});
const BY_EXT={jpg:T("jpeg","image","JPEG"),jpeg:T("jpeg","image","JPEG"),jfif:T("jpeg","image","JPEG"),png:T("png","image","PNG"),webp:T("webp","image","WebP"),avif:T("avif","image","AVIF"),gif:T("gif","image","GIF"),bmp:T("bmp","image","BMP"),tif:T("tiff","image","TIFF"),tiff:T("tiff","image","TIFF"),svg:T("svg","image","SVG"),
  mp4:T("mp4","video","MP4"),m4v:T("mp4","video","MP4"),mov:T("mov","video","MOV"),webm:T("webm","video","WebM"),mkv:T("mkv","video","MKV"),avi:T("avi","video","AVI"),wmv:T("wmv","video","WMV"),flv:T("flv","video","FLV"),mpg:T("mpeg","video","MPEG"),mpeg:T("mpeg","video","MPEG"),ts:T("ts","video","TS"),m2ts:T("ts","video","TS"),"3gp":T("mp4","video","3GP"),ogv:T("ogv","video","OGV"),
  mp3:T("mp3","audio","MP3"),m4a:T("m4a","audio","M4A"),aac:T("aac","audio","AAC"),ogg:T("ogg","audio","OGG"),oga:T("ogg","audio","OGG"),opus:T("ogg","audio","Opus"),wav:T("wav","audio","WAV"),flac:T("flac","audio","FLAC"),wma:T("wma","audio","WMA"),aif:T("aiff","audio","AIFF"),aiff:T("aiff","audio","AIFF")};
export const ACCEPT="image/*,video/*,audio/*,"+Object.keys(BY_EXT).map(e=>"."+e).join(",");
export const extOf=n=>{const m=/\.([^.\/\\]+)$/.exec(n);return m?m[1].toLowerCase():""};

/* 先頭のバイトを見て決める。分からなければ拡張子、どちらも対応外なら null */
export async function detect(file){
  const ext=extOf(file.name),e=BY_EXT[ext],b=new Uint8Array(await file.slice(0,1024).arrayBuffer()),s=String.fromCharCode(...b.subarray(0,64)),at=(i,t)=>s.startsWith(t,i);
  if(!b.length)return null;
  if(b[0]===0x89&&at(1,"PNG"))return BY_EXT.png;
  if(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)return BY_EXT.jpg;
  if(at(0,"GIF8"))return await animated(file)?T("gif","video","GIF"):BY_EXT.gif;
  if(at(0,"RIFF"))return at(8,"WEBP")?BY_EXT.webp:at(8,"WAVE")?BY_EXT.wav:at(8,"AVI ")?BY_EXT.avi:null;
  if(at(0,"BM")&&(ext==="bmp"||file.type==="image/bmp"))return BY_EXT.bmp;
  if(at(0,"II*\0")||at(0,"MM\0*"))return !e||e.type==="tiff"?BY_EXT.tiff:null;
  if(at(4,"ftyp")){const br=s.slice(8,12);
    if(/^avi[fs]/.test(br)||/avif/.test(s.slice(16,40)))return BY_EXT.avif;
    if(/^(hei|hev|mif|msf|crx)/.test(br))return null;
    if(/^M4[AB]/.test(br))return BY_EXT.m4a;
    if(br==="qt  ")return BY_EXT.mov;
    return e&&["mp4","m4a","mov"].includes(e.type)?e:BY_EXT.mp4}
  if(b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3)return e&&e.type==="mkv"?e:s.includes("webm")?BY_EXT.webm:BY_EXT.mkv;
  if(at(0,"OggS"))return e&&(e.kind==="audio"||e.type==="ogv")?e:BY_EXT.ogg;
  if(at(0,"fLaC"))return BY_EXT.flac;
  if(at(0,"ID3"))return e&&e.kind==="audio"?e:BY_EXT.mp3;
  if(b[0]===0xff&&(b[1]&0xf6)===0xf0)return BY_EXT.aac;
  if(b[0]===0xff&&(b[1]&0xe0)===0xe0&&(!e||e.type==="mp3"))return BY_EXT.mp3;
  if(at(0,"FORM")&&/AIF/.test(s.slice(8,12)))return BY_EXT.aiff;
  if(b[0]===0x30&&b[1]===0x26&&b[2]===0xb2&&b[3]===0x75)return e&&e.type==="wma"?e:BY_EXT.wmv;
  if(at(0,"FLV"))return BY_EXT.flv;
  if(b[0]===0&&b[1]===0&&b[2]===1&&(b[3]===0xba||b[3]===0xb3))return BY_EXT.mpg;
  if(e&&(e.type==="ts"?b[0]===0x47||b[4]===0x47:e.type==="svg"?/<svg[\s>]|<!DOCTYPE svg|<\?xml/i.test(new TextDecoder().decode(b)):false))return e;
  if(/<svg[\s>]/i.test(new TextDecoder().decode(b))&&(!e||e.type==="svg")&&!/^html?$/.test(ext))return BY_EXT.svg;
  /* 中身が壊れていても、名前が対応形式ならキューに入れて、変換のときに失敗として見せる */
  return e||null;
}
/* GIF のコマが 2 枚以上あるか */
async function animated(file){
  const d=new Uint8Array(await file.arrayBuffer());let p=13,n=0;if(d[10]&0x80)p+=3*(2<<(d[10]&7));
  const skip=()=>{while(p<d.length&&d[p])p+=d[p]+1;p++};
  while(p<d.length){const c=d[p++];if(c===0x21){p++;skip()}else if(c===0x2c){if(++n>1)return true;const f=d[p+8];p+=9;if(f&0x80)p+=3*(2<<(f&7));p++;skip()}else break}
  return false;
}

/* ---------- 設定 → 変換の指示（結果に効くものだけを残す。これが「変換ずみ」の見分けになる） ---------- */
export function jobOf(kind,s){
  if(kind==="image"){
    const j={type:"image",format:s.format},f=s.format;
    if(f==="webp"&&s.lossless)j.lossless=true;else if(f in s.q)j.quality=s.q[f];
    if(f==="png"&&s.pngColors)j.colors=s.pngColors;if(f==="gif")j.colors=s.gifColors;
    if(f==="jpeg"||f==="bmp")j.bg=s.bg;
    j.size=s.size==="scale"?{m:"scale",v:s.scale}:s.size==="long"?{m:"long",v:s.long,up:!s.noUp}:s.size==="box"&&(s.w||s.h)?{m:"box",w:s.w,h:s.h,fit:s.w&&s.h?s.fit:"contain",up:!s.noUp}:null;
    return j}
  if(kind==="audio")return audioJob(s.format,s);
  if(AUDIO_OUT.includes(s.format))return audioJob(s.format,s.a);
  if(s.format==="gif")return{type:"gif",format:"gif",...s.gif};
  const j={type:"video",format:s.format,codec:s.codec[s.format],res:s.res,fps:s.fps,quality:s.quality};
  if(s.quality==="custom")j.vbr=s.vbr;if(s.mute)j.mute=true;else if(s.quality!=="keep")j.abr=s.abr;
  return j;
}
const audioJob=(format,a)=>{const j={type:"audio",format,rate:format==="ogg"?48000:a.rate,ch:a.ch};if(!LOSSLESS_AUDIO.includes(format))j.bitrate=a.bitrate;return j};

/* 画像の仕上がりの大きさ。sx〜sh は元のどこを使うか（埋めるとき） */
export function targetSize(w,h,z,vector=false){
  const all={sx:0,sy:0,sw:w,sh:h},r=v=>Math.max(1,Math.round(v));
  if(!z)return{w,h,...all};
  if(z.m==="scale")return{w:r(w*z.v/100),h:r(h*z.v/100),...all};
  const up=z.up||vector;
  if(z.m==="long"){let k=z.v/Math.max(w,h);if(!up)k=Math.min(1,k);return{w:r(w*k),h:r(h*k),...all}}
  let W=z.w,H=z.h;
  if(!W||!H||z.fit==="contain"){let k=Math.min(W?W/w:Infinity,H?H/h:Infinity);if(!up)k=Math.min(1,k);return{w:r(w*k),h:r(h*k),...all}}
  if(z.fit==="fill"){if(!up){W=Math.min(W,w);H=Math.min(H,h)}return{w:r(W),h:r(H),...all}}
  let k=Math.max(W/w,H/h);if(!up&&k>1){W/=k;H/=k;k=1}
  const sw=Math.min(w,W/k),sh=Math.min(h,H/k);
  return{w:r(W),h:r(H),sx:(w-sw)/2,sy:(h-sh)/2,sw,sh};
}

/* 動画の仕上がり。info は Worker が調べた元の情報 */
const RATE={high:.13,std:.075,low:.04},EFF={avc:1,vp8:1,hevc:.65,vp9:.65,av1:.5},even=v=>Math.max(2,Math.round(v/2)*2);
export function videoPlan(j,info){
  const short=Math.min(info.w,info.h),k=j.res&&j.res<short?j.res/short:1,cut=!!(j.fps&&info.fps&&j.fps<info.fps-.01),fps=cut?j.fps:info.fps||30,w=even(info.w*k),h=even(info.h*k);
  const copy=j.quality==="keep"&&k===1&&!cut&&CONTAINER[j.format].includes(info.vcodec),codec=copy?info.vcodec:j.codec;
  let vbr=j.quality==="custom"?j.vbr*1000:w*h*fps*(RATE[j.quality]||RATE.high)*EFF[codec];
  if(j.quality!=="custom"&&info.vbr)vbr=Math.min(vbr,info.vbr);
  vbr=Math.max(50000,Math.round(vbr));
  const audio=!j.mute&&!!info.acodec,abr=(j.abr||192)*1000,acopy=audio&&CONTAINER_AUDIO[j.format].includes(info.acodec)&&(j.quality==="keep"||!!(info.abr&&info.abr<=abr*1.05));
  return{w,h,k,fps,cut,codec,copy,vbr,audio,acopy,abr};
}
/* 見込みサイズ（バイト）。画像は Worker が試し書きで出すので、ここでは扱わない */
export function estimate(j,info,size){
  if(!info||!info.duration)return null;const d=info.duration;
  if(j.type==="audio"){if(!info.acodec)return null;const rate=j.rate||info.rate||48000,ch=j.ch||info.ch||2,pcm=rate*ch*2*d;return Math.round(j.format==="wav"?pcm+44:j.format==="flac"?pcm*.6:j.bitrate*1000*d/8)}
  if(j.type==="gif"){const w=Math.min(j.w,info.w),h=w*info.h/info.w;return Math.round(w*h*Math.min(j.fps,info.fps||j.fps)*d*.45*Math.log2(j.colors)/8)}
  const p=videoPlan(j,info),a=p.audio?(p.acopy?info.abr||p.abr:p.abr):0;
  return p.copy&&(p.audio||!info.acodec)?size:Math.round(((p.copy?info.vbr||0:p.vbr)+a)*d/8);
}

/* ---------- 表示 ---------- */
export function bytes(n){if(n==null)return"—";if(n<1000)return n+" B";const u=["KB","MB","GB"];let i=-1;do{n/=1000;i++}while(n>=999.5&&i<2);return(n<10?n.toFixed(1):Math.round(n))+" "+u[i]}
export const percent=(a,b)=>{const p=Math.round((b/a-1)*100);return(p>0?"+":"")+p+"%"};
export function clock(t){t=Math.max(0,t||0);const s=Math.floor(t),h=Math.floor(s/3600),p=v=>String(v).padStart(2,"0");return(h?h+":"+p(Math.floor(s/60)%60):Math.floor(s/60))+":"+p(s%60)}
export const baseName=n=>n.replace(/\.[^.\/\\]+$/,"")||n;
/* 同じ名前が重ならないようにする */
export function uniqueNames(list){const used=new Set;return list.map(n=>{let c=n,i=2;const e=extOf(n),b=e?n.slice(0,-e.length-1):n;while(used.has(c.toLowerCase()))c=`${b} (${i++})${e?"."+e:""}`;used.add(c.toLowerCase());return c})}
