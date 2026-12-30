// 書き出した OTF を読み戻す（テスト用）。書き出す側とは別に、仕様どおりに読む
export function readFont(u){
  const d=new DataView(u.buffer,u.byteOffset,u.byteLength),tag=p=>String.fromCharCode(u[p],u[p+1],u[p+2],u[p+3]),T={},n=d.getUint16(4),bad=[];
  if(tag(0)!=='OTTO')bad.push('先頭が OTTO でない');
  const sum=(a,l)=>{let s=0;for(let i=0;i<l;i+=4)s=(s+((u[a+i]||0)*16777216+((u[a+i+1]||0)<<16)+((u[a+i+2]||0)<<8)+(u[a+i+3]||0)))>>>0;return s};
  let prev='';for(let i=0;i<n;i++){const p=12+i*16,t=tag(p),o=d.getUint32(p+8),l=d.getUint32(p+12);T[t]=[o,l];if(t<=prev)bad.push('表の順 '+t);prev=t;if(o%4||o+l>u.length)bad.push('表の位置 '+t);
    if(t!=='head'&&sum(o,l)!==d.getUint32(p+4))bad.push('検査値 '+t)}
  if(sum(0,u.length)!==0xb1b0afba)bad.push('全体の検査値');
  const at=t=>T[t][0],N=d.getUint16(at('maxp')+4),adv=[],lsb=[];for(let i=0;i<N;i++){adv.push(d.getUint16(at('hmtx')+i*4));lsb.push(d.getInt16(at('hmtx')+i*4+2))}
  const map=new Map(),cm=at('cmap'),forms=[];
  for(let i=0;i<d.getUint16(cm+2);i++){const o=cm+d.getUint32(cm+4+i*8+4),f=d.getUint16(o);forms.push(f);
    if(f===4){const k=d.getUint16(o+6)/2;for(let j=0;j<k;j++){const e=d.getUint16(o+14+j*2),s=d.getUint16(o+16+k*2+j*2),dl=d.getUint16(o+16+k*4+j*2);if(j&&s<=d.getUint16(o+14+(j-1)*2))bad.push('cmap の順');for(let c=s;c<=e&&c<0xffff;c++)map.set(c,(c+dl)&0xffff)}}
    if(f===12)for(let j=0;j<d.getUint32(o+12);j++){const q=o+16+j*12;for(let c=d.getUint32(q);c<=d.getUint32(q+4);c++)map.set(c,d.getUint32(q+8)+c-d.getUint32(q))}}
  const names={},nm=at('name'),st=nm+d.getUint16(nm+4);for(let i=0;i<d.getUint16(nm+2);i++){const p=nm+6+i*12,l=d.getUint16(p+8),o=st+d.getUint16(p+10);let s='';for(let j=0;j<l;j+=2)s+=String.fromCharCode(d.getUint16(o+j));names[(d.getUint16(p+4)===0x411?'ja':'en')+d.getUint16(p+6)]=s}
  /* CFF：文字の命令を読み、輪郭を絶対座標に戻す */
  const c0=at('CFF '),index=p=>{const k=d.getUint16(p);if(!k)return[[],p+2];const z=u[p+2],off=i=>{let v=0;for(let j=0;j<z;j++)v=v*256+u[p+3+i*z+j];return v},b=p+3+(k+1)*z-1;return[Array.from({length:k},(_,i)=>[b+off(i),b+off(i+1)]),b+off(k)]};
  const[ni,p1]=index(c0+u[c0+2]),[ti,p2]=index(p1),[,p3]=index(p2),top={};index(p3);
  {let a=[];for(let p=ti[0][0];p<ti[0][1];){const b=u[p++];if(b<=21){top[b]=a;a=[]}else if(b===28){a.push(d.getInt16(p));p+=2}else if(b===29){a.push(d.getInt32(p));p+=4}else if(b<=246)a.push(b-139);else if(b<=250)a.push((b-247)*256+u[p++]+108);else a.push(-(b-251)*256-u[p++]-108)}}
  const cs=index(c0+top[17][0])[0],glyph=i=>{let[p,e]=cs[i],a=[],x=0,y=0,w=null;const out=[];let cur=null;
    while(p<e){const b=u[p++];if(b===28){a.push(d.getInt16(p));p+=2;continue}if(b>=32){a.push(b<=246?b-139:b<=250?(b-247)*256+u[p++]+108:-(b-251)*256-u[p++]-108);continue}
      if(a.length>48)bad.push('積みすぎ');if(w===null&&(b===21&&a.length===3||b===14&&a.length===1))w=a.shift();
      if(b===21){x+=a[0];y+=a[1];out.push(cur=[[x,y]])}else if(b===5){x+=a[0];y+=a[1];cur.push([x,y])}else if(b===8){const q=[x+a[0],y+a[1]];q.push(q[0]+a[2],q[1]+a[3]);x=q[2]+a[4];y=q[3]+a[5];cur.push([...q,x,y])}else if(b!==14)bad.push('知らない命令 '+b);a=[]}
    return{w,c:out}};
  if(cs.length!==N)bad.push('字の数');
  const kern=new Map();
  if(T.GPOS){const g=at('GPOS'),ll=g+d.getUint16(g+8);for(let i=0;i<d.getUint16(ll);i++){const l=ll+d.getUint16(ll+2+i*2);for(let j=0;j<d.getUint16(l+4);j++){let s=l+d.getUint16(l+6+j*2);if(d.getUint16(l)===9)s+=d.getUint32(s+4);const cv=s+d.getUint16(s+2);for(let k=0;k<d.getUint16(s+8);k++){const L=d.getUint16(cv+4+k*2),ps=s+d.getUint16(s+10+k*2);for(let m=0;m<d.getUint16(ps);m++)kern.set(L+','+d.getUint16(ps+2+m*4),d.getInt16(ps+4+m*4))}}}}
  const os=at('OS/2'),hh=at('hhea');
  return{bad,tables:Object.keys(T),N,adv,lsb,map,forms,names,glyph,kern,ps:String.fromCharCode(...u.subarray(...ni[0])),ver:d.getUint32(at('head')+4)/65536,fsType:d.getUint16(os+8),wt:d.getUint16(os+4),sel:d.getUint16(os+62),mac:d.getUint16(at('head')+44),cpr:d.getUint32(os+78),ur:[0,1,2,3].map(i=>d.getUint32(os+42+i*4)),asc:d.getInt16(hh+4),desc:d.getInt16(hh+6)};
}
/** 縦書きの表を読む → { alt: 横書きの番号 → 縦書きの番号, feats: 機能の名前, scripts, org: 原点の高さ, vadv, tsb, vhea } */
export function readVert(u){
  const d=new DataView(u.buffer,u.byteOffset,u.byteLength),T={},tag=p=>String.fromCharCode(...u.subarray(p,p+4));for(let i=0;i<d.getUint16(4);i++)T[tag(12+i*16)]=d.getUint32(12+i*16+8);if(!T.vhea)return null;
  const n=d.getUint16(T.maxp+4),vadv=[],tsb=[];for(let i=0;i<n;i++){vadv.push(d.getUint16(T.vmtx+i*4));tsb.push(d.getInt16(T.vmtx+i*4+2))}
  const alt=new Map(),feats=[],scripts=[],g=T.GSUB;
  if(g){const sl=g+d.getUint16(g+4),fl=g+d.getUint16(g+6),ll=g+d.getUint16(g+8);for(let i=0;i<d.getUint16(sl);i++){const s=sl+d.getUint16(sl+2+i*6+4),l=s+d.getUint16(s),k=d.getUint16(l+4);scripts.push(tag(sl+2+i*6)+':'+Array.from({length:k},(_,j)=>tag(fl+2+d.getUint16(l+6+j*2)*6)).join('+'))}
    for(let i=0;i<d.getUint16(fl);i++){const f=fl+d.getUint16(fl+2+i*6+4);feats.push(tag(fl+2+i*6)+'→'+d.getUint16(f+4))}
    const l=ll+d.getUint16(ll+2);if(d.getUint16(l)!==1)throw new Error('差し替えの種類');const s=l+d.getUint16(l+6),cv=s+d.getUint16(s+2);if(d.getUint16(s)!==2||d.getUint16(cv)!==1||d.getUint16(cv+2)!==d.getUint16(s+4))throw new Error('差し替えの形');let was=-1;for(let i=0;i<d.getUint16(s+4);i++){const a=d.getUint16(cv+4+i*2);if(a<=was)throw new Error('字の順');was=a;alt.set(a,d.getUint16(s+6+i*2))}}
  return{alt,feats,scripts,org:d.getInt16(T.VORG+4),vadv,tsb,vhea:{ver:d.getUint32(T.vhea),asc:d.getInt16(T.vhea+4),desc:d.getInt16(T.vhea+6),max:d.getUint16(T.vhea+10),n:d.getUint16(T.vhea+34)}};
}
