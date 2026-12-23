/* 画像の変換：読む → 大きさを変える → 書く。1 つの Worker で 1 件ずつ */
import {targetSize,OUT} from "../formats.js";
const V="../../vendor/",canvas=(w,h)=>new OffscreenCanvas(w,h),MAXPX=268435456;
class Known extends Error{}
const fail=m=>{throw new Known(m)};

async function decode(m){
  if(m.bitmap)return m.bitmap;
  if(m.type==="tiff"){
    const U=(await import(V+"tiff.js")).default,buf=await m.file.arrayBuffer(),ifds=U.decode(buf);if(!ifds.length)fail("画像を開けませんでした");
    U.decodeImage(buf,ifds[0],ifds);const{width:w,height:h}=ifds[0];if(!w||!h)fail("画像を開けませんでした");
    return createImageBitmap(new ImageData(new Uint8ClampedArray(U.toRGBA8(ifds[0]).buffer),w,h));
  }
  try{return await createImageBitmap(m.file,{imageOrientation:"from-image"})}catch{fail("画像を開けませんでした（壊れているか、このブラウザが対応していません）")}
}
/* 大きく縮めるときは半分ずつ。一度に縮めると細部がつぶれる */
function draw(src,t,bg){
  let{sx,sy,sw,sh}=t,cur=src;
  while(sw/2>=t.w&&sh/2>=t.h&&sw>2&&sh>2){const w=Math.ceil(sw/2),h=Math.ceil(sh/2),c=canvas(w,h),g=c.getContext("2d");g.imageSmoothingQuality="high";g.drawImage(cur,sx,sy,sw,sh,0,0,w,h);cur=c;sx=sy=0;sw=w;sh=h}
  const c=canvas(t.w,t.h),g=c.getContext("2d",{willReadFrequently:true});if(!g)fail("画像が大きすぎます");
  if(bg){g.fillStyle=bg;g.fillRect(0,0,t.w,t.h)}g.imageSmoothingQuality="high";g.drawImage(cur,sx,sy,sw,sh,0,0,t.w,t.h);return c;
}
const pixels=c=>c.getContext("2d").getImageData(0,0,c.width,c.height);
function hasAlpha(d){for(let i=3;i<d.length;i+=4)if(d[i]<255)return true;return false}

/* 24 bit、下の行から */
function bmp({data:d,width:w,height:h}){
  const row=(w*3+3)&~3,o=new Uint8Array(54+row*h),v=new DataView(o.buffer);o[0]=66;o[1]=77;v.setUint32(2,o.length,true);v.setUint32(10,54,true);v.setUint32(14,40,true);v.setInt32(18,w,true);v.setInt32(22,h,true);v.setUint16(26,1,true);v.setUint16(28,24,true);v.setUint32(34,row*h,true);v.setInt32(38,2835,true);v.setInt32(42,2835,true);
  for(let y=0;y<h;y++){let p=54+row*(h-1-y),s=y*w*4;for(let x=0;x<w;x++,s+=4){o[p++]=d[s+2];o[p++]=d[s+1];o[p++]=d[s]}}
  return o;
}
const deflate=async u=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
/* Deflate + 横の差分。透明があるときだけ 4 チャンネル */
async function tiff({data:d,width:w,height:h}){
  const n=hasAlpha(d)?4:3,raw=new Uint8Array(w*h*n);
  for(let y=0,p=0;y<h;y++)for(let x=0;x<w;x++){const s=(y*w+x)*4;for(let c=0;c<n;c++)raw[p++]=x?d[s+c]-d[s+c-4]:d[s+c]}
  const z=await deflate(raw),tags=[[256,4,1,w],[257,4,1,h],[258,3,n,0],[259,3,1,8],[262,3,1,2],[273,4,1,0],[277,3,1,n],[278,4,1,h],[279,4,1,z.length],[282,5,1,0],[283,5,1,0],[284,3,1,1],[296,3,1,2],[317,3,1,2]];
  if(n===4)tags.push([338,3,1,2]);
  const ifd=8,end=ifd+2+tags.length*12+4,bits=end,res=bits+n*2,off=res+8,o=new Uint8Array(off+z.length),v=new DataView(o.buffer);
  o.set([73,73,42,0]);v.setUint32(4,ifd,true);v.setUint16(ifd,tags.length,true);
  tags.forEach(([t,ty,c,val],i)=>{const p=ifd+2+i*12;if(t===258)val=bits;if(t===273)val=off;if(t===282||t===283)val=res;v.setUint16(p,t,true);v.setUint16(p+2,ty,true);v.setUint32(p+4,c,true);if(ty===3&&c===1)v.setUint16(p+8,val,true);else v.setUint32(p+8,val,true)});
  for(let i=0;i<n;i++)v.setUint16(bits+i*2,8,true);v.setUint32(res,72,true);v.setUint32(res+4,1,true);o.set(z,off);return o;
}
async function indexed(img,colors){
  const{quantize,applyPalette}=await import(V+"gif.js"),a=hasAlpha(img.data),format=a?"rgba4444":"rgb565";
  return{a,format,quantize,applyPalette,colors};
}
async function encode(c,job){
  const f=job.format;
  if(f==="png"){
    if(job.colors){const img=pixels(c),q=await indexed(img,job.colors),pal=q.quantize(img.data,job.colors,{format:q.format}),ix=q.applyPalette(img.data,pal,q.format),d=img.data;
      for(let i=0,p=0;i<ix.length;i++,p+=4){const e=pal[ix[i]];d[p]=e[0];d[p+1]=e[1];d[p+2]=e[2];d[p+3]=q.a?e[3]:255}c.getContext("2d").putImageData(img,0,0)}
    const raw=await(await c.convertToBlob({type:"image/png"})).arrayBuffer();
    return(await import(V+"enc-png.js")).optimisePng(raw,c.width*c.height>8e6?1:2)}
  const img=pixels(c);
  if(f==="jpeg")return(await import(V+"enc-jpeg.js")).encode(img,{quality:job.quality});
  if(f==="webp")return(await import(V+"enc-webp.js")).encode(img,job.lossless?{lossless:1,quality:75,method:4}:{quality:job.quality});
  if(f==="avif")return(await import(V+"enc-avif.js")).encode(img,{quality:job.quality,speed:8});
  if(f==="bmp")return bmp(img);
  if(f==="tiff")return tiff(img);
  if(f==="gif"){const{GIFEncoder}=await import(V+"gif.js"),q=await indexed(img,job.colors),pal=q.quantize(img.data,job.colors,{format:q.format,oneBitAlpha:q.a}),ix=q.applyPalette(img.data,pal,q.format),t=q.a?pal.findIndex(e=>e[3]===0):-1,g=GIFEncoder();
    g.writeFrame(ix,img.width,img.height,{palette:pal,repeat:-1,transparent:t>=0,transparentIndex:Math.max(0,t)});g.finish();return g.bytes()}
  fail("この形式には書き出せません");
}
/* 見込み：仕上がりから 256px 四方を 4 か所だけ書いてみて、面積で伸ばす */
async function guess(src,t,job){
  const area=t.w*t.h;if(job.format==="bmp")return 54+((t.w*3+3)&~3)*t.h;
  if(area<=400000)return(await encode(draw(src,t,job.bg),job)).length;
  const s=256,c=canvas(s*2,s*2),g=c.getContext("2d",{willReadFrequently:true}),kx=t.sw/t.w,ky=t.sh/t.h,w=Math.min(s,t.w),h=Math.min(s,t.h);g.imageSmoothingQuality="high";
  if(job.bg){g.fillStyle=job.bg;g.fillRect(0,0,s*2,s*2)}
  [[.2,.25],[.8,.3],[.35,.75],[.7,.8]].forEach(([x,y],i)=>{const X=(t.w-w)*x,Y=(t.h-h)*y;g.drawImage(src,t.sx+X*kx,t.sy+Y*ky,w*kx,h*ky,i%2*s,(i>>1)*s,s,s)});
  return Math.round((await encode(c,job)).length*area/(4*w*h));
}
onmessage=async({data:m})=>{
  let src;
  try{
    src=await decode(m);
    if(m.op==="decode"){postMessage({id:m.id,ok:true,bitmap:src,w:src.width,h:src.height},[src]);return}
    const ow=m.ow||src.width,oh=m.oh||src.height,t=m.bitmap&&m.ready?{w:src.width,h:src.height,sx:0,sy:0,sw:src.width,sh:src.height}:targetSize(ow,oh,m.job.size);
    if(t.w>16384||t.h>16384||t.w*t.h>MAXPX)fail("大きすぎます（1 辺 16384px まで）");
    if(m.op==="estimate"){postMessage({id:m.id,ok:true,ow,oh,w:t.w,h:t.h,size:await guess(src,t,m.job)});return}
    const c=draw(src,t,m.job.bg);src.close();src=null;const out=await encode(c,m.job);
    postMessage({id:m.id,ok:true,ow,oh,w:t.w,h:t.h,blob:new Blob([out],{type:OUT[m.job.format].mime})});
  }catch(e){postMessage({id:m.id,ok:false,error:e instanceof Known?e.message:"変換できませんでした（画像が大きすぎるか、メモリが足りません）",detail:String(e&&e.stack||e)})}
  finally{if(src&&src.close&&m.op!=="decode")src.close()}
};
