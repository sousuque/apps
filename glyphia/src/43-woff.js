/* OTF を、ウェブページ用の WOFF2 に入れ直す（仕様書の 14.7）。形は変えず、詰めて縮めるだけ */
const W2TAGS=['cmap','head','hhea','hmtx','maxp','name','OS/2','post','cvt ','fpgm','glyf','loca','prep','CFF ','VORG','EBDT','EBLC','gasp','hdmx','kern','LTSH','PCLT','VDMX','vhea','vmtx','BASE','GDEF','GPOS','GSUB'];
/* 桁を 7 つずつ区切って書く数 */
function base128(o,v){const L=[v&127];while(v>>>=7)L.push(v&127|128);for(const x of L.reverse())o.u8(x)}
/* CFF の中で、文字の命令が始まる場所。手前は名前や番号で、中身の種類が違う */
function csStart(c){
  const idx=p=>{const n=c[p]<<8|c[p+1];if(!n)return[p+2,p+2];const z=c[p+2],off=i=>{let v=0;for(let k=0;k<z;k++)v=v*256+c[p+3+i*z+k];return v},b=p+2+(n+1)*z;return[b+1,b+off(n)]};
  const[,a]=idx(c[2]),[t,b]=idx(a);let A=[],at=0;for(let p=t;p<b;){const v=c[p++];if(v<22){if(v===17)at=A[0];if(v===12)p++;A=[]}else if(v===28){A.push(c[p]<<8|c[p+1]);p+=2}else if(v===29){A.push((c[p]<<24|c[p+1]<<16|c[p+2]<<8|c[p+3])>>>0);p+=4}else if(v<247)A.push(v-139);else{A.push(0);p++}}
  return at?idx(at)[0]:0;
}
/** OTF のバイト列 → WOFF2 のバイト列 */
function woff2Of(otf,tick){
  const u=otf.slice(),d=new DataView(u.buffer),n=d.getUint16(4),T=[];for(let i=0;i<n;i++){const p=12+i*16;T.push({p,tag:String.fromCharCode(...u.subarray(p,p+4)),at:d.getUint32(p+8),len:d.getUint32(p+12)})}
  /* 詰め直したフォントの印（head の flags のビット 11）を付け、検査値を合わせる */
  const sum=(a,l)=>{let s=0;for(let i=a;i<a+l;i+=4)s=s+((u[i]<<24|(u[i+1]||0)<<16|(u[i+2]||0)<<8|(u[i+3]||0))>>>0)>>>0;return s},h=T.find(t=>t.tag==='head');d.setUint16(h.at+16,d.getUint16(h.at+16)|0x800);d.setUint32(h.at+8,0);d.setUint32(h.p+4,sum(h.at,h.len));d.setUint32(h.at+8,(0xb1b0afba-sum(0,u.length))>>>0);
  const dir=new Bytes(256),body=new Uint8Array(T.reduce((s,t)=>s+t.len,0)),cuts=[];let q=0;
  for(const t of T){const k=W2TAGS.indexOf(t.tag);dir.u8(k<0?63:k);if(k<0)dir.tag(t.tag);base128(dir,t.len);body.set(u.subarray(t.at,t.at+t.len),q);if(t.tag==='CFF '){const s=csStart(u.subarray(t.at,t.at+t.len));if(s)cuts.push(q+s);cuts.push(q+t.len)}q+=t.len}
  const z=brotli(body,cuts,tick),size=48+dir.n+z.length+3&~3,o=new Bytes(size);
  o.u32(0x774f4632).u32(d.getUint32(0)).u32(size).u16(n).u16(0).u32(u.length).u32(z.length).u16(1).u16(0).u32(0).u32(0).u32(0).u32(0).u32(0).raw(dir.out).raw(z);while(o.n<size)o.u8(0);
  return o.out.slice();
}
