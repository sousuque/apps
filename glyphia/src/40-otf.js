/* OpenType（CFF）のフォントを書き出す（仕様書の 14.3）。
   makeOTF({ names, made, now, glyphs: [{ name, cps, adv, dx, c }], kern: [[左の番号, 右の番号, 値]], vert: [[横書きの番号, 縦書きの番号]]（なければ縦書きの表を入れない） }) → Uint8Array
   glyphs の 0 番は .notdef。c は輪郭、dx は左右のずらし */
class Bytes{
  constructor(n=256){this.b=new Uint8Array(n);this.n=0}
  need(k){if(this.n+k>this.b.length){const b=new Uint8Array(Math.max(this.b.length*2,this.n+k));b.set(this.b.subarray(0,this.n));this.b=b}}
  u8(v){this.need(1);this.b[this.n++]=v;return this}
  u16(v){this.need(2);this.b[this.n++]=v>>8;this.b[this.n++]=v;return this}
  u32(v){return this.u16(v>>>16).u16(v)}
  u64(v){return this.u32(Math.floor(v/4294967296)).u32(v>>>0)}
  tag(s){for(let i=0;i<4;i++)this.u8(s.charCodeAt(i));return this}
  raw(a){this.need(a.length);this.b.set(a,this.n);this.n+=a.length;return this}
  /* CFF の整数 */
  int(v){if(v>=-107&&v<=107)return this.u8(v+139);if(v>=108&&v<=1131){v-=108;return this.u8((v>>8)+247).u8(v)}if(v<=-108&&v>=-1131){v=-v-108;return this.u8((v>>8)+251).u8(v)}return this.u8(28).u16(v)}
  int5(v){return this.u8(29).u32(v)}
  get out(){return this.b.subarray(0,this.n)}
}
const ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0)),utf16=s=>{const o=new Bytes(s.length*2);for(let i=0;i<s.length;i++)o.u16(s.charCodeAt(i));return o.out};
function cffIndex(items){
  const o=new Bytes(1024).u16(items.length);if(!items.length)return o.out;
  o.u8(4);let p=1;o.u32(p);for(const i of items){p+=i.length;o.u32(p)}for(const i of items)o.raw(i);return o.out;
}
/* 1 字の命令。形ごとに覚えておき、変わった字だけを作り直す */
const CS=new WeakMap();
function charString(g){
  const old=CS.get(g.c);if(old&&old.adv===g.adv&&old.dx===g.dx)return old.out;
  const o=new Bytes(256).int(g.adv);let x=0,y=0;
  g.c.forEach(c=>{
    const X=c[0].x+g.dx,Y=c[0].y;o.int(X-x).int(Y-y).u8(21);x=X;y=Y;
    segsOf(c).forEach(([,p,q,b],i)=>{
      const bx=b.x+g.dx;
      if(p){o.int(p.x+g.dx-x).int(p.y-y).int(q.x-p.x).int(q.y-p.y).int(b.x-q.x).int(b.y-q.y).u8(8)}
      else if(i<c.length-1)o.int(bx-x).int(b.y-y).u8(5);else return; // 最後のまっすぐな辺は、自動で閉じる
      x=bx;y=b.y;
    });
  });
  const out=o.u8(14).out.slice();CS.set(g.c,{adv:g.adv,dx:g.dx,out});return out;
}
function tableCFF(glyphs,N){
  const strs=[],sid=s=>390+strs.push(ascii(s)),names=glyphs.slice(1).map(g=>sid(g.name)),full=sid(N.ascii+(N.style?' '+N.style:'')),fam=sid(N.ascii),wt=sid(N.style||'Regular'),ver=sid(N.ver);
  const head=Uint8Array.of(1,0,4,4),nameI=cffIndex([ascii(N.ps)]),strI=cffIndex(strs),gsub=cffIndex([]),cs=cffIndex(glyphs.map(charString)),cset=new Bytes(names.length*2+1).u8(0);
  for(const s of names)cset.u16(s);
  const priv=new Bytes(8).int(0).u8(20).int(0).u8(21).out;
  const top=(a,b,c)=>cffIndex([new Bytes(64).int(ver).u8(0).int(full).u8(2).int(fam).u8(3).int(wt).u8(4).int5(a).u8(15).int5(b).u8(17).int5(priv.length).int5(c).u8(18).out.slice()]);
  const at=head.length+nameI.length+top(0,0,0).length+strI.length+gsub.length,o=new Bytes(at+cset.n+cs.length+16);
  for(const p of[head,nameI,top(at,at+cset.n,at+cset.n+cs.length),strI,gsub,cset.out,cs,priv])o.raw(p);
  return o.out;
}
function tableGPOS(kern){
  /* 左の字ごとにまとめ、1 つの部分表が 64KB を超えないように分ける */
  const by=new Map();for(const[l,r,v]of kern){if(!by.has(l))by.set(l,[]);by.get(l).push([r,v])}
  const subs=[];let cur=null;
  for(const l of[...by.keys()].sort((a,b)=>a-b)){const n=2+by.get(l).length*4;if(!cur||cur.n+n+4>60000)subs.push(cur={L:[],n:20});cur.L.push(l);cur.n+=n+4}
  const tabs=subs.map(({L})=>{
    const o=new Bytes(4096),sets=L.map(l=>{const a=by.get(l).sort((x,y)=>x[0]-y[0]),s=new Bytes(a.length*4+2).u16(a.length);for(const[r,v]of a)s.u16(r).u16(v);return s.out}),hd=10+L.length*2;
    let p=hd;o.u16(1).u16(hd+sets.reduce((n,s)=>n+s.length,0)).u16(4).u16(0).u16(L.length);for(const s of sets){o.u16(p);p+=s.length}for(const s of sets)o.raw(s);
    o.u16(1).u16(L.length);for(const l of L)o.u16(l);return o.out;
  });
  const SC=['DFLT','hani','kana','latn'],sl=new Bytes(80).u16(SC.length);SC.forEach((s,i)=>sl.tag(s).u16(2+SC.length*6+i*12));for(const _ of SC)sl.u16(4).u16(0).u16(0).u16(0xffff).u16(1).u16(0);
  const fl=new Bytes(16).u16(1).tag('kern').u16(8).u16(0).u16(1).u16(0);
  /* 部分表は、遠くにも置けるように Extension（種類 9）で指す */
  const ll=new Bytes(4096).u16(1).u16(4).u16(9).u16(0).u16(tabs.length),base=6+tabs.length*2;tabs.forEach((_,i)=>ll.u16(base+i*8));
  let q=tabs.length*8;tabs.forEach((t,i)=>{ll.u16(1).u16(2).u32(q-i*8);q+=t.length});for(const t of tabs)ll.raw(t);
  return new Bytes(ll.n+200).u32(0x10000).u16(10).u16(10+sl.n).u16(10+sl.n+fl.n).raw(sl.out).raw(fl.out).raw(ll.out).out;
}
/* 縦書きの字形への差し替え（vert と vrt2。中身は同じ） */
function tableGSUB(vert){
  const V=[...vert].sort((a,b)=>a[0]-b[0]),SC=['DFLT','hani','kana','latn'],sl=new Bytes(100).u16(SC.length);SC.forEach((s,i)=>sl.tag(s).u16(2+SC.length*6+i*14));for(const _ of SC)sl.u16(4).u16(0).u16(0).u16(0xffff).u16(2).u16(0).u16(1);
  const fl=new Bytes(32).u16(2).tag('vert').u16(14).tag('vrt2').u16(20);for(let i=0;i<2;i++)fl.u16(0).u16(1).u16(0);
  const ll=new Bytes(1024).u16(1).u16(4).u16(1).u16(0).u16(1).u16(8).u16(2).u16(6+V.length*2).u16(V.length);for(const[,g]of V)ll.u16(g);ll.u16(1).u16(V.length);for(const[g]of V)ll.u16(g);
  return new Bytes(ll.n+200).u32(0x10000).u16(10).u16(10+sl.n).u16(10+sl.n+fl.n).raw(sl.out).raw(fl.out).raw(ll.out).out;
}
function tableCmap(map){
  const seg=[],bmp=map.filter(m=>m[0]<0xffff),wide=bmp.length<map.length;
  const runs=(L,out)=>{for(const[c,g]of L){const s=out[out.length-1];if(s&&c===s.e+1&&g-c===s.d)s.e=c;else out.push({s:c,e:c,d:g-c})}return out};
  runs(bmp,seg);seg.push({s:0xffff,e:0xffff,d:1});
  const n=seg.length,lg=Math.floor(Math.log2(n)),sr=2**lg*2,f4=new Bytes(1024).u16(4).u16(16+n*8).u16(0).u16(n*2).u16(sr).u16(lg).u16(n*2-sr);
  for(const s of seg)f4.u16(s.e);f4.u16(0);for(const s of seg)f4.u16(s.s);for(const s of seg)f4.u16(s.d);for(const _ of seg)f4.u16(0);
  if(!wide)return new Bytes(f4.n+12).u16(0).u16(1).u16(3).u16(1).u32(12).raw(f4.out).out;
  const all=runs(map,[]),f12=new Bytes(1024).u16(12).u16(0).u32(16+all.length*12).u32(0).u32(all.length);for(const s of all)f12.u32(s.s).u32(s.e).u32(s.s+s.d);
  return new Bytes(f4.n+f12.n+20).u16(0).u16(2).u16(3).u16(1).u32(20).u16(3).u16(10).u32(20+f4.n).raw(f4.out).raw(f12.out).out;
}
function tableName(N){
  /* 太さ違いは、同じ家族の仲間として並ぶようにする。Bold は昔からの決まり（番号 1・2）で、Light は番号 16・17 で結び付ける。
     Light の番号 1 は 31 字までに収める（それより長いと、使えない Windows のアプリがある） */
  const st=N.style||'',lt=st&&st!=='Bold';
  const recs=[],put=(lang,fam)=>{for(const[id,s]of[[0,N.copy],[1,lt?fam.slice(0,30-st.length).trim()+' '+st:fam],[2,lt||!st?'Regular':st],[3,`${N.ver};${N.ps}`],[4,st?fam+' '+st:fam],[5,'Version '+N.ver],[6,N.ps],[9,N.by],[13,N.lic],[14,N.url],[16,lt?fam:''],[17,lt?st:'']])if(s)recs.push([lang,id,utf16(s)])};
  put(0x409,N.ascii);put(0x411,N.family);
  const o=new Bytes(1024).u16(0).u16(recs.length).u16(6+recs.length*12);let p=0;
  for(const[l,id,b]of recs){o.u16(3).u16(1).u16(l).u16(id).u16(b.length).u16(p);p+=b.length}for(const r of recs)o.raw(r[2]);return o.out;
}
/* 入れた字から決める、文字の範囲の印（OS/2 の ulUnicodeRange） */
const URANGE=[[0,0x20,0x7e],[1,0x80,0xff],[2,0x100,0x17f],[3,0x180,0x24f],[7,0x370,0x3ff],[9,0x400,0x52f],[29,0x1e00,0x1eff],[31,0x2000,0x206f],[33,0x20a0,0x20cf],[35,0x2100,0x214f],[36,0x2150,0x218f],[37,0x2190,0x21ff],[38,0x2200,0x22ff],[42,0x2460,0x24ff],[43,0x2500,0x257f],[45,0x25a0,0x25ff],[46,0x2600,0x26ff],[47,0x2700,0x27bf],[48,0x3000,0x303f],[49,0x3040,0x309f],[50,0x30a0,0x30ff],[54,0x3200,0x32ff],[55,0x3300,0x33ff],[59,0x4e00,0x9fff],[59,0x3400,0x4dbf],[59,0x20000,0x3ffff],[57,0x10000,0x10ffff],[61,0xf900,0xfaff],[68,0xff00,0xffef]];
function makeOTF(F){
  const{names:N,glyphs}=F,map=glyphs.flatMap((g,i)=>g.cps.map(c=>[c,i])).sort((a,b)=>a[0]-b[0]),cps=map.map(m=>m[0]);
  const bs=glyphs.map(g=>{const b=bboxOf(g.c);return b&&[Math.floor(b[0]+g.dx),Math.floor(b[1]),Math.ceil(b[2]+g.dx),Math.ceil(b[3])]}),all=bs.filter(Boolean),ext=[Math.min(...all.map(b=>b[0])),Math.min(...all.map(b=>b[1])),Math.max(...all.map(b=>b[2])),Math.max(...all.map(b=>b[3]))];
  const maxA=Math.max(...glyphs.map(g=>g.adv)),sec=t=>Math.floor(t/1000)+2082844800,vnum=Math.round(parseFloat(N.ver)*65536),n=glyphs.length;
  const hOf=c=>{const i=map.find(m=>m[0]===c.codePointAt(0));return i&&bs[i[1]]?bs[i[1]][3]:0};
  const ur=[0,0,0,0];for(const[b,a,z]of URANGE)if(cps.some(c=>c>=a&&c<=z))ur[b>>5]|=1<<(b&31);
  const kana=cps.some(c=>c>=0x3041&&c<=0x30fa),latin=cps.some(c=>(c>=0x41&&c<=0x5a)||(c>=0x61&&c<=0x7a)),cpr=(latin?1:0)|(kana?1<<17:0);
  const T={'CFF ':tableCFF(glyphs,N),cmap:tableCmap(map),name:tableName(N)};
  if(F.kern&&F.kern.length)T.GPOS=tableGPOS(F.kern);
  T.head=new Bytes(54).u32(0x10000).u32(vnum).u32(0).u32(0x5f0f3cf5).u16(3).u16(1000).u64(sec(F.made)).u64(sec(F.now)).u16(ext[0]).u16(ext[1]).u16(ext[2]).u16(ext[3]).u16(N.style==='Bold'?1:0).u16(8).u16(2).u16(0).u16(0).out;
  T.hhea=new Bytes(36).u32(0x10000).u16(EM.top).u16(EM.bottom).u16(0).u16(maxA).u16(ext[0]).u16(Math.min(...bs.map((b,i)=>b?glyphs[i].adv-b[2]:0))).u16(ext[2]).u16(1).u16(0).u16(0).u32(0).u32(0).u16(0).u16(n).out;
  T.hmtx=glyphs.reduce((o,g,i)=>o.u16(g.adv).u16(bs[i]?bs[i][0]:0),new Bytes(n*4)).out;
  /* 縦書きの寸法。どの字も、送りは 1000、原点は枠の上端（880） */
  if(F.vert){
    const tsb=bs.map(b=>b?EM.asc-b[3]:0),H=bs.map(b=>b?b[3]-b[1]:0);if(F.vert.length)T.GSUB=tableGSUB(F.vert);
    T.vhea=new Bytes(36).u32(0x11000).u16(500).u16(-500).u16(0).u16(1000).u16(Math.min(...tsb)).u16(Math.min(...tsb.map((t,i)=>bs[i]?1000-t-H[i]:0))).u16(Math.max(...tsb.map((t,i)=>t+H[i]))).u16(0).u16(1).u16(0).u32(0).u32(0).u16(0).u16(n).out;
    T.vmtx=tsb.reduce((o,t)=>o.u16(1000).u16(t),new Bytes(n*4)).out;T.VORG=new Bytes(8).u16(1).u16(0).u16(EM.asc).u16(0).out;
  }
  T.maxp=new Bytes(6).u32(0x5000).u16(n).out;
  T.post=new Bytes(32).u32(0x30000).u32(0).u16(-100).u16(50).u32(0).u32(0).u32(0).u32(0).u32(0).out;
  T['OS/2']=new Bytes(96).u16(4).u16(Math.round(glyphs.reduce((s,g)=>s+g.adv,0)/n)).u16(N.wt||400).u16(5).u16(0).u16(650).u16(600).u16(0).u16(75).u16(650).u16(600).u16(0).u16(350).u16(50).u16(300).u16(0).raw(new Uint8Array(10)).u32(ur[0]).u32(ur[1]).u32(ur[2]).u32(ur[3]).tag('    ').u16(N.style==='Bold'?0x20:0x40).u16(Math.min(0xffff,cps[0])).u16(Math.min(0xffff,cps[cps.length-1])).u16(EM.asc).u16(EM.desc).u16(0).u16(EM.top).u16(-EM.bottom).u32(cpr).u32(0).u16(Math.max(0,hOf('x'))).u16(Math.max(0,hOf('H'))).u16(0).u16(32).u16(F.kern&&F.kern.length?2:1).out;
  const tags=Object.keys(T).sort((a,b)=>a<b?-1:1),nt=tags.length,lg=Math.floor(Math.log2(nt)),hd=12+nt*16,size=tags.reduce((s,t)=>s+((T[t].length+3)&~3),hd),o=new Bytes(size);
  const sum=(b,a,z)=>{let s=0;for(let i=a;i<z;i+=4)s=(s+((b[i]<<24|b[i+1]<<16|b[i+2]<<8|b[i+3])>>>0))>>>0;return s};
  o.tag('OTTO').u16(nt).u16(16*2**lg).u16(lg).u16(nt*16-16*2**lg);
  const body=new Uint8Array(size-hd);let p=0,hp=0;
  for(const t of tags){body.set(T[t],p);const e=p+((T[t].length+3)&~3);if(t==='head')hp=hd+p;o.tag(t).u32(sum(body,p,e)).u32(hd+p).u32(T[t].length);p=e}
  o.raw(body);const adj=(0xb1b0afba-sum(o.b,0,size))>>>0;o.b[hp+8]=adj>>>24;o.b[hp+9]=adj>>>16;o.b[hp+10]=adj>>>8;o.b[hp+11]=adj;
  return o.b.slice(0,size);
}
