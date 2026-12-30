/* 作品ファイル（.glyp。中身は ZIP。仕様書の 15.3） */
const CRCT=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n>>>0}),crc32=b=>{let c=0xffffffff;for(let i=0;i<b.length;i++)c=CRCT[(c^b[i])&255]^c>>>8;return(c^0xffffffff)>>>0};
const pipe=async(b,T)=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(T)).arrayBuffer());
const ZMAX=600e6,ZFILES=6000;
/** files = [[名前, Uint8Array, 縮めるか]] → Uint8Array */
async function zip(files,now=Date.now()){
  const d=new Date(now),time=d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1,date=Math.max(0,d.getFullYear()-1980)<<9|d.getMonth()+1<<5|d.getDate(),L=[],le=(o,...v)=>{for(const[n,k]of v)for(let i=0;i<k;i++)o.u8(n/2**(8*i)&255)},parts=[];let at=0;
  for(const[name,data,pack]of files){const nm=new TextEncoder().encode(name),z=pack?await pipe(data,new CompressionStream('deflate-raw')):data,crc=crc32(data),h=new Bytes(64);le(h,[0x04034b50,4],[20,2],[0x800,2],[pack?8:0,2],[time,2],[date,2],[crc,4],[z.length,4],[data.length,4],[nm.length,2],[0,2]);h.raw(nm);L.push({nm,z,crc,size:data.length,at,pack});parts.push(h.out,z);at+=h.n+z.length}
  const c=new Bytes(1024);for(const f of L){le(c,[0x02014b50,4],[20,2],[20,2],[0x800,2],[f.pack?8:0,2],[time,2],[date,2],[f.crc,4],[f.z.length,4],[f.size,4],[f.nm.length,2],[0,2],[0,2],[0,2],[0,2],[0,4],[f.at,4]);c.raw(f.nm)}
  const n=c.n;le(c,[0x06054b50,4],[0,2],[0,2],[L.length,2],[L.length,2],[n,4],[at,4],[0,2]);parts.push(c.out);const out=new Uint8Array(at+c.n);let p=0;for(const b of parts){out.set(b,p);p+=b.length}return out;
}
/** ZIP の中身を読む。want(名前) が真のものだけ → Map(名前 → Uint8Array)。壊れていれば例外 */
async function unzip(u,want=()=>true){
  const v=new DataView(u.buffer,u.byteOffset,u.byteLength),bad=m=>{throw new Error('ZIP: '+m)};let e=u.length-22;for(const lo=Math.max(0,u.length-66000);e>=lo&&v.getUint32(e,true)!==0x06054b50;)e--;if(e<0||u.length<22||v.getUint32(e,true)!==0x06054b50)bad('終わりの印がない');
  const n=v.getUint16(e+10,true),out=new Map();let p=v.getUint32(e+16,true),sum=0;if(n>ZFILES)bad('数が多すぎる');
  for(let i=0;i<n;i++){if(p+46>u.length||v.getUint32(p,true)!==0x02014b50)bad('一覧が壊れている');const how=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),zs=v.getUint32(p+20,true),size=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),at=v.getUint32(p+42,true),name=new TextDecoder().decode(u.subarray(p+46,p+46+nl));p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true);if(!want(name))continue;
    sum+=size;if(sum>ZMAX)bad('大きすぎる');if(at+30>u.length||v.getUint32(at,true)!==0x04034b50)bad('中身がない '+name);const s=at+30+v.getUint16(at+26,true)+v.getUint16(at+28,true);if(s+zs>u.length||(how!==0&&how!==8))bad('読めない '+name);
    let d=u.subarray(s,s+zs);if(how===8)d=await pipe(d,new DecompressionStream('deflate-raw'));if(d.length!==size||crc32(d)!==crc)bad('壊れている '+name);out.set(name,d)}
  return out;
}
const imgName=k=>`img/${k}`,imgKind=b=>b[0]===0x89&&b[1]===0x50?'image/png':b[0]===0xff&&b[1]===0xd8?'image/jpeg':'';
/** 作品 → .glyp。imgs = Map(画像の名前 → Uint8Array) */
async function packWork(id,doc,imgs){return zip([['work.json',new TextEncoder().encode(JSON.stringify({app:'glyphia',v:1,id,doc})),true],...[...imgs].map(([k,b])=>[imgName(k)+(imgKind(b)==='image/png'?'.png':'.jpg'),b,false])])}
/** .glyp → { id, doc, skip, imgs: Map(名前 → { data, type }) }。使えなければ例外 */
async function unpackWork(u){
  const F=await unzip(u,n=>n==='work.json'||/^img\/[0-9a-f]{32}\.(png|jpg)$/.test(n)),w=F.get('work.json');if(!w)throw new Error('work.json がない');const j=JSON.parse(new TextDecoder().decode(w));if(j.app!=='glyphia')throw new Error('Glyphia の作品ではない');const c=checkDoc(j.doc);if(!c)throw new Error('作品を読めない');
  const used=new Set(imgsOf(c.doc)),imgs=new Map();for(const[n,b]of F){const k=n.slice(4,36);if(n!=='work.json'&&used.has(k)&&imgKind(b))imgs.set(k,{data:b,type:imgKind(b)})}
  return{id:/^[a-z0-9]{8,30}$/.test(j.id)?j.id:'',doc:c.doc,skip:c.skip,imgs};
}
