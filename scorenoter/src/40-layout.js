/* =========================================================
   組版：楽譜 → 描く命令の一覧
   命令（単位は譜線の間隔 sp、y は下向き、段のいちばん上の線が 0）
     ["g",記号,x,y,倍率] ["l",x1,y1,x2,y2,太さ] ["r",x,y,幅,高さ] ["p",[["M",x,y],["C",…],["Z"]]]
     ["t",文字,x,y,大きさ,寄せ 0〜1,書体 "b"・"i"] ["d",…] は破線の "l"
   ========================================================= */
const PAGES={A4:[210,297],A5:[148,210],B4:[257,364],B5:[182,257],A3:[297,420],Letter:[215.9,279.4]};
const GW=k=>GLYPHS[k][0]/250,GX1=k=>GLYPHS[k][3]/250,GTOP=k=>GLYPHS[k][2]/250,GBOT=k=>GLYPHS[k][4]/250;
const LW={staff:.13,stem:.12,leger:.16,bar:.16,thick:.5,beam:.5,hair:.16};
const FONTS={mincho:'"Times New Roman","Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif',gothic:'"Zen Kaku Gothic New","Yu Gothic","Hiragino Sans","Noto Sans JP",sans-serif'};
const cssFont=(size,st,fam)=>`${/i/.test(st||"")?"italic ":""}${/b/.test(st||"")?"700 ":"400 "}${size}px ${FONTS[fam]||FONTS.mincho}`;
/* 文字の幅（大きさ 1 あたり）。画面のない所ではおおよその値 */
const textW=(()=>{const cache=new Map();let cx;return(s,st,fam)=>{const k=(st||"")+"|"+fam+"|"+s;let v=cache.get(k);if(v!=null)return v;
  if(typeof document==="undefined"){v=0;for(const c of s)v+=c.charCodeAt(0)>0x2e7f?1:.5}else{cx=cx||document.createElement("canvas").getContext("2d");cx.font=cssFont(100,st,fam);v=cx.measureText(s).width/100}
  if(cache.size>8000)cache.clear();cache.set(k,v);return v}})();

const KEY_Y={s:[0,1.5,-.5,1,2.5,.5,2],f:[2,.5,2.5,1,3,1.5,3.5],sT:[3,1,2.5,.5,2,0,1.5]};
function keyOps(key,clef,x,ops,nat){const n=Math.abs(key),sh=key>0,c=CLEFS[clef],off=mod(c.top-38,7)===0?0:mod(c.top-26,7)===0?1:clef==="C"?.5:-.5,Y=sh&&clef==="T"?KEY_Y.sT.map(v=>v+.5):sh?KEY_Y.s:KEY_Y.f,g=nat?"natural":sh?"sharp":"flat";
  for(let i=0;i<n;i++){ops.push(["g",g,x,Y[i]+off,1]);x+=nat?.75:sh?1:.92}return x}
const keyW=(key,nat)=>Math.abs(key)*(nat?.75:key>0?1:.92);
const digitsW=n=>String(n).split("").reduce((a,d)=>a+GW("ts"+d),0);
const tsW=ts=>ts.sym?1.75:Math.max(digitsW(ts.n),digitsW(ts.d));
function tsOps(ts,x,ops){if(ts.sym){ops.push(["g",ts.sym==="cut"?"tsCut":"tsC",x,2,1]);return}const w=tsW(ts);for(const[v,y]of[[ts.n,1],[ts.d,3]]){let q=x+(w-digitsW(v))/2;for(const d of String(v)){ops.push(["g","ts"+d,q,y,1]);q+=GW("ts"+d)}}}
/* コードネーム。♯ と ♭ は楽譜の記号で描く。戻り値は右端 */
function chordOps(s,x,y,z,fam,ops){let buf="";const flush=()=>{if(buf){if(ops)ops.push(["t",buf,x,y,z,0,"b"]);x+=textW(buf,"b",fam)*z;buf=""}};
  for(let i=0;i<s.length;i++){const c=s[i],p=s[i-1]||"",sharp=c==="#"||c==="♯",flat=c==="♭"||c==="b"&&(/[A-G]/.test(p)||/\d/.test(s[i+1]||""));if(!sharp&&!flat){buf+=c;continue}flush();const g=sharp?"sharp":"flat",k=z*.3;if(ops)ops.push(["g",g,x+.05*z,y-(sharp?.36:.2)*z,k]);x+=(GX1(g)*k)+.1*z}
  flush();return x}
const DYN_G={p:"dynP",m:"dynM",f:"dynF",r:"dynR",s:"dynS",z:"dynZ"},dynW=s=>[...s].reduce((a,c)=>a+GW(DYN_G[c]),0);
const DOT_HEAD={1:"head1",2:"head2"},headG=d=>DOT_HEAD[d]||"head4";

/* 連桁のまとまり。棒の付いた音の並びを返す */
function beamGroups(V,ts,cap){
  const beat=WHOLE/4,comp=isCompound(ts),all8=(a,b)=>V.every(c=>c.t+c.dur<=a+1||c.t>=b-1||(c.d===8&&!c.dots&&!c.rest&&!c.tu));
  let W=[];const step=s=>{for(let t=0;t<cap;t+=s)W.push(t)};
  if(comp)step(WHOLE/ts.d*3);else if(ts.d===8&&ts.n===3)W=[0];else if(ts.d===8&&ts.n%2){const n=ts.n,pat=n===5?[3,2]:n===7?[2,2,3]:[2];let t=0,i=0;while(t<cap){W.push(t);t+=pat[i++%pat.length]*WHOLE/8}}
  else if(ts.d<=4&&(ts.n*4/ts.d)%2===0){for(let t=0;t<cap;t+=beat*2){W.push(t);if(!all8(t,t+beat*2))W.push(t+beat)}}
  else if(ts.n===3&&ts.d===4&&all8(0,cap)&&V.length===6)W=[0];else step(beat);
  const win=t=>{let i=0;while(i+1<W.length&&W[i+1]<=t+1)i++;return i},out=[];let cur=null,lw=-1;
  for(const c of V){const ok=!c.rest&&c.d>=8;if(!ok){cur=null;continue}const w=win(c.t);if(cur&&c.e.bm!=="break"&&(w===lw||c.e.bm==="join"))cur.push(c);else{cur=[c];out.push(cur)}lw=w}
  return out.filter(g=>g.length>1);
}

/* 段の上下の輪郭 */
class Sky{constructor(w,h=4){this.h=h;this.n=Math.ceil(w*2)+4;this.t=new Float32Array(this.n);this.b=new Float32Array(this.n).fill(h)}
  r(x0,x1){return[clamp(Math.floor(x0*2),0,this.n-1),clamp(Math.ceil(x1*2),0,this.n-1)]}
  add(x0,x1,y0,y1){const[a,b]=this.r(x0,x1);for(let i=a;i<=b;i++){if(y0<this.t[i])this.t[i]=y0;if(y1>this.b[i])this.b[i]=y1}}
  top(x0,x1){const[a,b]=this.r(x0,x1);let v=0;for(let i=a;i<=b;i++)if(this.t[i]<v)v=this.t[i];return v}
  bot(x0,x1){const[a,b]=this.r(x0,x1);let v=this.h;for(let i=a;i<=b;i++)if(this.b[i]>v)v=this.b[i];return v}}

/* TAB の段の、線の間隔と高さ */
const TG=1.45,staffH=f=>f.tab?(f.tab.length-1)*TG:4;
/* TAB の段：上の五線の音から、弦とフレットの数字だけを作る */
function prepTab(S,ix,mi,f,pos){const nums=[],cols=[];S.measures[mi].st[f.part.id][f.si].v.forEach((L,vi)=>{if(!L)return;let t=0;for(const e of L){const dur=evTicks(e,ix.at[mi].cap);if(e.n){const o=ix.map.get(e.id),pv=ix.seq[o.k][o.i-1],list=[];e.n.forEach((n,i)=>{const q=pos.get(n),tied=pv&&pv.e.n&&pv.e.n.some(z=>z.t&&midiOf(z)===midiOf(n));if(q&&!tied)list.push({n:i,s:q[0],txt:String(q[1])})});
      const gr=(e.gr||[]).map((g,k)=>({n:-1-k,q:pos.get(g)})).filter(g=>g.q).map(g=>({n:g.n,s:g.q[0],txt:String(g.q[1])}));if(list.length||gr.length){nums.push({id:e.id,t,mi,list,gr});cols.push({t,L:gr.length*1.3,R:1.4,cs:[]})}}t+=dur}});
  return{f,clef:"TAB",key:0,T:{d:0,c:0,key:0},V:[],two:false,cols,nums}}

const GZ=.66;/* 前打音の大きさ */
/* 小節 1 つ・段 1 つ分の音符を、横の位置を決める前まで整える */
function prepCell(S,ix,mi,f,concert,tsum){
  const{pi,si,part}=f,A=ix.at[mi],T=dispTr(part,A.key,concert),clef=clefAt(S,part,si,mi),top=CLEFS[clef].top,vs=S.measures[mi].st[part.id][si].v,two=!!vs[1],dr=isDrum(part),V=[],all=[],slots=new Map(),state=new Map();
  vs.forEach((L,vi)=>{const row=[];let t=0;for(const e of L){const dur=evTicks(e,A.cap),c={e,id:e.id,mi,vi,two,t,dur,d:e.d,dots:e.dots||0,tu:e.tu,rest:!!e.r,mr:!!e.mr,dx:0,hw:e.r?0:GW(headG(e.d))};
      const oc=ix.oct.length?octOf(ix,pi,si,A.abs+t):0,at=n=>{const w=toDisp(n,T);if(dr)w.p=nearDrum(w.p);w.p-=oc;return{w,y:(top-w.p)/2,n}};
      if(e.n){c.notes=e.n.map((n,i)=>({...at(n),i,...(dr?{dr:drumInfo(n)}:{})})).sort((a,b)=>b.y-a.y);if(e.gr)c.grs=e.gr.map((g,k)=>({...at(g),k,...(dr?{dr:drumInfo(g)}:{})}))}
      row.push(c);all.push(c);t+=dur}V.push(row)});
  all.sort((a,b)=>a.t-b.t||a.vi-b.vi);
  for(const c of all){
    if(c.notes){const o=ix.map.get(c.id),pv=ix.seq[o.k][o.i-1];c.prev=pv&&tiedFrom(pv.e,c.e)?pv.e:null;
      if(!dr)for(const g of c.grs||[]){const cur=state.has(g.w.p)?state.get(g.w.p):keyAlter(g.w.p,T.key);if(g.w.a!==cur)g.acc={"-2":"dflat","-1":"flat","0":"natural","1":"sharp","2":"dsharp"}[g.w.a];state.set(g.w.p,g.w.a)}
      if(!dr)for(const n of c.notes){const cur=state.has(n.w.p)?state.get(n.w.p):keyAlter(n.w.p,T.key),tied=c.prev&&c.prev.n.some(q=>q.t&&midiOf(q)===midiOf(n.n));
        if(n.n.ac||!tied&&n.w.a!==cur)n.acc={"-2":"dflat","-1":"flat","0":"natural","1":"sharp","2":"dsharp"}[n.w.a];if(!tied||state.has(n.w.p)||o.t>0)state.set(n.w.p,n.w.a)}
      const lo=c.notes[0].y,hi=c.notes[c.notes.length-1].y;c.lo=lo;c.hi=hi;c.up=c.e.stem?c.e.stem==="up":two||dr?c.vi===0:lo-2>2-hi}
    if(!c.mr){if(!slots.has(c.t))slots.set(c.t,[]);slots.get(c.t).push(c)}
  }
  V.forEach(row=>{for(const g of beamGroups(row,A.ts,A.cap)){const lo=Math.max(...g.map(c=>c.lo)),hi=Math.min(...g.map(c=>c.hi)),fix=g.find(c=>c.e.stem),up=fix?fix.e.stem==="up":two||dr?g[0].vi===0:lo-2>2-hi;g.forEach((c,i)=>{c.up=up;c.beam=g;c.bi=i})}
    const by=new Map();for(const c of row)if(c.tu){if(!by.has(c.tu.i))by.set(c.tu.i,[]);by.get(c.tu.i).push(c)}row.tuplets=[...by.values()]});
  /* 同じ拍の音：符頭のずれ、声部のずれ、臨時記号の列、左右の幅 */
  const cols=[];
  for(const[t,cs]of slots){let L=0,R=0;const chords=cs.filter(c=>c.notes);
    for(const c of chords){let pr=null,pd=false;const seq=c.up||c.d===1?c.notes:[...c.notes].reverse();for(const n of seq){n.off=pr!=null&&Math.abs(n.y-pr)<.75&&!pd?(c.up||c.d===1?1:-1):0;pd=n.off!==0;pr=n.y}}
    if(chords.length===2){const[a,b]=chords[0].vi<chords[1].vi?chords:[chords[1],chords[0]],gap=b.hi-a.lo,same=gap===0&&a.notes.length&&(a.d>=4)===(b.d>=4)&&(a.d>=4||a.d===b.d)&&a.dots===b.dots;if(gap<1&&!same)b.dx=gap===.5?a.hw-.12:a.hw+.25}
    const acc=[];for(const c of chords)for(const n of c.notes){if(n.off<0)L=Math.max(L,c.hw-c.dx);R=Math.max(R,c.dx+c.hw*(n.off>0?2:1));if(n.acc)acc.push(n)}
    acc.sort((a,b)=>a.y-b.y);const ac=[];
    for(const n of acc){const w=GX1(n.acc)+(n.n.ac==="paren"?1.15:0);n.accW=w;let k=ac.findIndex(q=>q.every(m=>Math.abs(m.y-n.y)>=(n.acc==="flat"||m.acc==="flat"?2.3:2.8)));if(k<0){k=ac.length;ac.push([])}ac[k].push(n)}
    let ax=L+.25;for(const q of ac){const w=Math.max(...q.map(n=>n.accW));for(const n of q)n.accX=-ax-n.accW;ax+=w+.18}if(ac.length)L=ax;
    let dr=0;for(const c of cs){if(c.rest){const g="rest"+c.d;c.rg=g;R=Math.max(R,GW(g))}}
    for(const c of cs){c.dotX=Math.max(R,c.dx+c.hw)+.35;if(c.dots)dr=Math.max(dr,c.dotX+c.dots*.55);if(c.notes&&c.up&&!c.beam&&c.d>=8){dr=Math.max(dr,c.dx+c.hw+1);if(c.dots&&c.hi-3<c.lo)c.dotX=Math.max(c.dotX,c.dx+c.hw+.35)}}
    R=Math.max(R,dr);if(chords.some(c=>c.e.ar&&c.e.ar.includes("arpeggio"))){for(const c of chords)c.arpX=-L-1.05;L+=1.15}
    /* 前打音は、臨時記号の左に小さく並べる */
    for(const c of chords)if(c.grs){let gx=-L-.35;for(const g of[...c.grs].reverse()){gx-=GW("head4")*GZ;g.x=gx;if(g.acc){const w=GX1(g.acc)*GZ+.12;gx-=w;g.ax=gx}gx-=.32}L=-gx}
    if(chords.some(c=>c.e.ar&&c.e.ar.includes("breath")))R+=1;
    cols.push({t,L,R,cs})}
  return{f,clef,key:T.key,T,V,two,cols};
}

/* page：用紙の代わりの大きさ [幅, 高さ]（mm）。楽譜動画で使う */
function layoutScore(S,{parts=null,scroll=false,concert=false,page=null}={}){
  const O=S.layout,sp=O.staff/4,fam=O.font,ix=buildIndex(S),at=ix.at,M=S.measures,nM=M.length;
  let F=flatStaves(S);if(parts)F=F.filter(f=>parts.includes(f.pi));if(!F.length)F=flatStaves(S);
  F=F.flatMap(f=>f.part.tab&&TABS[f.part.inst]&&f.si===f.part.staves-1?[f,{...f,tab:TABS[f.part.inst]}]:[f]);const tabs=new Map();for(const f of F)if(f.tab)tabs.set(f.pi,tabPos(S,ix,f.pi));
  let[pw,ph]=page||PAGES[O.page]||PAGES.A4;if(O.land&&!page)[pw,ph]=[ph,pw];const mar=O.margin;
  /* 1. 小節の中身と柱 */
  const P=M.map((m,mi)=>{
    const cells=F.map(f=>f.tab?prepTab(S,ix,mi,f,tabs.get(f.pi)):prepCell(S,ix,mi,f,concert)),A=at[mi],by=new Map();
    cells.forEach(c=>c.cols.forEach(k=>{const o=by.get(k.t)||{t:k.t,L:0,R:0};o.L=Math.max(o.L,k.L);o.R=Math.max(o.R,k.R);by.set(k.t,o)}));
    const cols=[...by.values()].sort((a,b)=>a.t-b.t),pos=new Map(cols.map((c,i)=>[c.t,i]));
    cols.forEach((c,i)=>{const nx=cols[i+1],dt=(nx?nx.t:A.cap)-c.t;c.ideal=4.1*O.density*Math.sqrt(dt/PPQ);c.min=c.R+(nx?nx.L+.35:.7)});
    /* 歌詞とコードネームが隣とぶつからない幅 */
    cells.forEach(c=>{const last={};for(const row of c.V)for(const k of row){const i=pos.get(k.t);if(i==null)continue;const fit=(key,l,r)=>{const q=last[key];if(q){let sum=0;for(let j=q.i;j<i;j++)sum+=cols[j].min;const need=q.r+l-sum;if(need>0)cols[i-1].min+=need}last[key]={i,r}};
        (k.e.ly||[]).forEach((v,n)=>{if(v){const w=textW(v.t,"",fam)*2.1/2;fit("l"+n,w-.6,w+.6+(v.h?.9:.45))}});if(k.e.ch)fit("c",0,chordOps(transposeChord(k.e.ch,c.T.d,c.T.c),0,0,2.5,fam)+.6)}
      for(const key in last){const q=last[key];let sum=0;for(let j=q.i;j<cols.length;j++)sum+=cols[j].min;if(q.r-.6>sum)cols[cols.length-1].min+=q.r-.6-sum}});
    const lead=cols.length?.9+cols[0].L:0,base=cols.length?0:Math.max(6,5.5*Math.sqrt(A.cap/WHOLE)*O.density*1.4),minBase=cols.length?0:4.5;
    return{mi,A,cells,cols,lead,base,minBase};
  });
  /* 長休符：何も書いていない小節が続くところを、1 小節の幅にまとめる */
  if(O.mrest===2||O.mrest===1&&parts&&parts.length===1&&S.parts.length>1){
    const empty=mi=>P[mi].cells.every(c=>!c.cols.length&&c.V.every(r=>r.every(q=>q.mr&&!q.e.ch&&!q.e.dy&&!q.e.tx&&!(q.e.ar&&q.e.ar.length)))),tp=S.spans.filter(s=>SPAN_FAM[s.type]==="tempo").map(s=>[ix.map.get(s.a),ix.map.get(s.b)]).filter(q=>q[0]&&q[1]),slow=mi=>tp.some(([a,b])=>a.abs<at[mi].abs+at[mi].cap-1&&b.abs+b.dur>at[mi].abs+1);
    const joins=mi=>{const m=M[mi],q=M[mi-1];return m.key==null&&!m.ts&&!m.tempo&&!m.rs&&!m.reh&&!m.len&&!["segno","coda"].includes(m.mark)&&JSON.stringify(m.vo||[])===JSON.stringify(q.vo||[])&&!q.re&&!q.bl&&!q.brk&&!q.jump&&!["fine","tocoda"].includes(q.mark)&&P[mi].cells.every((c,i)=>c.clef===P[mi-1].cells[i].clef)};
    for(let i=0;i<nM;){let j=i;if(empty(i)&&!slow(i))while(j+1<nM&&empty(j+1)&&!slow(j+1)&&joins(j+1))j++;const n=j-i+1;if(n>1){Object.assign(P[i],{multi:n,lead:0,base:11,minBase:9});for(let k=i;k<=j;k++){if(k>i)Object.assign(P[k],{hid:true,lead:0,base:0,minBase:0});if(k<j)P[k].join=true}}i=j+1}}
  const bodyW=(p,k)=>p.lead+(p.cols.length?p.cols.reduce((a,c)=>a+Math.max(c.min,c.ideal*k),0):Math.max(p.minBase,p.base*k));
  const keyAtF=(mi,i)=>P[mi].cells[i].key,maxKey=(mi,nat)=>Math.max(...F.map((_,i)=>nat?keyW(keyAtF(mi-1,i),1):keyW(keyAtF(mi,i))));
  const chg=mi=>mi>0&&mi<nM?{key:M[mi].key!=null&&at[mi].key!==at[mi-1].key,ts:!!M[mi].ts}:{key:mi===0,ts:mi===0};
  /* 小節の頭に出す記号の幅。start は組段の頭 */
  const headParts=(mi,start)=>{const c=chg(mi),q=[];if(start){q.push(["clef",3.35]);const w=maxKey(mi);if(w)q.push(["key",w+.6]);if(c.ts)q.push(["ts",tsW(at[mi].ts)+.7]);if(M[mi].rs)q.push(["rs",1.7])}
    else{if(c.key){const nat=F.every((_,i)=>keyAtF(mi,i)===0);q.push(["pad",.8],[nat?"nat":"key",(nat?maxKey(mi,1):maxKey(mi))+.5])}if(c.ts)q.push(["pad",c.key?0:.8],["ts",tsW(at[mi].ts)+.6]);if(M[mi].rs&&q.length)q.push(["rs",1.7])}return q};
  const sumW=q=>q.reduce((a,x)=>a+x[1],0),clefChg=mi=>mi>0&&mi<nM&&F.some((f,i)=>P[mi].cells[i].clef!==P[mi-1].cells[i].clef);
  const barKind=(mi,end)=>{if(P[mi].join)return"none";const m=M[mi],n=M[mi+1],s=!end&&n&&n.rs&&!headParts(mi+1,false).length;return m.re?(s?"RS":"R"):s?"S":m.bl||(n&&(chg(mi+1).key||n.rs&&end)?"double":"single")};
  const BW={single:.16,none:0,dashed:.16,double:.7,final:1.1,R:1.75,S:1.75,RS:2.9};
  const tailW=(mi,end)=>{let w=BW[barKind(mi,end)];if(clefChg(mi+1))w+=2.6;if(end&&mi+1<nM){const c=chg(mi+1);if(c.key)w+=1+maxKey(mi+1);if(c.ts)w+=1+tsW(at[mi+1].ts)}return w};
  /* 2. 組段に分ける */
  const one=F.filter(f=>!f.tab).length===1,names=O.names&&!one?F.reduce((a,f)=>f.si?a:Math.max(a,textW(f.part.name,"",fam)*2),0)+1:0,abbr=O.names&&!one?F.reduce((a,f)=>f.si?a:Math.max(a,textW(f.part.abbr,"",fam)*2),0)+1:0;
  const groups=[];F.forEach((f,i)=>{const g=INST[f.part.inst].group,l=groups[groups.length-1];if(l&&l.g===g&&g!=="鍵盤")l.b=i;else groups.push({g,a:i,b:i})});
  const brk=groups.filter(g=>F[g.a].pi!==F[g.b].pi),braces=[];F.forEach((f,i)=>{if(f.si===1)braces.push(i-1)});const symW=one?0:(braces.length?1.2:0)+(brk.length?1.2:0);
  const avail=k=>(pw-2*mar)/sp-(k?abbr:names)-symW,sys=[];let i0=0;
  while(i0<nM){const W=scroll?1e9:avail(sys.length);let i=i0,mid=sumW(headParts(i0,true)),nat=mid,small=mid;
    while(i<nM){const h=i>i0?sumW(headParts(i,false)):0,p=P[i],t=tailW(i,true);if(i>i0&&!scroll&&!p.hid&&(small+h+bodyW(p,.82)+t>W||O.perSys&&i-i0>=O.perSys))break;
      const q=h+tailW(i,false);nat+=q+bodyW(p,1);small+=q+bodyW(p,.82);i++;if(!scroll&&M[i-1].brk)break}
    sys.push({a:i0,b:i-1,W,nat});i0=i}
  /* 3. 組段ごとに描く */
  const evBox=new Map(),chordAt=new Map(),R={pages:[],sys:[],ev:evBox,sp,F,at};
  const spansA=S.spans.map(s=>({s,a:ix.map.get(s.a),b:ix.map.get(s.b)})).filter(q=>q.a&&q.b);
  function layoutSystem(Y){
    const ind=scroll?names+symW+(one?0:.5):(Y.i?abbr:names)+symW,fixed=k=>{let w=0;for(let m=Y.a;m<=Y.b;m++)w+=sumW(headParts(m,m===Y.a))+bodyW(P[m],k)+tailW(m,m===Y.b);return w};
    let k=1;if(!scroll){const last=Y.b===nM-1&&!O.perSys&&fixed(1)<Y.W*.7;if(!last){let lo=.2,hi=12;for(let i=0;i<26;i++){k=(lo+hi)/2;fixed(k)>Y.W?hi=k:lo=k}k=lo}}
    Y.ind=ind;Y.w=fixed(k);Y.bars=[];
    const st=F.map((f,i)=>({f,i,sky:new Sky(ind+Y.w+4,staffH(f)),G:[]})),bars=[],W=ind+Y.w;
    const grp=(s,id,n,ops,cls)=>{const g={id,n,ops,cls};s.G.push(g);return g};
    let x=ind;
    for(let mi=Y.a;mi<=Y.b;mi++){
      const p=P[mi],start=mi===Y.a,end=mi===Y.b,hp=headParts(mi,start),x0=x;let h=x;if(start)h+=.6;
      for(const[t,w]of hp){st.forEach((s,i)=>{const c=p.cells[i],ops=[];if(s.f.tab){if(t==="clef"){const m=staffH(s.f)/2;["T","A","B"].forEach((z,k)=>ops.push(["t",z,h+1.2,m+(k-1)*1.75+.68,2,.5,"b"]))}}else if(t==="clef"){const C=CLEFS[c.clef];ops.push(["g",C.g,h,C.y,1]);s.sky.add(h,h+2.8,C.y+GTOP(C.g),C.y+GBOT(C.g))}else if(t==="key")keyOps(c.key,c.clef,h,ops);else if(t==="nat")keyOps(keyAtF(mi-1,i),c.clef,h,ops,true);else if(t==="ts")tsOps(at[mi].ts,h,ops);if(ops.length)grp(s,null,null,ops,t==="pad"?"":"bar-"+t)});if(t==="rs")bars.push({kind:"S",x:h-.2});h+=w-(t==="clef"&&start?.6:0)}
      if(start&&!hp.some(q=>q[0]==="clef"))h+=0;
      const bx=h;let cx=h+p.lead;p.cols.forEach(c=>{c.x=cx;cx+=Math.max(c.min,c.ideal*k)});const xe=p.cols.length?cx:h+Math.max(p.minBase,p.base*k);
      p.cells.forEach((c,i)=>{const cm=new Map(p.cols.map(q=>[q.t,q.x]));if(p.multi||p.hid)return drawRests(st[i],c,p,bx,xe,grp);if(c.nums)return drawTab(st[i],c,cm,grp);for(const row of c.V)for(const q of row)q.x=q.mr?(bx+xe)/2-GW("rest1")/2:cm.get(q.t);drawCell(st[i],c,grp)});
      /* 小節の終わり：小さな音部記号、小節線、組段の終わりの予告 */
      x=xe;if(clefChg(mi+1)){st.forEach((s,i)=>{const a=p.cells[i].clef,b=P[mi+1].cells[i].clef;if(a!==b)grp(s,null,null,[["g",CLEFS[b].g,x+.3,CLEFS[b].y,.75]])});x+=2.6}
      const kind=barKind(mi,end);bars.push({kind,x,mi});x+=BW[kind];const xb=x;
      if(end&&mi+1<nM){const c=chg(mi+1);if(c.key){const nat=F.every((_,i)=>keyAtF(mi+1,i)===0);x+=.7;st.forEach((s,i)=>{const ops=[];if(s.f.tab)return;nat?keyOps(keyAtF(mi,i),P[mi+1].cells[i].clef,x,ops,true):keyOps(keyAtF(mi+1,i),P[mi+1].cells[i].clef,x,ops);grp(s,null,null,ops)});x+=maxKey(mi+1)+.3}if(c.ts){x+=.7;st.forEach(s=>{const ops=[];if(!s.f.tab)tsOps(at[mi+1].ts,x,ops);grp(s,null,null,ops)});x+=tsW(at[mi+1].ts)+.3}}
      Y.bars.push({mi,x0,x1:xb,bx,xe,cap:at[mi].cap,cols:p.cols.map(c=>({t:c.t,x:c.x}))});
    }
    /* まとめた小節は、幅を等分して持つ（再生の線と、クリックした小節のため） */
    for(let i=0;i<Y.bars.length;i++){const n=P[Y.bars[i].mi].multi;if(!n)continue;const a=Y.bars[i],z=Y.bars[i+n-1],X0=a.bx,w=a.xe-X0,x1=z.x1;for(let j=0;j<n;j++){const b=Y.bars[i+j];b.bx=X0+w*j/n;b.xe=X0+w*(j+1)/n;if(j)b.x0=b.bx;b.x1=j<n-1?b.xe:x1}}
    const right=x;st.forEach((s,i)=>{if(s.f.tab)return;drawTies(s,i,Y,grp,right);drawSlurs(s,i,Y,grp,right);P.slice(Y.a,Y.b+1).forEach(p=>p.cells[i].V.forEach(row=>row.tuplets.forEach(t=>drawTuplet(s,t,grp))));/* フェルマータはスラーの外 */each(i,Y,q=>{if(q.e.ar&&q.e.ar.includes("fermata"))drawArts(s,q,grp,true)});drawBelow(s,i,Y,grp,right);drawOct(s,Y,grp,right);if(!st.slice(i+1).some(z=>z.f.pi===s.f.pi&&!z.f.tab))drawPed(s,Y,grp,right);drawAbove(s,i,Y,grp)});
    drawSystemText(st[0],Y,grp,right);
    /* 段の縦の位置 */
    let y=0;const ys=st.map((s,i)=>{if(i){const u=st[i-1].sky,v=s.sky;let need=0;const hp=staffH(st[i-1].f);for(let j=0;j<u.n;j++)need=Math.max(need,u.b[j]-hp-v.t[j]);y+=hp+Math.max(s.f.tab?2.6:O.staffGap,need+.9)}return y});
    st.forEach(s=>{const o=[],n=s.f.tab?s.f.tab.length:5,g=s.f.tab?TG:1;for(let l=0;l<n;l++)o.push(["l",ind,l*g,right,l*g,LW.staff]);const K=s.G.filter(g=>g.knock).map(g=>g.knock);if(K.length){o.length=0;for(let l=0;l<n;l++){let x=ind;for(const k of K.filter(k=>Math.abs(k[1]+.3-l*g)<.2).sort((a,b)=>a[0]-b[0])){if(k[0]>x)o.push(["l",x,l*g,k[0],l*g,LW.staff]);x=Math.max(x,k[0]+k[2])}if(x<right)o.push(["l",x,l*g,right,l*g,LW.staff])}}s.G.unshift({ops:o,cls:"staff"})});
    /* 小節線と左端の線・かっこ */
    const B=[],vs=[],lastOf=i=>{while(F[i+1]&&F[i+1].pi===F[i].pi)i++;return i},foot=i=>ys[i]+staffH(F[i]),LS_=st.length-1;F.forEach((f,i)=>{if(f.si===0&&!f.tab||i===0)vs.push([ys[i],foot(lastOf(i))])});
    for(const b of bars)for(const[t,e]of vs)barOps(b,t,e,B,ys.map((v,i)=>v+staffH(F[i])/2).filter(v=>v>=t&&v<=e));
    if(st.length>1)B.push(["l",ind+LW.bar/2,0,ind+LW.bar/2,foot(LS_),LW.bar]);
    let sx=ind-.35;for(const b of braces){const t=ys[b],e=ys[b+1]+4,H=e-t;B.push(["gs","brace",sx-.95,e,.85,H/4.012])}if(braces.length)sx-=1.2;
    for(const g of brk){const t=ys[g.a],e=foot(g.b);B.push(["r",sx-.5,t-.2,.45,e-t+.4],["g","bracketTop",sx-.5,t-.2,1],["g","bracketBottom",sx-.5,e+.2,1])}
    if(!one&&O.names)F.forEach((f,i)=>{if(f.si||f.tab)return;const m=(ys[i]+foot(lastOf(i)))/2;B.push(["t",Y.i?f.part.abbr:f.part.name,ind-symW-.8,m+.7,2,1,""])});
    let t=0,b=0;st[0].sky.t.forEach(v=>t=Math.min(t,v));st[st.length-1].sky.b.forEach(v=>b=Math.max(b,v));
    Y.st=st;Y.ys=ys;Y.B=B;Y.topExt=-t;Y.h=foot(LS_);Y.botExt=b-staffH(F[LS_]);Y.right=right;
  }
  /* ---------- 小節の中 ---------- */
  function drawTab(s,c,cm,grp){for(const q of c.nums){const x=cm.get(q.t);q.heads=[];const put=(n,X,z)=>{const y=n.s*TG,w=textW(n.txt,"b",fam)*z;grp(s,q.id,n.n,[["t",n.txt,X,y+z*.34,z,.5,"b"]]).knock=[X-w/2-.12,y-.3,w+.24,.6];q.heads.push([X-w/2-.15,y-.75,X+w/2+.15,y+.75,n.n]);s.sky.add(X-w/2,X+w/2,y-.8,y+.8)};for(const n of q.list)put(n,x+GW("head4")/2,1.75);q.gr.forEach((n,i)=>put(n,x-1.15*(q.gr.length-i)-.1,1.25))}}
  /* まとめた長休符と、その間に隠れた小節 */
  function drawRests(s,c,p,x0,x1,grp){for(const row of c.V)for(const q of row){q.s=s;chordAt.set(q.id,q);q.x=(x0+x1)/2;q.yMid=2;q.box=[x0+.6,1,Math.max(x0+.7,x1-.6),3]}if(!p.multi||c.nums)return;
    const a=x0+1,b=x1-1,d=[...String(p.multi)],w=d.reduce((v,k)=>v+GW("ts"+k),0),ops=[["r",a,1.6,b-a,.8],["l",a,1,a,3,.18],["l",b,1,b,3,.18]];let X=(a+b-w)/2;for(const k of d){ops.push(["g","ts"+k,X,-1.7,1]);X+=GW("ts"+k)}grp(s,c.V[0][0].id,null,ops);s.sky.add((a+b-w)/2,X,-2.8,-.6)}
  function drawCell(s,c,grp){
    const sky=s.sky;for(const row of c.V)for(const q of row){q.s=s;chordAt.set(q.id,q);if(q.rest)drawRest(s,q,c,grp)}
    const done=new Set();for(const row of c.V)for(const q of row)if(q.notes&&q.beam&&!done.has(q.beam)){done.add(q.beam);beam(s,q.beam,grp)}
    for(const row of c.V)for(const q of row)if(q.notes)drawChord(s,q,grp);
    for(const row of c.V)for(const q of row)if(q.e.ar)drawArts(s,q,grp);
    for(const row of c.V)for(const q of row)if(q.notes)drawFinger(s,q,grp);
  }
  /* 運指：右手（上の段）と声部 1 は上、左手（下の段）と声部 2 は下 */
  function drawFinger(s,q,grp){const L=q.notes.filter(n=>n.n.fg);if(!L.length)return;const up=q.two?q.vi===0:s.f.si===0,x=q.mx,z=1.55;let y=up?Math.min(s.sky.top(x-.5,x+.5),0)-.35:Math.max(s.sky.bot(x-.5,x+.5),4)+1.4;
    for(const n of up?L:[...L].reverse()){grp(s,q.id,n.i,[["t",String(n.n.fg),x,y,z,.5,""]]);s.sky.add(x-.5,x+.5,y-1.1,y+.1);y+=up?-1.3:1.3}}
  function drawGrace(s,q,grp){
    const G=q.grs,hw=GW("head4")*GZ,up=!(q.two&&q.vi===1),sg=up?-1:1,X=G.map(g=>q.x+g.x),Yy=G.map(g=>g.y),sx=X.map(x=>up?x+hw-.05:x+.05),many=G.length>1,end=up?Math.min(...Yy)-(many?2.6:2.35):Math.max(...Yy)+(many?2.6:2.35),ops=[];
    G.forEach((g,i)=>{const o=[],x=X[i],y=g.y;if(g.dr&&g.dr[2])o.push(["l",x+.05,y-.33,x+hw-.05,y+.33,.14],["l",x+.05,y+.33,x+hw-.05,y-.33,.14]);else o.push(["g","head4",x,y,GZ]);if(g.acc)o.push(["g",g.acc,q.x+g.ax,y,GZ]);for(let l=-1;l>=y;l--)o.push(["l",x-.25,l,x+hw+.25,l,.13]);for(let l=5;l<=y;l++)o.push(["l",x-.25,l,x+hw+.25,l,.13]);
      grp(s,q.id,-1-g.k,o);q.heads.push([x-.1,y-.45,x+hw+.1,y+.45,-1-g.k]);ops.push(["l",sx[i],y,sx[i],end,.1]);s.sky.add(g.acc?q.x+g.ax:x,x+hw,Math.min(y-.4,end),Math.max(y+.4,end))});
    if(many){const a=sx[0]-.05,w=sx[sx.length-1]-sx[0]+.1;for(let b=0;b<2;b++)ops.push(["r",a,up?end+b*.5:end-.32-b*.5,w,.32])}else ops.push(["g",up?"flag8u":"flag8d",sx[0]-.05,end,GZ]);
    if(q.e.gs){const x=sx[0],y=end-sg*(many?1.1:1.35);ops.push(["l",x-.62,y+.55,x+.78,y-.55,.12])}
    /* 音符へつなぐ小さなスラー */
    const x0=X[0]+hw/2,y0=Yy[0]-sg*.75,x1=q.x+q.dx+(q.hw||1)*.35,m=up?q.lo:q.hi,y1=m-sg*.75;if(x1-x0>.7){const h=clamp((x1-x0)*.2,.4,.9)*sg;ops.push(arc(x0,y0,x1,y1,h,.13));s.sky.add(x0,x1,Math.min(y0,y1)-(sg>0?1:0),Math.max(y0,y1)+(sg<0?1:0))}
    grp(s,q.id,null,ops)}

  function drawRest(s,q,c,grp){
    if(q.e.hid){q.box=[q.x||0,1,(q.x||0)+1,3];return}
    const off=c.two?(q.vi?2:-2):0,g=q.mr?"rest1":q.rg,y=(g==="rest1"?1:2)+off,ops=[["g",g,q.x,y,1]];
    if((g==="rest1"||g==="rest2")&&(y<0||y>4))ops.push(["l",q.x-.3,y,q.x+GW(g)+.3,y,LW.leger]);
    if(q.dots&&!q.mr)for(let i=0;i<q.dots;i++)ops.push(["g","dot",q.x+GW(g)+.35+i*.55,y===2||off?y-.5:y-.5,1]);
    const t=y+GTOP(g),b=y+GBOT(g);grp(s,q.id,null,ops);s.sky.add(q.x,q.x+GW(g),t,b);q.box=[q.x-.1,Math.min(t,y-1),q.x+GW(g)+.1,Math.max(b,y+1)];q.yMid=y;
  }
  const beams=d=>d===8?1:d===16?2:d===32?3:0;
  function stemX(q){return q.up?q.x+q.dx+q.hw-LW.stem/2:q.x+q.dx+LW.stem/2}
  function beam(s,g,grp){
    const up=g[0].up,sg=up?-1:1,ext=q=>up?q.hi:q.lo,X=g.map(stemX),nb=Math.max(...g.map(q=>beams(q.d))),len=3.35+(nb>2?.6:nb>1?.15:0),a=ext(g[0]),z=ext(g[g.length-1]),x0=X[0],x1=X[X.length-1];
    let dy=clamp((z-a)*.45,-1.1,1.1);dy=clamp(dy,-(x1-x0)*.2,(x1-x0)*.2);const inner=g.slice(1,-1).some(q=>up?ext(q)<=Math.min(a,z)-.01:ext(q)>=Math.max(a,z)+.01);if(inner||Math.abs(z-a)<.1)dy=0;
    const m=dy/(x1-x0||1);let y0=a+sg*len;g.forEach((q,i)=>{const need=ext(q)+sg*(len-(i&&i<g.length-1?.35:0)),v=y0+m*(X[i]-x0);if(up?v>need:v<need)y0+=need-v});
    g.forEach((q,i)=>{const v=y0+m*(X[i]-x0);if(up?v>2:v<2)y0+=2-v});if(dy===0)y0=up?Math.floor(y0*2)/2:Math.ceil(y0*2)/2;
    const Yb=x=>y0+m*(x-x0),ops=[],th=LW.beam,quad=(xa,xb,off)=>{xa-=LW.stem/2;xb+=LW.stem/2;const f=x=>Yb(x)-sg*off,t=-sg*th;ops.push(["p",[["M",xa,f(xa)],["L",xb,f(xb)],["L",xb,f(xb)+t],["L",xa,f(xa)+t],["Z"]]])};
    quad(x0,x1,0);for(let l=2;l<=nb;l++)for(let i=0;i<g.length;){if(beams(g[i].d)<l){i++;continue}let j=i;while(j+1<g.length&&beams(g[j+1].d)>=l)j++;const o=(l-1)*.75;if(j>i)quad(X[i],X[j],o);else if(i===0)quad(X[0],X[0]+1.1,o);else quad(X[i]-1.1,X[i],o);i=j+1}
    g.forEach((q,i)=>{q.end=Yb(X[i])});g.beamY=Yb;g.x0=x0;g.x1=x1;g.up=up;const L=Math.min(Yb(x0),Yb(x1)),H=Math.max(Yb(x0),Yb(x1));s.sky.add(x0,x1,up?L:H-.5,up?L+.5:H);grp(s,null,null,ops,"beam");
  }
  function drawChord(s,q,grp){
    const x=q.x+q.dx,g=headG(q.d),ops=[],up=q.up;let L=x,Rr=x+q.hw;
    /* 加線 */
    const leg=(from,to,st)=>{for(let y=from;st<0?y>=to:y<=to;y+=st){let a=x-.35,b=x+q.hw+.35;for(const n of q.notes)if(n.off&&(st<0?n.y<=y+.01:n.y>=y-.01)){if(n.off>0)b=x+q.hw*2+.25;else a=x-q.hw-.25}ops.push(["l",a,y,b,y,LW.leger])}};
    if(q.hi<=-1)leg(-1,Math.ceil(q.hi),-1);if(q.lo>=5)leg(5,Math.floor(q.lo),1);
    let end=null;if(q.d>1){const sx=stemX(q),fl=q.beam?0:beams(q.d);if(q.beam)end=q.end;else{const len=3.5+(fl>2?.75:0);end=up?q.hi-len:q.lo+len;if(up?end>2:end<2)end=2;q.end=end}ops.push(["l",sx,up?q.lo-.17:q.hi+.17,sx,end,LW.stem]);if(fl)ops.push(["g","flag"+q.d+(up?"u":"d"),sx-LW.stem/2,end,1])}
    if(q.dots){const used=new Set();for(const n of q.notes){let y=n.y;if(Number.isInteger(y))y+=q.two&&q.vi?.5:-.5;while(used.has(y))y+=1;used.add(y);for(let i=0;i<q.dots;i++)ops.push(["g","dot",q.x+q.dotX+i*.55,y,1])}}
    if(q.arpX!=null){const a=q.hi-.5,b=q.lo+.8;for(let y=b;y>a;y-=1)ops.push(["gv","arpeggio",q.x+q.arpX+.5,y,1])}
    if(ops.length)grp(s,q.id,null,ops);
    q.heads=[];for(const n of q.notes){const nx=x+n.off*(q.hw-LW.stem),o=n.dr&&n.dr[2]?[["l",nx+.08,n.y-.47,nx+q.hw-.08,n.y+.47,.2],["l",nx+.08,n.y+.47,nx+q.hw-.08,n.y-.47,.2]]:[["g",g,nx,n.y,1]];if(n.dr&&n.dr[2]&&q.d<4)o.push(["l",nx-.12,n.y-.75,nx+q.hw+.12,n.y-.75,.12]);if(n.acc){const paren=n.n.ac==="paren";let ax=q.x+n.accX;if(paren){o.push(["g","parenL",ax,n.y,1]);ax+=.6}o.push(["g",n.acc,ax,n.y,1]);if(paren)o.push(["g","parenR",ax+GX1(n.acc)+.05,n.y,1]);s.sky.add(ax,ax+n.accW,n.y+GTOP(n.acc),n.y+GBOT(n.acc))}
      n.x=nx;grp(s,q.id,n.i,o);q.heads.push([nx-.1,n.y-.55,nx+q.hw+.1,n.y+.55,n.i]);L=Math.min(L,nx);Rr=Math.max(Rr,nx+q.hw)}
    let t=q.hi-.5,b=q.lo+.5;s.sky.add(L,Rr,t,b);if(end!=null){const sx=stemX(q);s.sky.add(sx-.1,sx+(q.beam||q.d<8?.1:1),Math.min(end,q.lo),Math.max(end,q.hi));t=Math.min(t,end);b=Math.max(b,end)}q.box=[L-.15,t-.1,Rr+.15,b+.1];q.mx=x+q.hw/2;
    if(q.notes.some(n=>n.dr&&n.dr[3])){const y=Math.min(s.sky.top(q.mx-.5,q.mx+.5),0)-.45;grp(s,q.id,null,[["t","o",q.mx,y,1.9,.5,""]]);s.sky.add(q.mx-.5,q.mx+.5,y-1,y)}
    if(q.grs)drawGrace(s,q,grp);
  }
  const ART={stacc:"stacc",tenuto:"tenuto",accent:"accent",marcato:"marc",stiss:"stiss"},ORN={trill:"trill",turn:"turn",prall:"prall",mordent:"mordent",upbow:"upBow",downbow:"downBow"};
  function drawArts(s,q,grp,late){
    const ar=q.e.ar,mx=q.rest?(q.x+GW(q.mr?"rest1":q.rg)/2):q.mx,above=q.rest||(q.two?q.vi===0:!q.up),ops=[];let y=q.rest?(above?0:4):above?q.hi:q.lo;
    const put=(g,ab,small)=>{const w=GW(g),x=mx-w/2;if(small&&!q.two&&!q.rest){y+=ab?-1:1;if(y>0&&y<4&&Number.isInteger(y))y+=ab?-.5:.5;const h=(GBOT(g)-GTOP(g))/2;ops.push(["g",g,x,ab?y+h:y-h,1]);s.sky.add(x,x+w,y-h,y+h);return}
      if(ab){const b=Math.min(s.sky.top(x,x+w),0)-.4;ops.push(["g",g,x,b-GBOT(g),1]);s.sky.add(x,x+w,b-GBOT(g)+GTOP(g),b)}else{const t=Math.max(s.sky.bot(x,x+w),4)+.4;ops.push(["g",g,x,t-GTOP(g),1]);s.sky.add(x,x+w,t,t+GBOT(g)-GTOP(g))}};
    if(!late)for(const a of["stacc","tenuto"])if(ar.includes(a))put(ART[a]+(above?"A":"B"),above,true);
    if(!late)for(const a of["stiss","accent"])if(ar.includes(a))put(ART[a]+(above?"A":"B"),above);
    if(!late&&ar.includes("marcato"))put(q.two&&q.vi?"marcB":"marcA",!(q.two&&q.vi));
    if(!late)for(const a of["downbow","upbow","turn","prall","mordent","trill"])if(ar.includes(a))put(ORN[a],true);
    if(late&&ar.includes("fermata"))put(q.two&&q.vi?"fermataB":"fermataA",!(q.two&&q.vi));if(late){if(ops.length)grp(s,q.id,null,ops);return}
    if(ar.includes("breath")){const x=Math.max(q.x+q.hw+.6,q.x+q.dotX);ops.push(["g","breath",x,-.3,1]);s.sky.add(x,x+.6,-1.3,-.3)}
    if(ops.length)grp(s,q.id,null,ops);
  }
  /* 両端が細い弧。h > 0 で上にふくらむ */
  function arc(x0,y0,x1,y1,h,th=.2){const d=x1-x0,a=x0+d*Math.min(.3,.2+1/d),b=x1-d*Math.min(.3,.2+1/d),m=(y1-y0)/d,ya=y0+m*(a-x0)-h,yb=y0+m*(b-x0)-h,t=h>0?th:-th;return["p",[["M",x0,y0],["C",a,ya-t/2,b,yb-t/2,x1,y1],["C",b,yb+t/2+.04,a,ya+t/2+.04,x0,y0],["Z"]]]}
  function drawTies(s,i,Y,grp,right){
    for(let mi=Y.a;mi<=Y.b;mi++)for(const row of P[mi].cells[i].V)for(const q of row){if(!q.notes)continue;
      const o=ix.map.get(q.id),nx=ix.seq[o.k][o.i+1],nq=nx&&nx.mi<=Y.b?P[nx.mi].cells[i].V[q.vi].find(c=>c.id===nx.e.id):null;
      const dir=(q,n)=>q.two?q.vi===0:q.notes.length>1?n.y<(q.hi+q.lo)/2||(n.y===(q.hi+q.lo)/2&&!q.up):!q.up;
      for(const n of q.notes){if(n.n.t&&nx&&nx.e.n&&nx.e.n.some(z=>midiOf(z)===midiOf(n.n))){const up=dir(q,n),x0=n.x+q.hw*(q.notes.length>1?1.05:.75)+(q.notes.length>1&&q.dots?q.dots*.55+.3:0);let x1=right;if(nq){const z=nq.notes.find(z=>midiOf(z.n)===midiOf(n.n));x1=z.x+nq.hw*(q.notes.length>1?-.05:.25)}
            const y=n.y+(up?-1:1)*(q.notes.length>1?.2:.6),h=clamp((x1-x0)*.12,.5,1.1)*(up?1:-1);grp(s,q.id,n.i,[arc(x0,y,x1,y,h)]);s.sky.add(x0,x1,Math.min(y,y-h),Math.max(y,y-h))}
        if(q.prev&&mi===Y.a&&q.t===0&&Y.i>0&&q.prev.n.some(z=>z.t&&midiOf(z)===midiOf(n.n))){const up=dir(q,n),x1=n.x+q.hw*.25,x0=Math.min(x1-1.6,Y.bars[0].bx-.4),y=n.y+(up?-.6:.6);grp(s,q.id,n.i,[arc(x0,y,x1,y,up?.6:-.6)])}}}
  }
  const inSys=(Y,o)=>o.mi>=Y.a&&o.mi<=Y.b;
  function drawSlurs(s,i,Y,grp,right){
    const L=spansA.filter(q=>q.s.type==="slur"&&q.a.pi===s.f.pi&&q.a.si===s.f.si&&q.a.mi<=Y.b&&q.b.mi>=Y.a).sort((p,q)=>(p.b.abs-p.a.abs)-(q.b.abs-q.a.abs));
    for(const{s:sl,a,b}of L){const seq=ix.seq[a.k].slice(a.i,b.i+1).map(o=>P[o.mi].cells[i].V[o.vi].find(c=>c.id===o.e.id)).filter(q=>q&&q.notes);if(!seq.length)continue;
      const up=seq[0].two?a.vi===0:seq.some(q=>!q.up),here=seq.filter(q=>q.mi>=Y.a&&q.mi<=Y.b);if(!here.length&&!inSys(Y,a)&&!inSys(Y,b))continue;
      const edge=(q,left)=>{const stemSide=q.up===up&&q.d>1;let x=q.mx,y=up?q.hi-.75:q.lo+.75;if(stemSide&&!(q.beam&&false)){x=stemX(q)+(left?.25:-.25)*(up?1:1);y=q.end+(up?-.35:.35);if(!q.beam&&q.d>=8&&up&&left)x+=.3}else{const t=up?s.sky.top(q.mx-.3,q.mx+.3):s.sky.bot(q.mx-.3,q.mx+.3);if(q.e.ar&&q.e.ar.some(z=>ART[z]))y=up?Math.min(y,t-.3):Math.max(y,t+.3)}return[x,y]};
      let[x0,y0]=inSys(Y,a)?edge(seq[0],true):[Y.bars[0].bx-.3,null],[x1,y1]=inSys(Y,b)?edge(seq[seq.length-1],false):[right,null];if(y0==null)y0=y1!=null?y1:up?-1:5;if(y1==null)y1=y0;if(x1-x0<.8)x1=x0+.8;
      let d=clamp((x1-x0)*.13,.9,2.6);for(const q of here){if(q.mx<=x0+.4||q.mx>=x1-.4)continue;const t=(q.mx-x0)/(x1-x0),base=y0+(y1-y0)*t,f=Math.max(.35,3*t*(1-t)),lim=up?s.sky.top(q.mx-.5,q.mx+.5)-.4:s.sky.bot(q.mx-.5,q.mx+.5)+.4;if((up?q.hi:q.lo)==null)continue;d=Math.max(d,(up?base-lim:lim-base)/f)}d=Math.min(d,9);
      grp(s,null,null,[arc(x0,y0,x1,y1,up?d:-d,.22)],"slur").sl=sl.id;for(let t=0;t<1;t+=1/16){const xa=x0+(x1-x0)*t,base=y0+(y1-y0)*t,y=base+(up?-1:1)*3*t*(1-t)*d;s.sky.add(xa,xa+(x1-x0)/16,Math.min(base,y)-.1,Math.max(base,y)+.1)}}
  }
  function drawTuplet(s,t,grp){
    const a=t[0],z=t[t.length-1],ns=t.filter(q=>q.notes),up=a.two?a.vi===0:!ns.length||ns.filter(q=>q.up).length*2>=ns.length,x0=a.notes?a.box[0]:a.x,x1=z.notes?z.box[2]:z.x+(z.rg?GW(z.rg):1),num=String(a.tu.n),w=[...num].reduce((s,d)=>s+GW("tu"+d),0),ops=[];
    const whole=ns.length===t.length&&a.beam&&a.beam===z.beam&&a.beam[0]===a&&a.beam[a.beam.length-1]===z;let mx=(x0+x1)/2,y;
    if(whole){const X0=a.beam.x0,X1=a.beam.x1;mx=(X0+X1)/2;const v=a.beam.beamY(mx);y=up?Math.min(v-.35,s.sky.top(mx-.7,mx+.7)-.35):Math.max(v+.35,s.sky.bot(mx-.7,mx+.7)+.35)}
    else{y=up?Math.min(s.sky.top(x0,x1)-.7,-.9):Math.max(s.sky.bot(x0,x1)+.7,4.9);const h=up?.7:-.7;ops.push(["l",x0,y+h,x0,y,.12],["l",x0,y,mx-w/2-.35,y,.12],["l",mx+w/2+.35,y,x1,y,.12],["l",x1,y,x1,y+h,.12]);y+=.75}
    let x=mx-w/2;const by=whole?(up?y:y+1.5):y;for(const d of num){ops.push(["g","tu"+d,x,by,1]);x+=GW("tu"+d)}grp(s,null,null,ops,"tuplet");
    if(whole)s.sky.add(mx-w/2,mx+w/2,by-1.5,by);else s.sky.add(x0,x1,by-1.5,by);
  }
  const each=(i,Y,fn)=>{for(let mi=Y.a;mi<=Y.b;mi++)P[mi].cells[i].V.forEach(row=>row.forEach(q=>fn(q,P[mi].cells[i],mi)))};
  function drawBelow(s,i,Y,grp,right){
    /* 強弱と松葉は、同じ高さに並べる */
    const D=[],H=[];each(i,Y,q=>{if(q.e.dy)D.push(q)});for(const{s:sp,a,b}of spansA)if(isHair(sp)&&a.pi===s.f.pi&&a.si===s.f.si&&a.mi<=Y.b&&b.mi>=Y.a)H.push({sp,a,b});
    if(D.length||H.length){let y=5.6;const dx=q=>q.x+(q.notes?q.hw/2:.5)-dynW(q.e.dy)/2,ends=new Map();
      for(const q of D){const x=dx(q),w=dynW(q.e.dy);ends.set(q,[x,x+w]);y=Math.max(y,s.sky.bot(x,x+w)+1.5)}
      for(const h of H){const qa=chordAt.get(h.a.e.id),qb=P[h.b.mi].cells[i].V[h.b.vi].find(c=>c.id===h.b.e.id);h.x0=inSys(Y,h.a)?qa.x:Y.bars[0].bx;h.x1=inSys(Y,h.b)?qb.x+(qb.hw||1)+Math.min(1.5,.6):right;const nx=D.find(q=>q.mi*1e6+q.t>h.b.mi*1e6+h.b.t);if(nx&&inSys(Y,h.b)&&dx(nx)-.4>h.x1)h.x1=Math.min(dx(nx)-.4,h.x1+6);
        for(const[q,[u,v]]of ends){if(v>h.x0&&u<=h.x0+.5)h.x0=v+.3;else if(u>h.x0&&u<h.x1)h.x1=u-.3}if(h.x1-h.x0<1.5)h.x1=h.x0+1.5;y=Math.max(y,s.sky.bot(h.x0,h.x1)+1.2)}
      for(const q of D){let[x,e]=ends.get(q);const ops=[];for(const c of q.e.dy){ops.push(["g",DYN_G[c],x,y,1]);x+=GW(DYN_G[c])}grp(s,q.id,null,ops);s.sky.add(e-dynW(q.e.dy),e,y-1.6,y+.6)}
      for(const h of H){const c=y-.5,cres=h.sp.type==="cresc",ha=inSys(Y,h.a)?0:.25,hb=inSys(Y,h.b)?.6:.4,[l,r]=cres?[ha,hb]:[inSys(Y,h.a)?.6:.4,inSys(Y,h.b)?0:.25];grp(s,null,null,[["l",h.x0,c-l,h.x1,c-r,LW.hair],["l",h.x0,c+l,h.x1,c+r,LW.hair]],"hair").sl=h.sp.id;s.sky.add(h.x0,h.x1,c-.7,c+.7)}}
    /* 歌詞 */
    const Ls=[];each(i,Y,(q)=>{(q.e.ly||[]).forEach((v,n)=>{if(v)Ls.push({q,v,n,w:textW(v.t,"",fam)*2.1})})});if(!Ls.length)return;
    let y=6.6;for(const l of Ls){l.c=l.q.x+(l.q.hw||1)/2;y=Math.max(y,s.sky.bot(l.c-l.w/2,l.c+l.w/2)+2)}const last={};
    for(const l of Ls){const by=y+l.n*2.5,ops=[["t",l.v.t,l.c,by,2.1,.5,""]];const p=last[l.n];if(p&&p.v.h){const a=p.c+p.w/2,b=l.c-l.w/2;if(b-a>.5)ops.push(["l",(a+b)/2-.3,by-.65,(a+b)/2+.3,by-.65,.14])}grp(s,l.q.id,null,ops,"lyric");s.sky.add(l.c-l.w/2,l.c+l.w/2,by-1.8,by+.5);last[l.n]=l}
    for(const n in last)if(last[n].v.h&&Y.b<nM-1){const p=last[n],a=p.c+p.w/2+.5;grp(s,null,null,[["l",a,y+n*2.5-.65,a+.6,y+n*2.5-.65,.14]])}
  }
  /* 小節 mi の t の、横の位置 */
  const xT=(Y,mi,t)=>{const b=Y.bars.find(b=>b.mi===mi);if(!b.cols.length)return b.bx+(b.xe-b.bx)*t/b.cap;let i=b.cols.length-1;while(i>0&&b.cols[i].t>t+1)i--;const p=b.cols[i],n=b.cols[i+1],x1=n?n.x:b.xe,t1=n?n.t:b.cap;return p.x+(x1-p.x)*clamp((t-p.t)/(t1-p.t),0,1)};
  /* a から b の終わりまでを、この組段の中の左右の位置にする */
  const reach=(Y,a,b,right)=>{const e=b.abs+b.dur,em=measureAt(at,e-1),x0=inSys(Y,a)?xT(Y,a.mi,a.t):Y.bars[0].bx-.2,last=em<=Y.b;let x1=right;if(last){const m=Y.bars.find(q=>q.mi===em),t=e-at[em].abs;x1=t>=at[em].cap-1?m.xe-.3:xT(Y,em,t)-.7}return{x0,x1:Math.max(x1,x0+1.5),last}};
  const dashes=(a,b,y,ops)=>{for(let x=a;x<b-.2;x+=1.2)ops.push(["l",x,y,Math.min(x+.7,b),y,.14])};
  function drawOct(s,Y,grp,right){for(const{s:sp,a,b}of spansA){if(!OCT[sp.type]||a.pi!==s.f.pi||a.si!==s.f.si||a.mi>Y.b||measureAt(at,b.abs+b.dur-1)<Y.a)continue;const up=OCT[sp.type]>0,first=inSys(Y,a),{x0,x1,last}=reach(Y,a,b,right),tx=first?sp.type:`(${sp.type})`,w=textW(tx,"bi",fam)*1.9,y=up?Math.min(s.sky.top(x0-.3,x1)-1,-1.4):Math.max(s.sky.bot(x0-.3,x1)+2,6.4),ly=up?y-.75:y-.35,ops=[["t",tx,x0-.3,y,1.9,0,"bi"]];
      dashes(x0+w+.1,x1,ly,ops);if(last)ops.push(["l",x1,ly,x1,ly+(up?1:-1),.14]);grp(s,null,null,ops,"oct").sl=sp.id;s.sky.add(x0-.3,x1,y-1.6,y+.3)}}
  function drawPed(s,Y,grp,right){for(const{s:sp,a,b}of spansA){if(sp.type!=="ped"||a.pi!==s.f.pi||a.mi>Y.b||measureAt(at,b.abs+b.dur-1)<Y.a)continue;const first=inSys(Y,a),{x0,x1,last}=reach(Y,a,b,right),w=first?textW("Ped.","bi",fam)*2:0,y=Math.max(s.sky.bot(x0-.2,x1)+2,7),ops=first?[["t","Ped.",x0-.2,y,2,0,"bi"]]:[];
      ops.push(["l",x0+w+(first?.1:0),y,x1,y,.16]);if(last)ops.push(["l",x1,y,x1,y-1.1,.16]);grp(s,null,null,ops,"ped").sl=sp.id;s.sky.add(x0-.2,x1,y-1.6,y+.3)}}
  /* rit. と accel.。終わったら、次に速さの指定がなければ a tempo と書く */
  function drawTempo(s,Y,grp,right){for(const{s:sp,a,b}of spansA){if(SPAN_FAM[sp.type]!=="tempo")continue;const e=b.abs+b.dur,em=measureAt(at,e-1);if(a.mi<=Y.b&&em>=Y.a){const first=inSys(Y,a),{x0,x1}=reach(Y,a,b,right),tx=sp.txt||(sp.type==="rit"?"rit.":"accel."),t2=first?tx:`(${tx})`,w=textW(t2,"i",fam)*2.1,y=Math.min(s.sky.top(x0-.2,Math.max(x1,x0+w))-.9,-1.5),ops=[["t",t2,x0-.2,y,2.1,0,"i"]];dashes(x0+w+.3,x1-.6,y-.5,ops);grp(s,null,null,ops,"mark").sl=sp.id;s.sky.add(x0-.2,Math.max(x1-1,x0+w),y-1.7,y+.4)}
      if(e>=total(at)-1)continue;const nm=measureAt(at,e+1),t=Math.max(0,e-at[nm].abs);if(nm<Y.a||nm>Y.b||t<1&&M[nm].tempo||spansA.some(q=>SPAN_FAM[q.s.type]==="tempo"&&Math.abs(q.a.abs-e)<1))continue;const x=xT(Y,nm,t),w=textW("a tempo","i",fam)*2.1,y=Math.min(s.sky.top(x-.2,x+w)-.9,-1.5);grp(s,null,null,[["t","a tempo",x-.2,y,2.1,0,"i"]],"mark");s.sky.add(x-.2,x+w,y-1.7,y+.4)}}
  function drawAbove(s,i,Y,grp){
    each(i,Y,q=>{if(!q.e.tx)return;const w=textW(q.e.tx,"i",fam)*2,x=q.x,y=Math.min(s.sky.top(x,x+w)-.7,-1);grp(s,q.id,null,[["t",q.e.tx,x,y,2,0,"i"]]);s.sky.add(x,x+w,y-1.6,y+.4)});
    const C=[];each(i,Y,(q,c)=>{if(q.e.ch){const t=transposeChord(q.e.ch,c.T.d,c.T.c);C.push({q,t,x:q.mr?Y.bars.find(b=>b.mi===q.mi).bx+.5:q.x,w:chordOps(t,0,0,2.5,fam)})}});if(!C.length)return;
    let y=-1.6;for(const c of C)y=Math.min(y,s.sky.top(c.x,c.x+c.w)-.7);for(const c of C){const ops=[];chordOps(c.t,c.x,y,2.5,fam,ops);grp(s,c.q.id,null,ops,"chord");s.sky.add(c.x,c.x+c.w,y-2,y+.3)}
  }
  const JUMP={dc:"D.C.",dcfine:"D.C. al Fine",dccoda:"D.C. al Coda",ds:"D.S.",dsfine:"D.S. al Fine",dscoda:"D.S. al Coda"};
  function drawSystemText(s,Y,grp,right){
    const bar=mi=>Y.bars.find(b=>b.mi===mi);
    /* 番号のかっこ */
    const V=[];for(let mi=Y.a;mi<=Y.b;mi++){const v=M[mi].vo;if(!v||!v.length)continue;const k=v.join(","),l=V[V.length-1];if(l&&l.k===k&&l.b===mi-1)l.b=mi;else V.push({k,a:mi,b:mi})}
    if(V.length){let y=-2;for(const v of V){v.x0=bar(v.a).x0+(v.a===Y.a?Y.bars[0].bx-Y.bars[0].x0-.5:.1);v.x1=bar(v.b).x1-.2;y=Math.min(y,s.sky.top(v.x0,v.x1)-2.4)}
      for(const v of V){const first=!(v.a>0&&M[v.a-1].vo&&M[v.a-1].vo.join(",")===v.k),close=!!M[v.b].re||v.b===nM-1,ops=[["l",v.x0,y,v.x1,y,.16]];if(first)ops.push(["l",v.x0,y,v.x0,y+2,.16],["t",v.k.replace(/,/g,", ")+".",v.x0+.5,y+1.8,1.9,0,""]);if(close)ops.push(["l",v.x1,y,v.x1,y+2,.16]);grp(s,null,null,ops,"volta");s.sky.add(v.x0,v.x1,y-.1,y+2)}}
    /* 小節番号 */
    if(O.nums&&at[Y.a].num>1){const n=String(at[Y.a].num),w=textW(n,"",fam)*1.6,x=Y.ind+.1,y=Math.min(-1,s.sky.top(x,x+w)-.4);grp(s,null,null,[["t",n,x,y,1.6,0,""]],"num");s.sky.add(x,x+w,y-1.3,y)}
    for(let mi=Y.a;mi<=Y.b;mi++){const m=M[mi],b=bar(mi);let x=mi===Y.a&&mi===0?Math.max(Y.ind+.6,b.bx-4):mi===Y.a?b.bx-.5:b.x0+.2;
      const put=(ops,w,h,id)=>{const y=Math.min(s.sky.top(x,x+w)-.9,-1.4);grp(s,null,null,ops(y),"mark");s.sky.add(x,x+w,y-h,y+.3);x+=w+1};
      if(m.reh){const w=textW(m.reh,"b",fam)*2.4+1.1;put(y=>[["t",m.reh,x+w/2,y-.35,2.4,.5,"b"],["l",x,y+.25,x+w,y+.25,.16],["l",x,y-2.45,x+w,y-2.45,.16],["l",x+.08,y+.25,x+.08,y-2.45,.16],["l",x+w-.08,y+.25,x+w-.08,y-2.45,.16]],w,2.5)}
      if(m.mark==="segno"||m.mark==="coda")put(y=>[["g",m.mark,x,y-(m.mark==="coda"?.4:0),.95]],GW(m.mark),3.1);
      if(m.tempo){const T=m.tempo,g="met"+T.d,k=.62,tx=T.txt?T.txt+"  ":"",w1=textW(tx,"b",fam)*2.1,w2=(GX1(g)+(T.dots?.7:0))*k,num=" = "+(Math.round(T.bpm*10)/10),w3=textW(num,"",fam)*2;
        put(y=>{const o=[];if(tx)o.push(["t",tx,x,y,2.1,0,"b"]);o.push(["g",g,x+w1,y-.35,k]);if(T.dots)o.push(["g","metDot",x+w1+(GX1("met4")+.3)*k,y-.35,k]);o.push(["t",num,x+w1+w2+.1,y,2,0,""]);return o},w1+w2+w3+.2,2)}
      const end=m.mark==="fine"?"Fine":m.mark==="tocoda"?"To Coda":"",j=[end,m.jump?JUMP[m.jump]:""].filter(Boolean);for(const t of j){const w=textW(t,"bi",fam)*2.1,x1=b.x1-.2,y=Math.min(s.sky.top(x1-w,x1)-.8,-1.2);grp(s,null,null,[["t",t,x1,y,2.1,1,"bi"]],"mark");s.sky.add(x1-w,x1,y-1.7,y+.3)}}
    drawTempo(s,Y,grp,right);
  }
  function barOps(b,t,e,B,tops){
    const v=(x,w)=>B.push(["l",x+w/2,t,x+w/2,e,w]),dots=x=>{for(const y of tops){B.push(["g","dot",x,y-.5,1],["g","dot",x,y+.5,1])}},x=b.x;
    switch(b.kind){case"none":break;case"double":v(x,.16);v(x+.54,.16);break;case"final":v(x,.16);v(x+.6,.5);break;case"dashed":B.push(["d",x+.08,t,x+.08,e,.16]);break;
      case"R":dots(x);v(x+.65,.16);v(x+1.25,.5);break;case"S":v(x,.5);v(x+.94,.16);dots(x+1.35);break;case"RS":dots(x);v(x+.65,.16);v(x+1.2,.5);v(x+2.1,.16);dots(x+2.5);break;default:v(x,.16)}
  }
  sys.forEach((Y,si)=>{Y.i=si;layoutSystem(Y)});
  /* 4. ページに置く */
  const toMm=(Y,x)=>Y.X+x*sp;
  const place=(pg,Y,y)=>{Y.page=R.pages.indexOf(pg);Y.Y=y;Y.X=scroll?mar:mar;
    const push=(G,oy)=>{for(const g of G)pg.items.push({x:Y.X,y:oy,s:sp,...g})};push([{ops:Y.B,cls:"bars"}],y);Y.st.forEach((s,i)=>push(s.G,y+Y.ys[i]*sp));
    Y.st.forEach((s,i)=>{const oy=y+Y.ys[i]*sp;for(let mi=Y.a;mi<=Y.b;mi++)for(const row of P[mi].cells[i].V)for(const q of row){if(!q.box)continue;const f=b=>[toMm(Y,b[0]),oy+b[1]*sp,toMm(Y,b[2]),oy+b[3]*sp];evBox.set(q.id,{up:!!q.up,page:Y.page,sys:Y.i,st:i,mi,vi:q.vi,x:toMm(Y,q.x),box:f(q.box),heads:q.heads?q.heads.map(h=>({n:h[4],box:f(h)})):null})}
      /* TAB の数字も、同じ音の符頭として選べるようにする */for(let mi=Y.a;mi<=Y.b;mi++)for(const q of P[mi].cells[i].nums||[]){const e=evBox.get(q.id);if(e&&e.heads&&q.heads)for(const h of q.heads)e.heads.push({n:h[4],box:[toMm(Y,h[0]),oy+h[1]*sp,toMm(Y,h[2]),oy+h[3]*sp]})}});
    R.sys.push({page:Y.page,i:Y.i,a:Y.a,b:Y.b,x0:toMm(Y,Y.ind),x1:toMm(Y,Y.right),y0:y,y1:y+Y.h*sp,ys:Y.ys.map(v=>y+v*sp),top:y-Y.topExt*sp,bot:y+(Y.h+Y.botExt)*sp,bars:Y.bars.map(b=>({mi:b.mi,x0:toMm(Y,b.x0),x1:toMm(Y,b.x1),bx:toMm(Y,b.bx),xe:toMm(Y,b.xe),cap:b.cap,cols:b.cols.map(c=>({t:c.t,x:toMm(Y,c.x)}))}))})};
  if(scroll){const Y=sys[0],pg={w:mar*2+Y.right*sp,h:20+(Y.topExt+Y.h+Y.botExt)*sp,items:[]};R.pages.push(pg);place(pg,Y,10+Y.topExt*sp);R.stats={clefs:P.map(p=>p.cells.map(c=>c.clef))};finish();return R}
  let q=[],pg=null,y=0;const bottom=ph-mar-(page?0:5),flush=(full)=>{if(!pg)return;const L=q.length?q[q.length-1]:null,left=L?bottom-(L.y+(L.Y.h+L.Y.botExt)*sp):0,add=full&&q.length>1&&left>0?Math.min(left/(q.length-1),sp*4):0;q.forEach((o,i)=>place(pg,o.Y,o.y+add*i));q=[]};
  const newPage=()=>{pg={w:pw,h:ph,items:[]};R.pages.push(pg);y=mar;const T=(t,x,yy,z,a,st)=>{if(t)pg.items.push({x:0,y:0,s:1,cls:"title",ops:[["t",t,x,yy,z,a,st||""]]})};
    if(R.pages.length===1){if(S.title){T(S.title,pw/2,y+8,8,.5);y+=10}if(S.subtitle){T(S.subtitle,pw/2,y+5,4.2,.5);y+=7}const pn=parts&&parts.length===1&&S.parts.length>1?S.parts[parts[0]].name:"";if(S.composer||S.lyricist||pn){T(S.composer,pw-mar,y+4.5,3.8,1);T(pn||S.lyricist,mar,y+4.5,3.8,0,pn?"b":"");if(pn&&S.lyricist){T(S.lyricist,mar,y+9.5,3.8,0);y+=5}y+=6}if(y>mar)y+=2}
    else T(String(R.pages.length),pw/2,ph-mar+2,3.4,.5)};
  newPage();
  for(const Y of sys){const pr=q[q.length-1],need=()=>{const u=q[q.length-1];return u?u.y+(u.Y.h+Math.max(O.sysGap,u.Y.botExt+Y.topExt+1.2))*sp:y+Y.topExt*sp};let yy=need();
    if(pr&&(yy+(Y.h+Y.botExt)*sp>bottom||M[pr.Y.b].brk==="page")){flush(M[pr.Y.b].brk!=="page");newPage();yy=need()}q.push({Y,y:yy})}
  flush(false);finish();return R;
  function finish(){R.cells=P.map(p=>p.cells.map(c=>({clef:c.clef,T:c.T})))}
}

/* ---------- 位置を調べる ---------- */
/* 小節 mi の t の横の位置（ページの mm） */
function xAt(L,mi,t){const s=L.sys.find(s=>mi>=s.a&&mi<=s.b);if(!s)return null;const b=s.bars[mi-s.a],c=b.cols;let x;if(!c.length)x=b.bx+(b.xe-b.bx)*t/b.cap;else{let i=c.length-1;while(i>0&&c[i].t>t+1)i--;const p=c[i],n=c[i+1],x1=n?n.x:b.xe,t1=n?n.t:b.cap;x=p.x+(x1-p.x)*clamp((t-p.t)/(t1-p.t),0,1)}return{x,sys:s,page:s.page}}
/* ページの点 → 段・小節・柱・高さ */
function locate(L,page,x,y){
  let best=null,bd=1e9;for(const s of L.sys){if(s.page!==page)continue;s.ys.forEach((v,i)=>{const d=Math.abs(y-(v+staffH(L.F[i])/2*L.sp));if(d<bd){bd=d;best={s,i}}})}if(!best||bd>14*L.sp)return null;
  const{s,i}=best,b=s.bars.find(b=>x<b.x1)||s.bars[s.bars.length-1];if(x<s.x0-2*L.sp)return null;const step=Math.round((y-s.ys[i])/L.sp*2),cell=L.cells[b.mi][i],p=(CLEFS[cell.clef]||CLEFS.G).top-step;
  return{sys:s,st:i,f:L.F[i],bar:b,mi:b.mi,step,w:{p,a:keyAlter(p,cell.T.key)},T:cell.T,inStaff:step>-3&&step<11};
}
