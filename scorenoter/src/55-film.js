/* =========================================================
   楽譜動画・歌詞動画：譜面を画面の大きさに組み直し、演奏の時刻を付ける
   Moxion にはレイヤーの一覧（../applink.js の scene）、moviedit には 1 本の動画にして渡す。
   時刻は曲の頭からのミリ秒、位置は画面の px
   ========================================================= */
const FILM={size:{wide:[1920,1080],tall:[1080,1920],square:[1080,1080]},
  big:{s:7.2,m:9.4,l:12.4},   /* 譜面の大きさ：1 mm あたりの px */
  look:{paper:{bg:[255,255,255],ink:"#000",text:[22,24,29],head:[200,74,56]},dark:{bg:[0,0,0],ink:"#fff",text:[255,255,255],head:[255,176,84]}},
  tail:1200,max:600000};   /* tail：最後の音の余韻、max：Moxion のコンポジションの長さの上限 */
FILM.look.clear={...FILM.look.paper,clear:true};FILM.look.light={...FILM.look.dark,clear:true};
/* 送るときの設定を、決まった値だけにする（設定は相手の作品ファイルから戻ってくることもある） */
function filmOpts(S,q={}){const pick=(k,d)=>Object.hasOwn(FILM[k],q[k])?q[k]:d,sung=lyricPart(S)>=0,what=["both","score","lyric"].includes(q.what)?q.what:"both";
  return{what:sung?what:"score",size:pick("size","wide"),big:pick("big","m"),look:pick("look","paper"),sound:q.sound!==false,part:partOf(S,q),concert:!!q.concert}}
/* 選んだパートの番号。並べ替えても同じパートになるように、ID（pid）があればそれで探す。総譜なら null */
function partOf(S,q){const i=q.pid!=null?S.parts.findIndex(p=>p.id===q.pid):-1;return i>=0?i:q.pid==null&&Number.isInteger(q.part)&&S.parts[q.part]?q.part:null}

/* ---------- 歌詞 ---------- */
const lyricCount=(S,pi)=>S.measures.reduce((a,m)=>a+m.st[S.parts[pi].id].reduce((b,c)=>b+c.v.reduce((d,L)=>d+(L||[]).filter(e=>e.ly&&e.ly.some(x=>x&&x.t)).length,0),0),0);
/* 歌詞を取り出すパート。want に歌詞があればそれ、なければ歌詞のいちばん多いパート。どこにもなければ -1 */
function lyricPart(S,want=null){if(want!=null&&lyricCount(S,want))return want;let best=-1,n=0;S.parts.forEach((_,i)=>{const k=lyricCount(S,i);if(k>n){n=k;best=i}});return best}
/* 歌う順に並べた音節 [{ id, s 文字, h 次の音節とつながる, a, b 展開後の位置, top 小節の頭, jump くり返しなどで飛んだ直後 }]。
   くり返しの n 回目は n 番の歌詞。その小節に n 番がなければ、前の番の歌詞を使う。歌詞のない音は、前の音節を伸ばしているとみなす */
function sungOf(S,P,pi){
  if(!S.parts[pi])return[];const pid=S.parts[pi].id,nth={},V=new Map(),hop=new Set();let was=-1;
  for(const b of P.bars){const n=nth[b.mi]=(nth[b.mi]||0)+1;if(b.mi!==was+1)hop.add(b.t);was=b.mi;S.measures[b.mi].st[pid].forEach((c,si)=>c.v.forEach((L,vi)=>{if(!L)return;const k=si+"."+vi;if(!V.has(k))V.set(k,[]);
    const Q=V.get(k);let v=-1,t=b.t;for(const e of L)if(e.n)(e.ly||[]).forEach((x,i)=>{if(x&&x.t&&i<n&&i>v)v=i});
    for(const e of L){const dur=evTicks(e,b.cap),x=v>=0&&e.n&&e.ly&&e.ly[v],l=Q[Q.length-1];if(x&&x.t)Q.push({id:e.id+"."+n,s:x.t.trim(),h:!!x.h,a:t,b:t+dur,top:t-b.t<1});else if(e.n&&l&&Math.abs(l.b-t)<1)l.b=t+dur;t+=dur}}))}
  const L=[...V.values()].sort((a,b)=>b.length-a.length)[0]||[];L.forEach((x,i)=>{x.jump=i>0&&[...hop].some(t=>t>L[i-1].a&&t<=x.a)});return L;
}
/* 音節をつなげた文字。英語などは間を空け、日本語は詰める */
const joinSyl=L=>L.reduce((s,x,i)=>{const p=L[i-1];return s+(p&&!p.h&&/[^\s\u2e80-\uffff]$/.test(p.s)&&/^[^\s\u2e80-\uffff]/.test(x.s)?" ":"")+x.s},"");
/* 歌詞を、息つぎ（休み）・句読点・長く伸ばした音で行に分ける。くり返しで飛んだ所でも分ける。max（文字の大きさいくつ分か）より長い行は、間のあいた所か小節の頭で分ける。
   行の番号 id は頭の音節の番号、alt はその行のすべての音節の番号 */
function lyricLines(S,P,pi,max){
  const Q=sungOf(S,P,pi),ms=t=>Math.round(tickToSec(P,t)*1000),W=L=>textW(joinSyl(L),"","gothic"),len=x=>x.b-x.a,mid=Q.map(len).sort((a,b)=>a-b)[Q.length>>1],rows=[];
  Q.forEach((x,i)=>{const p=Q[i-1],gap=p?x.a-p.b:0,now=p?W(rows[rows.length-1]):0,end=p&&/[、。，．,.!?！？…」）)]$/.test(p.s);if(!p||x.jump||!p.h&&(gap>=PPQ-1||gap>=PPQ/2-1&&now>=4||now>=5&&len(p)>=Math.max(PPQ*1.5,mid*2)||end))rows.push([]);rows[rows.length-1].push(x)});
  const cut=L=>{if(L.length<2||W(L)<=max)return[L];const all=W(L);let k=0,best=Infinity;for(const free of[true,false]){for(let i=1;i<L.length;i++){const p=L[i-1],x=L[i];if(free&&p.h)continue;const c=Math.abs(W(L.slice(0,i))/all-.5)-(x.a-p.b>1?.4:0)-(x.top?.2:0)-(len(p)>=PPQ*1.5?.2:0);if(c<best){best=c;k=i}}if(k)break}return[...cut(L.slice(0,k)),...cut(L.slice(k))]};
  const out=rows.flatMap(cut);return out.map((L,i)=>{const a=ms(L[0].a),end=ms(L[L.length-1].b),nx=out[i+1];return{id:L[0].id,alt:L.map(x=>x.id),s:joinSyl(L),t:[a,Math.max(a+100,Math.min(nx?ms(nx[0].a):Infinity,end+600))]}});
}

/* ---------- 拍と音の時刻（../applink.js の music）。曲に合わせて動かす・拍をマーカーにする、に使う ---------- */
function filmMusic(S,P,pi){
  const lines=[],add=(id,name,ev)=>{const m=new Map();for(const[t,v]of ev){const k=Math.round(tickToSec(P,t)*1000);m.set(k,Math.max(m.get(k)||0,v))}const a=[...m].sort((x,y)=>x[0]-y[0]);if(a.length)lines.push({id,name,t:a.map(x=>x[0]),v:a.map(x=>x[1])})},A=attrs(S)[0],beats=[];
  for(const b of P.bars){const c=isCompound(b.ts)?WHOLE/b.ts.d*3:WHOLE/b.ts.d;for(let t=0;t<b.cap-1;t+=c)beats.push([b.t+t,t?75:100])}
  add("bar","小節の頭",P.bars.map(b=>[b.t,100]));add("beat","拍",beats);if(pi>=0)add("ly","歌詞",sungOf(S,P,pi).map(x=>[x.a,100]));
  S.parts.forEach((p,i)=>add("tr:"+p.id,p.name||"パート",P.notes.filter(n=>n.pi===i).map(n=>[n.t,clamp(Math.round(n.v*100),1,100)])));
  return{v:1,bpm:+(A.tempo.bpm*durTicks(A.tempo.d,A.tempo.dots)/PPQ).toFixed(2),sig:[A.ts.n,A.ts.d],dur:Math.round(P.secs*1000),lines};
}

/* ---------- 組み立て ---------- */
/* 画面の大きさ w × h に合わせて譜面を組む。用紙・改行・曲名は使わない。1 段が入り切らないときは、入るまで小さくする */
function filmLayout(S,{w,h,k,parts,concert}){
  const V={...S,title:"",subtitle:"",composer:"",lyricist:"",measures:S.measures.map(({brk,...m})=>m),layout:{...S.layout,staff:7,margin:6,perSys:0}},mar=6;let L;
  for(let i=0;i<10;i++){L=layoutScore(V,{parts,concert,page:[w/k,h/k]});const need=Math.max(...L.sys.map(s=>Math.max((s.bot-s.top+mar*2)*k/h,(s.x1+mar)*k/w)));if(need<=1.001)break;k/=need*1.01}
  /* 画面ごとに、上下の真ん中へ寄せる */
  const dy=L.pages.map((p,i)=>{const Y=L.sys.filter(s=>s.page===i);return Y.length?(h/k-Math.min(...Y.map(s=>s.top))-Math.max(...Y.map(s=>s.bot)))/2:0});
  return{k,L,dy,pages:L.pages.map((p,i)=>({w:p.w,h:p.h,items:p.items.filter(g=>g.cls!=="title").map(g=>({...g,y:g.y+dy[i]}))}))};
}
/* 時刻と横の位置の点を、見た目が変わらない範囲（eps px）で間引く */
function thin(p,eps){if(p.length<3)return p;const keep=new Set([0,p.length-1]),st=[[0,p.length-1]];while(st.length){const[a,b]=st.pop(),[t0,x0]=p[a],[t1,x1]=p[b];let m=eps,k=-1;for(let i=a+1;i<b;i++){const d=Math.abs(p[i][1]-(x0+(x1-x0)*(t1>t0?(p[i][0]-t0)/(t1-t0):0)));if(d>m){m=d;k=i}}if(k>0){keep.add(k);st.push([a,k],[k,b])}}return p.filter((_,i)=>keep.has(i))}
/* 楽譜動画の中身。画面に依存しない
   { w, h, dur, look, k, pages 譜面の絵, area 譜面の置き場 [x,y,w,h], segs 画面の並び [{page,t}], runs 位置の線の動き [{page,y,p:[[時刻,x]…],end}], head 線の大きさ, lines 歌詞の行, text 歌詞の置き方, music } */
function filmPlan(S,opts){
  const o=filmOpts(S,opts),P=perform(S),ms=t=>Math.round(tickToSec(P,t)*1000),[w,h]=FILM.size[o.size],look=FILM.look[o.look],dur=ms(P.ticks)+FILM.tail,lp=lyricPart(S,o.part),R={w,h,dur,o,look,P,pages:[],segs:[],runs:[],lines:[],music:filmMusic(S,P,lp)};
  const band=o.what==="both"?Math.round(h*(h>w?.15:.2)):0;
  if(o.what!=="lyric"){
    const ah=h-band,F=filmLayout(S,{w,h:ah,k:FILM.big[o.big],parts:o.part==null?null:[o.part],concert:o.concert}),{k,L,dy}=F,px=v=>+(v*k).toFixed(1);Object.assign(R,{k,pages:F.pages,area:[0,0,w,ah]});let prev=null,run=null;
    for(const b of P.bars){const s=L.sys.find(s=>b.mi>=s.a&&b.mi<=s.b),q=s.bars[b.mi-s.a],a=ms(b.t);
      if(!prev||prev.s!==s||prev.mi!==b.mi-1){run={page:s.page,y:px((s.y0+s.y1)/2+dy[s.page]),p:[],end:0};R.runs.push(run)}
      /* 線は符頭の真ん中に合わせる */
      for(const c of q.cols.length?q.cols:[{t:0,x:q.bx}]){const t=ms(b.t+c.t),l=run.p[run.p.length-1];if(!l||t>l[0])run.p.push([t,px(c.x+.6*L.sp)])}
      run.end=ms(b.t+b.cap);run.x1=px(q.xe);prev={s,mi:b.mi}}
    for(const r of R.runs){if(r.end>r.p[r.p.length-1][0])r.p.push([r.end,Math.max(r.x1,r.p[r.p.length-1][1])]);r.p=thin(r.p,2);const g=R.segs[R.segs.length-1];if(g&&g.page===r.page)g.t[1]=r.end;else R.segs.push({page:r.page,t:[g?g.t[1]:0,r.end]})}
    if(R.segs.length)R.segs[R.segs.length-1].t[1]=dur;R.head={w:Math.max(4,Math.round(k*.6)),h:Math.round((Math.max(...L.sys.map(s=>s.y1-s.y0))+L.sp*5)*k)};
  }
  if(o.what!=="score"){const big=o.what==="lyric",size=Math.round(Math.min(w,h)*(big?.1:.065)),max=Math.min(18,Math.floor(w*.9/size));R.lines=lyricLines(S,P,lp,max);R.text={size,x:w/2,y:big?h/2:h-band/2}}
  return R;
}
/* 時刻 t に、位置の線がある所。線を出さないときは null */
function headAt(R,t){if(!R.runs.length)return null;let r=R.runs[0];for(const q of R.runs)if(q.p[0][0]<=t)r=q;const p=r.p;if(t<=p[0][0])return[p[0][1],r.y];for(let i=1;i<p.length;i++)if(t<p[i][0]){const[a,x]=p[i-1],[b,y]=p[i];return[x+(y-x)*(t-a)/(b-a),r.y]}return[p[p.length-1][1],r.y]}

/* Moxion に渡すレイヤーの一覧（手前から順）。譜面と歌詞は、それぞれ 1 つのヌルにまとめて一緒に動かせるようにする。
   t = 出ている時刻 [始まり, 終わり]、keys.pos = 位置のキー [[時刻, [x, y], 次まで止める]]、like = 仲間の名前、page = 譜面の何枚目か（あとで画像にする） */
function filmLayers(R){
  const all=[0,R.dur],base={blend:"normal",op:100,x:0,y:0,rot:0,flip:[false,false],parent:null,t:all},out=[];
  if(R.lines.length){out.push(...R.lines.map(l=>({...base,id:"ly:"+l.id,alt:l.alt.map(x=>"ly:"+x),like:"ly",name:l.s.slice(0,24),kind:"text",parent:"lyrics",t:l.t,text:{s:l.s,font:"Zen Kaku Gothic New",weight:500,italic:false,align:"center",size:R.text.size,track:0,lead:130,fill:R.look.text}})),{...base,id:"lyrics",name:"歌詞",kind:"null",x:R.text.x,y:R.text.y})}
  if(R.runs.length){const[,,aw,ah]=R.area,cx=aw/2,cy=ah/2,keys=R.runs.flatMap(r=>r.p.map(([t,x],i)=>[t,[+(x-cx).toFixed(1),+(r.y-cy).toFixed(1)],...(i===r.p.length-1?[1]:[])]));
    out.push({...base,id:"head",name:"今の音の位置",kind:"shape",parent:"score",op:75,x:keys[0][1][0],y:keys[0][1][1],keys:{pos:keys},shape:{kind:"rect",w:R.head.w,h:R.head.h,round:R.head.w/2,fill:R.look.head}},{...base,id:"score",name:"譜面",kind:"null",x:cx,y:cy},
      ...R.segs.map((g,i)=>({...base,id:"pg:"+(i+1),like:"pg",name:`譜面 ${i+1}`,kind:"image",parent:"score",t:g.t,w:aw,h:ah,page:g.page})))}
  return out;
}

/* ---------- 描く ---------- */
function filmPage(R,i){const cv=document.createElement("canvas");[,,cv.width,cv.height]=R.area;const cx=cv.getContext("2d");if(!cx)throw new Error("canvas");drawPage(cx,R.pages[i],R.fam,R.k,false,R.look.ink);return cv}
/* 時刻 t（ミリ秒）の絵。page は譜面の絵を返す関数 */
function filmFrame(cx,R,t,page){
  cx.clearRect(0,0,R.w,R.h);const rgb=c=>`rgb(${c.join(" ")})`;if(!R.look.clear){cx.fillStyle=rgb(R.look.bg);cx.fillRect(0,0,R.w,R.h)}
  const g=R.segs.find(g=>t>=g.t[0]&&t<g.t[1]);if(g)cx.drawImage(page(g.page),0,0);
  const q=g&&headAt(R,t);if(q){cx.globalAlpha=.75;cx.fillStyle=rgb(R.look.head);cx.beginPath();cx.roundRect(q[0]-R.head.w/2,q[1]-R.head.h/2,R.head.w,R.head.h,R.head.w/2);cx.fill();cx.globalAlpha=1}
  const l=R.lines.find(l=>t>=l.t[0]&&t<l.t[1]);if(l){cx.fillStyle=rgb(R.look.text);cx.font=`500 ${R.text.size}px ${FONTS.gothic}`;cx.textAlign="center";cx.textBaseline="middle";cx.fillText(l.s,R.text.x,R.text.y)}
}
const filmFonts=async R=>{if(document.fonts)await Promise.all([document.fonts.ready,...R.lines.length?[document.fonts.load(`500 ${R.text.size}px "Zen Kaku Gothic New"`,R.lines.map(l=>l.s).join(""))]:[]]).catch(()=>{})};
const sha=async b=>[...new Uint8Array(await crypto.subtle.digest("SHA-1",b))].slice(0,10).map(v=>v.toString(16).padStart(2,"0")).join("");
/* 演奏の音を決めるもの。書き出した音は同じ楽譜でもわずかに変わるので、同じ音かどうかはこれで見分ける */
const songSeed=(S,R)=>{const solo=S.parts.some(p=>p.solo);return JSON.stringify([1,R.P.notes.map(n=>[Math.round(tickToSec(R.P,n.t)*1000),Math.round(tickToSec(R.P,noteEnd(n))*1000),n.m,+n.v.toFixed(3),n.pi]),S.parts.map(p=>[INST[p.inst].snd,p.mute||solo&&!p.solo?0:p.vol]),R.music,...(S.parts.some(p=>p.pan)||R.P.notes.some(n=>n.b||n.x)?[S.parts.map(p=>p.pan||0),R.P.notes.map(n=>[n.x||0,n.b||0])]:[])])};
/* Moxion に渡す { scene, files }。画像は中身、音は songSeed から作った名前（pic）で見分ける */
async function filmScene(S,opts,name,job){
  const R=filmPlan(S,opts);R.fam=S.layout.font;if(R.dur>FILM.max)throw Object.assign(new Error("long"),{userMsg:"Moxion のコンポジションは 10 分までです。楽譜を短くしてください"});
  await filmFonts(R);const layers=filmLayers(R),files={},pics=new Map(),n=R.pages.length;
  for(const l of layers)if(l.kind==="image"){if(!pics.has(l.page)){const b=await new Promise((ok,ng)=>filmPage(R,l.page).toBlob(x=>x?ok(x):ng(new Error("canvas")),"image/png")),id=await sha(await b.arrayBuffer());pics.set(l.page,id);files[id]=new File([b],`${name} 譜面 ${l.page+1}.png`,{type:"image/png"});job.tick(.4*pics.size/n);if(job.signal.aborted)throw new Error("stop")}l.pic=pics.get(l.page);delete l.page}
  if(R.o.sound){const wav=wavOf(await renderSong(S,R.P,{tail:FILM.tail/1000,signal:job.signal,tick:p=>job.tick(.4+.55*p)})),id=await sha(new TextEncoder().encode(songSeed(S,R)));
    files[id]=new File([wav],name+".wav",{type:"audio/wav"});layers.push({id:"song",name:"演奏",kind:"audio",blend:"normal",op:100,x:0,y:0,rot:0,flip:[false,false],parent:null,t:[0,R.dur],pic:id})}
  return{scene:{name,w:R.w,h:R.h,bg:R.look.bg,dur:R.dur,layers,...(R.o.sound?{music:R.music}:{})},files};
}
/* moviedit に渡す動画。Mediabunny は、作るときにだけ読み込む（版は Moxion・moviedit と同じ） */
const MB_URL="https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs",FILM_FPS=30;
async function filmVideo(S,opts,name,job){
  const no=m=>Object.assign(new Error(m),{userMsg:m}),MB=await import(MB_URL).catch(()=>{throw no("動画を作る部品を読み込めませんでした。インターネットにつながっているか確かめてください")});
  const R=filmPlan(S,opts);R.fam=S.layout.font;await filmFonts(R);const{w,h}=R,clear=!!R.look.clear,sr=48000,V={width:w,height:h,bitrate:Math.round(w*h*FILM_FPS*.1)};
  let mp4=!clear,vc=null;if(clear){if(await MB.canEncodeVideo("vp9",{...V,alpha:"keep"}).catch(()=>false))vc="vp9";else throw no("このブラウザでは透過の動画を作れません。色は「白地に黒」か「黒地に白」にしてください")}
  else{vc=await MB.getFirstEncodableVideoCodec(["avc","hevc","av1"],V).catch(()=>null);if(!vc){mp4=false;vc=await MB.getFirstEncodableVideoCodec(["vp9","vp8"],V).catch(()=>null)}}if(!vc)throw no("このブラウザでは動画を作れません");
  const ac=R.o.sound?await MB.getFirstEncodableAudioCodec(mp4?["aac","opus"]:["opus"],{numberOfChannels:2,sampleRate:sr,bitrate:160000}).catch(()=>null):null,pcm=ac?await renderSong(S,R.P,{sr,tail:FILM.tail/1000,signal:job.signal,tick:p=>job.tick(.2*p)}):null;
  const cv=new OffscreenCanvas(w,h),cx=cv.getContext("2d",{alpha:clear}),out=new MB.Output({format:mp4?new MB.Mp4OutputFormat({fastStart:"in-memory"}):new MB.WebMOutputFormat(),target:new MB.BufferTarget()}),n=Math.max(1,Math.round(R.dur/1000*FILM_FPS));let at=0,last=[-1,null];
  const page=i=>last[0]===i?last[1]:(last=[i,filmPage(R,i)])[1];
  try{const vs=new MB.CanvasSource(cv,{codec:vc,bitrate:V.bitrate,keyFrameInterval:2,latencyMode:"quality",alpha:clear?"keep":"discard"}),as=pcm&&new MB.AudioBufferSource({codec:ac,bitrate:160000});out.addVideoTrack(vs,{frameRate:FILM_FPS});if(as)out.addAudioTrack(as);await out.start();
    const push=async to=>{while(as&&at<pcm[0].length&&at/sr<to){const len=Math.min(sr,pcm[0].length-at),b=new AudioBuffer({numberOfChannels:pcm.length,length:len,sampleRate:sr});pcm.forEach((d,k)=>b.copyToChannel(d.subarray(at,at+len),k));at+=len;await as.add(b)}};
    for(let i=0;i<n;i++){if(job.signal.aborted)throw new Error("stop");filmFrame(cx,R,i/FILM_FPS*1000,page);await vs.add(i/FILM_FPS,1/FILM_FPS);await push(i/FILM_FPS+1.5);if(i%4===3){job.tick((pcm?.2:0)+(pcm?.8:1)*i/n);await new Promise(r=>setTimeout(r,0))}}
    await push(Infinity);await out.finalize();return{blob:new Blob([out.target.buffer],{type:mp4?"video/mp4":"video/webm"}),name:name+(mp4?".mp4":".webm"),music:R.music}}catch(e){try{await out.cancel()}catch(x){}throw e}
}
