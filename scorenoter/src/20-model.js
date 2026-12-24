/* =========================================================
   楽譜のデータと編集の操作（画面に依存しない）
   ========================================================= */
const PPQ=3360,WHOLE=PPQ*4,DURS=[1,2,4,8,16,32];
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),mod=(a,b)=>((a%b)+b)%b,clone=o=>o===undefined?undefined:JSON.parse(JSON.stringify(o));

/* ---------- 音の高さ：p = オクターブ×7 + 音名（C=0）、a = 変化 ---------- */
const SEMI=[0,2,4,5,7,9,11],STEP="CDEFGAB",SHARP_POS=[1,3,5,0,2,4,6];   /* SHARP_POS：♯ が付く順（F C G D A E B）での位置 */
const midiOf=n=>Math.floor(n.p/7)*12+12+SEMI[mod(n.p,7)]+(n.a||0);
const keyAlter=(p,key)=>{const i=SHARP_POS[mod(p,7)];return key>0?(i<key?1:0):key<0?(6-i<-key?-1:0):0};
const ALTER_TXT={"-2":"♭♭","-1":"♭","0":"","1":"♯","2":"𝄪"};
const pitchName=n=>STEP[mod(n.p,7)]+ALTER_TXT[n.a||0]+Math.floor(n.p/7);
/* MIDI の高さを、調に合う書き方にする */
function spell(m,key,dir){
  const c=[];for(const a of[0,1,-1])for(let s=0;s<7;s++){const o=Math.floor((m-a-12)/12),p=o*7+s;if(midiOf({p,a})===m)c.push({p,a})}
  const inKey=c.find(n=>n.a===keyAlter(n.p,key));if(inKey)return inKey;
  const nat=c.find(n=>n.a===0);if(nat)return nat;
  const want=dir?dir:key<0?-1:1;return c.find(n=>n.a===want)||c[0];
}
function shiftPitch(n,d,c){
  if(!d&&!c)return{p:n.p,a:n.a||0};
  const m=midiOf(n)+c;let p=n.p+d,a=m-midiOf({p,a:0});
  while(a>2){p++;a=m-midiOf({p,a:0})}while(a<-2){p--;a=m-midiOf({p,a:0})}
  return{p,a};
}
/* 異名同音の次の書き方 */
function respell(n){const m=midiOf(n),c=[];for(let p=n.p-2;p<=n.p+2;p++){const a=m-midiOf({p,a:0});if(Math.abs(a)<=2)c.push({p,a})}
  const good=c.filter(x=>Math.abs(x.a)<=1),L=good.length>1?good:c,i=L.findIndex(x=>x.p===n.p);return L[(i+1)%L.length]}

/* ---------- 楽器 ----------
   [名前, 略称, 音部記号, 記譜音−実音 [度, 半音], GM 音色（0 から）, 音の種類, 最低音, 最高音（実音の MIDI）] */
const INST_GROUPS=[
["鍵盤","Keyboard",{
 piano:["ピアノ","Pf.",["G","F"],0,0,"piano",21,108],epiano:["エレクトリックピアノ","E.Pf.",["G","F"],0,4,"epiano",28,103],organ:["オルガン","Org.",["G","F"],0,19,"organ",36,96],
 harpsi:["チェンバロ","Cemb.",["G","F"],0,6,"pluck",29,89],celesta:["チェレスタ","Cel.",["G","F"],[-7,-12],8,"bell",60,108],accordion:["アコーディオン","Acc.",["G","F"],0,21,"organ",41,93]}],
["声","Voice",{
 voice:["歌","Vo.",["G"],0,52,"voice",48,84],sop:["ソプラノ","S.",["G"],0,52,"voice",60,84],alto:["アルト","A.",["G"],0,52,"voice",53,77],tenor:["テノール","T.",["G8vb"],0,52,"voice",47,72],bass:["バス","B.",["F"],0,52,"voice",40,64]}],
["木管","Woodwinds",{
 picc:["ピッコロ","Picc.",["G"],[-7,-12],72,"flute",74,108],flute:["フルート","Fl.",["G"],0,73,"flute",59,98],oboe:["オーボエ","Ob.",["G"],0,68,"reed",58,91],eh:["コーラングレ","E.H.",["G"],[4,7],69,"reed",52,81],
 clarinet:["クラリネット（B♭）","Cl.",["G"],[1,2],71,"clar",50,94],claA:["クラリネット（A）","Cl.(A)",["G"],[2,3],71,"clar",49,93],bcl:["バスクラリネット（B♭）","B.Cl.",["G"],[8,14],71,"clar",34,75],bassoon:["ファゴット","Fg.",["F"],0,70,"reed",34,75],
 ssax:["ソプラノサクソフォン（B♭）","S.Sax.",["G"],[1,2],64,"sax",56,88],asax:["アルトサクソフォン（E♭）","A.Sax.",["G"],[5,9],65,"sax",49,81],tsax:["テナーサクソフォン（B♭）","T.Sax.",["G"],[8,14],66,"sax",44,76],bsax:["バリトンサクソフォン（E♭）","B.Sax.",["G"],[12,21],67,"sax",36,69],
 recorder:["リコーダー","Rec.",["G8va"],0,74,"flute",72,98]}],
["金管","Brass",{
 horn:["ホルン（F）","Hr.",["G"],[4,7],60,"horn",34,77],hornC:["ホルン（C）","Hr.(C)",["G"],[7,12],60,"horn",34,77],trumpet:["トランペット（B♭）","Tp.",["G"],[1,2],56,"brass",52,84],trpC:["トランペット（C）","Tp.(C)",["G"],0,56,"brass",54,86],flugel:["フリューゲルホルン（B♭）","Flg.",["G"],[1,2],56,"horn",52,82],
 trombone:["トロンボーン","Tb.",["F"],0,57,"brass",40,77],euph:["ユーフォニアム","Euph.",["F"],0,58,"horn",40,77],tuba:["テューバ","Tuba",["F"],0,58,"horn",26,65]}],
["弦","Strings",{
 violin:["ヴァイオリン","Vn.",["G"],0,40,"string",55,103],viola:["ヴィオラ","Va.",["C"],0,41,"string",48,91],cello:["チェロ","Vc.",["F"],0,42,"string",36,83],cbass:["コントラバス","Cb.",["F"],[7,12],43,"string",28,67]}],
["撥弦","Plucked",{
 guitar:["ギター","Gt.",["G"],[7,12],24,"pluck",40,88],eguitar:["エレキギター","E.Gt.",["G"],[7,12],27,"pluck",40,88],ebass:["エレキベース","E.B.",["F"],[7,12],33,"bass",28,67],ukulele:["ウクレレ","Uk.",["G"],0,24,"pluck",60,81],harp:["ハープ","Hp.",["G","F"],0,46,"harp",23,103]}],
["音高のある打楽器","Pitched percussion",{
 glock:["グロッケンシュピール","Glock.",["G"],[-14,-24],9,"bell",79,108],xylo:["シロフォン","Xylo.",["G"],[-7,-12],13,"mallet",65,108],vibes:["ヴィブラフォン","Vib.",["G"],0,11,"bell",53,89],marimba:["マリンバ","Mar.",["G","F"],0,12,"mallet",36,96],timpani:["ティンパニ","Timp.",["F"],0,47,"timp",36,60]}],
["打楽器","Percussion",{
 drums:["ドラムセット","Dr.",["P"],0,0,"drum",0,127]}]
];
const INST={};for(const[g,en,o]of INST_GROUPS)for(const id in o){const[name,abbr,clefs,tr,prog,snd,lo,hi]=o[id];INST[id]={id,name,abbr,clefs,tr:tr||[0,0],prog,snd,lo,hi,group:g}}
/* ---------- ドラム譜 ----------
   音の高さは持たず、線の上の位置 p（ト音記号と同じ数え方）が打楽器を表す。a が 1 なら、同じ位置のもう 1 つの楽器。
   [MIDI の番号, 名前, 符頭（1 は ×）, 上に付ける印] */
const DRUM={29:[[44,"ペダルハイハット",1]],31:[[36,"キック",0]],33:[[43,"フロアタム",0]],35:[[38,"スネア",0],[37,"リムショット",1]],36:[[47,"ロータム",0]],37:[[50,"ハイタム",0]],38:[[51,"ライド",1],[56,"カウベル",1]],39:[[42,"クローズハイハット",1],[46,"オープンハイハット",1,"o"]],40:[[49,"クラッシュ",1]],41:[[39,"ハンドクラップ",1]]};
const DRUM_POS=Object.keys(DRUM).map(Number).sort((a,b)=>a-b),nearDrum=p=>DRUM_POS.reduce((a,b)=>Math.abs(b-p)<Math.abs(a-p)?b:a);
const isDrum=p=>!!p&&INST[p.inst].snd==="drum",drumInfo=n=>{const L=DRUM[nearDrum(n.p)];return L[n.a>0&&L[1]?1:0]};
/* GM のほかの番号は、近い楽器に寄せる。当てはまらなければ null */
const DRUM_GM={35:36,40:38,41:43,45:47,48:50,52:49,53:51,54:42,55:49,57:49,59:51,69:42,70:42,75:37,76:37,77:37,80:51,81:51},drumFromMidi=m=>{m=DRUM_GM[m]||m;for(const p of DRUM_POS){const a=DRUM[p].findIndex(x=>x[0]===m);if(a>=0)return{p,a}}return null};
/* 実際に鳴らす MIDI の番号 */
const noteMidi=(part,n)=>isDrum(part)?drumInfo(n)[0]:midiOf(n);
/* ---------- TAB 譜 ---------- 弦の開放の高さ（1 弦から） */
const TABS={guitar:[64,59,55,50,45,40],eguitar:[64,59,55,50,45,40],ebass:[43,38,33,28],ukulele:[69,64,60,67]},FRETS=22;
/* パートの音を、弦とフレットに割り当てる。n.s（1 から）があればその弦。前の手の位置から離れず、指の届く形を選ぶ。戻り値：音 → [弦, フレット]（弾けなければない） */
function tabPos(S,ix,pi){
  const out=new Map(),T=TABS[S.parts[pi].inst];if(!T)return out;let hand=2;const L=[];for(const k in ix.seq)if(+k.split(".")[0]===pi)for(const o of ix.seq[k])if(o.e.n)L.push(o);L.sort((a,b)=>a.abs-b.abs||a.vi-b.vi);
  for(const o of L){const N=[...(o.e.gr||[]).map(g=>[g]),o.e.n].filter(q=>q.length);for(const ns of N){const Q=ns.slice().sort((a,b)=>midiOf(b)-midiOf(a)).slice(0,T.length);let best=null,bc=1e9;const pick=[];
      const go=(i,used,cost)=>{if(cost>=bc)return;if(i===Q.length){const f=pick.filter(x=>x&&x[1]).map(x=>x[1]),span=f.length?Math.max(...f)-Math.min(...f):0,c=cost+span*1.1+(span>4?30:0);if(c<bc){bc=c;best=pick.slice()}return}
        const m=midiOf(Q[i]);let any=false;for(let s=0;s<T.length;s++){if(used>>s&1)continue;const f=m-T[s];if(f<0||f>FRETS)continue;if(Q[i].s&&Q[i].s!==s+1&&m-T[Q[i].s-1]>=0&&m-T[Q[i].s-1]<=FRETS&&!(used>>(Q[i].s-1)&1))continue;any=true;pick[i]=[s,f];go(i+1,used|1<<s,cost+(f?.3*f+.35*Math.abs(f-hand):.2))}
        if(!any){pick[i]=null;go(i+1,used,cost+60)}};go(0,0,0);
      if(best){best.forEach((x,i)=>{if(x)out.set(Q[i],x)});const f=best.filter(x=>x&&x[1]).map(x=>x[1]);if(f.length)hand=Math.min(...f)}}}
  return out}
const plainName=s=>s.replace(/（.*）/,"");
const shiftFifths=([d,c])=>{for(let f=-6;f<=6;f++)if(mod(7*f-c,12)===0&&mod(4*f-d,7)===0)return f;return 0};
/* 表示の移調：実音の調 key のとき、記譜音は度 d・半音 c だけずれ、調号は key になる。
   実音の表示でも、オクターブだけ違う楽器はそのまま */
function dispTr(part,key,concert){
  const I=INST[part.inst],[d,c]=I.tr;if(isDrum(part))return{d:0,c:0,key:0};if(concert){const o=c%12===0?c/12:0;return{d:o*7,c:o*12,key}}
  let k=key+shiftFifths(I.tr),dd=d;if(k>7){k-=12;dd++}else if(k<-7){k+=12;dd--}return{d:dd,c,key:k};
}
const toDisp=(n,t)=>shiftPitch(n,t.d,t.c),fromDisp=(n,t)=>shiftPitch(n,-t.d,-t.c);

/* ---------- 音部記号：top = いちばん上の線の p、y = 記号を置く線 ---------- */
const CLEFS={G:{name:"ト音記号",g:"gClef",y:3,top:38},F:{name:"ヘ音記号",g:"fClef",y:1,top:26},C:{name:"ハ音記号（アルト）",g:"cClef",y:2,top:32},T:{name:"ハ音記号（テノール）",g:"cClef",y:1,top:30},
  G8vb:{name:"ト音記号（8 下）",g:"gClef8vb",y:3,top:31},G8va:{name:"ト音記号（8 上）",g:"gClef8va",y:3,top:45},F8vb:{name:"ヘ音記号（8 下）",g:"fClef8vb",y:1,top:19},P:{name:"打楽器の記号",g:"percClef",y:2,top:38}};
const KEY_NAMES={"-7":["C♭","A♭m"],"-6":["G♭","E♭m"],"-5":["D♭","B♭m"],"-4":["A♭","Fm"],"-3":["E♭","Cm"],"-2":["B♭","Gm"],"-1":["F","Dm"],"0":["C","Am"],"1":["G","Em"],"2":["D","Bm"],"3":["A","F♯m"],"4":["E","C♯m"],"5":["B","G♯m"],"6":["F♯","D♯m"],"7":["C♯","A♯m"]};

/* ---------- 長さ ---------- */
const durTicks=(d,dots)=>WHOLE/d*(dots===2?1.75:dots===1?1.5:1);
const nomTicks=e=>durTicks(e.d,e.dots);
const evTicks=(e,cap)=>e.mr?cap:e.tu?nomTicks(e)*e.tu.m/e.tu.n:nomTicks(e);
/* 書ける長さ（長い順）。32 分の付点と 16 分の複付点は使わない */
const SHAPES=[];for(const d of DURS)for(const dots of[0,1,2])if(!(d===32&&dots)&&!(d===16&&dots===2))SHAPES.push({d,dots,t:durTicks(d,dots)});SHAPES.sort((a,b)=>b.t-a.t);
const okDots=(d,dots)=>d===32?0:d===16?Math.min(dots,1):dots;
/* 長さを、書ける長さに分ける（長い順） */
function splitLen(len){const out=[];while(len>0){const s=SHAPES.find(x=>x.t<=len);if(!s)break;out.push(s);len-=s.t}return out}
const isCompound=ts=>ts.d>=8&&ts.n%3===0&&ts.n>3;
/* t から end までを、拍に沿った休符で埋める */
function restShapes(t,end,ts){
  const out=[],comp=ts&&isCompound(ts),beat3=ts&&ts.n===3&&ts.d===4;
  while(end-t>=WHOLE/32-1e-6){
    let s=null;
    if(comp){const b=WHOLE/ts.d*3;if(t%b===0&&end-t>=b)s=SHAPES.find(x=>x.t===b)}
    if(!s)s=SHAPES.find(x=>!x.dots&&t%x.t===0&&x.t<=end-t&&!(beat3&&x.d<4)&&!(comp&&x.t>WHOLE/ts.d*2));
    if(!s)s=SHAPES.find(x=>!x.dots&&x.t<=end-t);
    out.push(s);t+=s.t;
  }
  return out;
}

/* ---------- 楽譜を作る ---------- */
const nid=S=>S.nid=(S.nid||0)+1;
const restBar=S=>({id:nid(S),d:1,r:1,mr:1});
const emptyCells=(S,part)=>Array.from({length:part.staves},()=>({v:[[restBar(S)]]}));
function emptyMeasure(S){const m={st:{}};for(const p of S.parts)m.st[p.id]=emptyCells(S,p);return m}
const LAYOUT0={page:"A4",land:0,margin:15,staff:7,sysGap:10,staffGap:7,density:1,perSys:0,nums:1,font:"mincho",names:1,mrest:1};
function makePart(S,inst){const I=INST[inst];return{id:"p"+nid(S),inst,name:plainName(I.name),abbr:I.abbr,staves:I.clefs.length,vol:.8}}
function newScore({title="",composer="",insts=["piano"],key=0,ts={n:4,d:4},bpm=100,bars=16,pickup=null}={}){
  const S={v:1,nid:0,title,subtitle:"",composer,lyricist:"",parts:[],measures:[],spans:[],layout:{...LAYOUT0}};
  for(const i of insts)S.parts.push(makePart(S,i));numberParts(S);
  for(let i=0;i<bars;i++)S.measures.push(emptyMeasure(S));
  Object.assign(S.measures[0],{ts,key,tempo:{bpm,d:4,dots:isCompound(ts)&&ts.d===8?1:0,txt:""}});
  if(pickup)S.measures[0].len=pickup;S.measures[bars-1].bl="final";return S;
}
/* 同じ楽器のパートに番号を付ける */
function numberParts(S){const by={};for(const p of S.parts)(by[p.inst]=by[p.inst]||[]).push(p);
  for(const k in by){const base=plainName(INST[k].name),L=by[k];if(L.length>1)L.forEach((p,i)=>{if(p.name===base){p.name=base+" "+(i+1);p.abbr=INST[k].abbr+" "+(i+1)}})}}

/* 小節ごとに効いている拍子・調・テンポ・長さ・始まりの位置・番号 */
function attrs(S){
  let ts={n:4,d:4},key=0,tempo={bpm:100,d:4,dots:0},abs=0,num=1;
  return S.measures.map((m,i)=>{if(m.ts)ts=m.ts;if(m.key!=null)key=m.key;if(m.tempo)tempo=m.tempo;
    const full=WHOLE*ts.n/ts.d,cap=m.len?WHOLE*m.len.n/m.len.d:full,a={ts,key,tempo,cap,abs,num:cap<full&&i===0?0:num};if(a.num)num++;abs+=cap;return a});
}
function clefAt(S,part,si,mi){for(let i=mi;i>=0;i--){const c=S.measures[i].st[part.id][si].clef;if(c)return c}return INST[part.inst].clefs[si]||"G"}
/* id → 場所。seq は声部ごとの並び */
function buildIndex(S){
  const at=attrs(S),map=new Map(),seq={};
  S.measures.forEach((m,mi)=>S.parts.forEach((p,pi)=>m.st[p.id].forEach((c,si)=>c.v.forEach((L,vi)=>{let t=0;const k=pi+"."+si+"."+vi,q=seq[k]=seq[k]||[];
    if(!L)return;L.forEach((e,ei)=>{const dur=evTicks(e,at[mi].cap),o={mi,pi,si,vi,ei,t,abs:at[mi].abs+t,dur,e,k,i:q.length};q.push(o);map.set(e.id,o);t+=dur})}))));
  const oct=[];for(const s of S.spans||[])if(OCT[s.type]){const a=map.get(s.a),b=map.get(s.b);if(a&&b)oct.push({pi:a.pi,si:a.si,a:a.abs,b:b.abs+b.dur,d:OCT[s.type]})}
  return{at,map,seq,oct};
}
/* 線の種類と仲間。同じ仲間どうしは、同じ所に重ねない。8va などは鳴る高さを変えず、書く位置だけを d 度ずらす */
const OCT={"8va":7,"8vb":-7,"15ma":14},SPAN_FAM={slur:"slur",cresc:"hair",dim:"hair","8va":"oct","8vb":"oct","15ma":"oct",ped:"ped",rit:"tempo",accel:"tempo"},isHair=s=>SPAN_FAM[s.type]==="hair";
const octOf=(ix,pi,si,abs)=>{for(const o of ix.oct)if(o.pi===pi&&o.si===si&&abs>=o.a-1&&abs<o.b-1)return o.d;return 0};
const total=at=>at.length?at[at.length-1].abs+at[at.length-1].cap:0;
function measureAt(at,abs){let a=0,b=at.length-1;while(a<b){const m=(a+b+1)>>1;if(at[m].abs<=abs+1e-6)a=m;else b=m-1}return a}

/* ---------- 声部への書き込み ---------- */
/* 連符を 1 つのかたまりにまとめる */
function toItems(L,cap){const out=[];for(const e of L){const last=out[out.length-1];if(e.tu&&last&&last.tu&&last.tu.i===e.tu.i)last.evs.push(e);else out.push({dur:evTicks(e,cap),evs:[e],tu:e.tu||null})}
  for(const it of out)if(it.tu)it.dur=WHOLE/it.tu.d*it.tu.m;return out}
const fromItems=I=>I.flatMap(i=>i.evs);
const mkRests=(S,t,end,ts,tu)=>restShapes(t,end,ts).map(s=>{const e={id:nid(S),d:s.d,r:1};if(s.dots)e.dots=s.dots;if(tu)e.tu={...tu};return{dur:s.t,evs:[e],tu:null}});
/* items の [t, t+len) を put で置き換える。はみ出した前の音は短く、後ろは休符に */
function overwrite(S,items,t,len,put,ts,tu){
  const out=[],end=t+len;let pos=0,done=false;const place=()=>{if(!done){out.push(...put);done=true}};
  for(const it of items){const s=pos,e=pos+it.dur;pos=e;
    if(e<=t+1e-6){out.push(it);continue}if(s>=end-1e-6){place();out.push(it);continue}
    if(s<t-1e-6){const o=it.evs[0];if(it.tu||o.r)out.push(...mkRests(S,s,t,ts,tu));else{const sh=splitLen(t-s);sh.forEach((x,i)=>{const c=i?{id:nid(S),n:clone(o.n)}:clone(o);delete c.dots;c.d=x.d;if(x.dots)c.dots=x.dots;if(tu)c.tu={...tu};c.n.forEach(n=>{if(i<sh.length-1)n.t=1;else delete n.t});out.push({dur:x.t,evs:[c],tu:null})})}}
    place();
    if(e>end+1e-6)out.push(...mkRests(S,end,e,ts,tu));
  }
  place();return out;
}
const cellOf=(S,mi,pi,si)=>S.measures[mi].st[S.parts[pi].id][si];
function voiceOf(S,mi,pi,si,vi){const c=cellOf(S,mi,pi,si);if(!c.v[vi])c.v[vi]=[restBar(S)];return c.v[vi]}
/* 休みだけの声部を片づける */
const bare=e=>e.r&&!e.tu&&!e.ch&&!e.dy&&!e.tx&&!(e.ar&&e.ar.length)&&!e.hid;
function tidy(S,mi){for(const p of S.parts)for(const c of S.measures[mi].st[p.id]){
  if(c.v[1]&&c.v[1].every(e=>e.r&&!e.ch&&!e.dy&&!e.tx))c.v.length=1;
  const L=c.v[0];if(!(L.length===1&&L[0].mr)&&L.every(bare))c.v[0]=[restBar(S)]}}
const addMeasure=S=>{const last=S.measures[S.measures.length-1],m=emptyMeasure(S);if(last.bl==="final"){delete last.bl;m.bl="final"}S.measures.push(m);return m};

/* 声部の場所 loc（mi,pi,si,vi,t）に、長さ d・dots の音か休符を置く。小節をはみ出したら次へつなぐ。
   戻り値：{id, end:{mi,t}}。連符の中に入らないときは null。flat なら連符の中には入れず、連符ごと上書きする */
function putEvent(S,loc,ev,{grow=true,flat=false}={}){
  let{mi,pi,si,vi,t}=loc;const at=attrs(S),proto=clone(ev);delete proto.tu;delete proto.mr;delete proto.id;proto.dots=okDots(proto.d,proto.dots||0);if(!proto.dots)delete proto.dots;
  const cap=at[mi].cap,items=toItems(voiceOf(S,mi,pi,si,vi),cap);
  let pos=0;for(const it of items){if(!flat&&it.tu&&t>=pos-1e-6&&t<pos+it.dur-1e-6){   /* 連符の中 */
      const r=it.tu.n/it.tu.m,tn=snapT((t-pos)*r+1),len=nomTicks(proto),full=WHOLE/it.tu.d*it.tu.n;
      if(tn+len<=full+1e-6){const e={...proto,id:ev.id||nid(S),tu:{...it.tu}},inner=it.evs.map(x=>({dur:nomTicks(x),evs:[x],tu:null}));
        it.evs=fromItems(overwrite(S,inner,tn,len,[{dur:len,evs:[e],tu:null}],null,it.tu));cellOf(S,mi,pi,si).v[vi]=fromItems(items);tidy(S,mi);
        const et=pos+(tn+len)/r;return et>=cap-1e-3?{id:e.id,end:{mi:mi+1,t:0}}:{id:e.id,end:{mi,t:Math.round(et)}}}
      if(tn>0)return null;break}
    pos+=it.dur}
  t=snapT(t);
  const first=ev.id||nid(S),full=nomTicks(proto),lastTie=proto.n&&proto.n.map(n=>n.t);let rest=full,id=first;
  while(rest>1e-6){
    if(mi>=S.measures.length){if(!grow)break;addMeasure(S);const z=at[at.length-1];at.push({...z,cap:WHOLE*z.ts.n/z.ts.d})}
    const c=at[mi].cap,V=voiceOf(S,mi,pi,si,vi),len=Math.min(c-t,rest),whole=len===full,last=rest-len<=1e-6;
    let sh=whole?[{d:proto.d,dots:proto.dots||0,t:len}]:splitLen(len);if(!whole&&id===first)sh=sh.reverse();
    const put=sh.map((s,i)=>{const e=id===first?{...clone(proto),id}:proto.n?{id,n:clone(proto.n)}:{id,r:1};delete e.dots;e.d=s.d;if(s.dots)e.dots=s.dots;
      if(e.n)e.n.forEach((n,k)=>{if(id!==first)delete n.ac;if(!last||i<sh.length-1||lastTie[k])n.t=1;else delete n.t});id=nid(S);return{dur:s.t,evs:[e],tu:null}});
    cellOf(S,mi,pi,si).v[vi]=fromItems(overwrite(S,toItems(V,c),t,len,put,at[mi].ts));
    tidy(S,mi);rest-=len;t+=len;if(t>=c-1e-6){mi++;t=0}
  }
  return{id:first,end:{mi,t}};
}
/* 連符の外では、位置は 32 分音符の倍数にそろえる */
const GRID=WHOLE/32,snapT=t=>Math.floor(t/GRID+1e-3)*GRID;
/* 範囲を休みにする（絶対位置） */
function clearRange(S,pi,si,vi,abs,len){
  const at=attrs(S);let mi=measureAt(at,abs),t=abs-at[mi].abs;
  while(len>1e-6&&mi<S.measures.length){const c=at[mi].cap,n=Math.min(len,c-t),cell=cellOf(S,mi,pi,si);
    if(cell.v[vi]){cell.v[vi]=n>=c?[restBar(S)]:fromItems(overwrite(S,toItems(cell.v[vi],c),t,n,mkRests(S,t,t+n,at[mi].ts),at[mi].ts));tidy(S,mi)}len-=n;t=0;mi++}
}
/* 連符のかたまりをそのまま置く。小節に収まらなければ null。map には、元の id と置いた id の対応を入れる */
function putTuplet(S,pi,si,vi,abs,evs,keepId,map){
  let at=attrs(S);while(abs>=total(at)-1e-6){addMeasure(S);at=attrs(S)}
  const mi=measureAt(at,abs),t=abs-at[mi].abs,tu=evs[0].tu,dur=WHOLE/tu.d*tu.m;if(t+dur>at[mi].cap+1e-6)return null;
  const i=nid(S),put=evs.map(e=>({...clone(e),id:keepId?e.id:nid(S),tu:{...tu,i}}));
  cellOf(S,mi,pi,si).v[vi]=fromItems(overwrite(S,toItems(voiceOf(S,mi,pi,si,vi),at[mi].cap),t,dur,[{dur,evs:put,tu:{...tu,i}}],at[mi].ts));tidy(S,mi);if(map)evs.forEach((e,k)=>map.set(e.id,put[k].id));return put[0].id;
}
/* 長さ dur を n 個に分ける連符の形 */
function tupletShape(dur,n){let best=null;for(const d of DURS){const m=dur/(WHOLE/d);if(Number.isInteger(m)&&m<n&&m*2>=n&&(!best||m>best.m))best={n,m,d}}
  if(!best&&n===2)for(const d of DURS)if(dur/(WHOLE/d)===3)best={n:2,m:3,d};return best}
/* 音符 1 つを連符にする */
function makeTuplet(S,id,n){
  const o=buildIndex(S).map.get(id);if(!o||o.e.tu||o.e.mr)return null;const sh=tupletShape(o.dur,n);if(!sh)return null;
  const tu={i:nid(S),...sh},L=voiceOf(S,o.mi,o.pi,o.si,o.vi),evs=[];for(let k=0;k<n;k++){const e=k?{id:nid(S),r:1}:clone(o.e);delete e.dots;e.d=sh.d;e.tu={...tu};if(e.n)e.n.forEach(x=>delete x.t);evs.push(e)}
  L.splice(o.ei,1,...evs);return evs[0].id;
}
/* 連符をやめて、最初の音を元の長さに戻す */
function breakTuplet(S,id){const o=buildIndex(S).map.get(id);if(!o||!o.e.tu)return null;const L=voiceOf(S,o.mi,o.pi,o.si,o.vi),tu=o.e.tu,a=L.findIndex(e=>e.tu&&e.tu.i===tu.i),k=L.filter(e=>e.tu&&e.tu.i===tu.i).length,f=clone(L[a]);
  delete f.tu;delete f.dots;const s=splitLen(WHOLE/tu.d*tu.m)[0];f.d=s.d;if(s.dots)f.dots=s.dots;L.splice(a,k,f);tidy(S,o.mi);prune(S);return f.id}
/* 長さを変える。中身と id は保つ */
function setDuration(S,id,d,dots){const o=buildIndex(S).map.get(id);if(!o)return null;const e=clone(o.e);delete e.mr;e.d=d;e.dots=dots;const r=putEvent(S,o,e);prune(S);return r}

/* ---------- 選んだものへの操作。sel = [{id, n?}]（n は和音の中の番号） ---------- */
const uniq=a=>[...new Set(a)];
function eachEvent(S,ids,fn){const ix=buildIndex(S);for(const id of uniq(ids)){const o=ix.map.get(id);if(o)fn(o.e,o,ix)}}
/* 前打音 e.gr は、n が -1（いちばん左）、-2、… で選ぶ。gr が真なら、音符を丸ごと選んだとき前打音も一緒に動かす */
const headOf=(e,n)=>n<0?e.gr&&e.gr[-1-n]:e.n&&e.n[n];
function eachNote(S,sel,fn,gr){const ix=buildIndex(S),seen=new Set(),evs=new Set(),go=(n,o)=>{if(n&&!seen.has(n)){seen.add(n);fn(n,o,ix)}};for(const s of sel){const o=ix.map.get(s.id);if(!o||!o.e.n)continue;if(s.n<0){go(headOf(o.e,s.n),o);continue}evs.add(o.e);o.e.n.forEach((n,i)=>{if(s.n==null||s.n===i)go(n,o)});if(gr&&s.n==null&&o.e.gr)o.e.gr.forEach(g=>go(g,o))}
  evs.forEach(sortNotes)}
function sortNotes(e){e.n.sort((a,b)=>a.p-b.p||a.a-b.a);const s=new Set();e.n=e.n.filter(n=>{const k=n.p+","+n.a;if(s.has(k))return false;s.add(k);return true})}
function deleteSel(S,sel){
  const ix=buildIndex(S),mis=new Set(),drop=new Map(),gd=new Set();
  for(const s of sel){const o=ix.map.get(s.id);if(!o)continue;mis.add(o.mi);if(s.n<0){gd.add(headOf(o.e,s.n));continue}if(s.n!=null&&o.e.n&&o.e.n.length>1){const d=drop.get(o.e);if(d!=="all")drop.set(o.e,(d||new Set()).add(s.n))}else drop.set(o.e,"all")}
  for(const[e,d]of drop){if(d!=="all"&&d.size<e.n.length){e.n=e.n.filter((_,i)=>!d.has(i));continue}
    if(e.r){for(const k of["ch","dy","tx","ar","ly","hid"])delete e[k];continue}
    for(const k of["n","ar","ly","stem","bm","tx","dy","gr","gs"])delete e[k];e.r=1}
  if(gd.size)for(const s of sel){const o=ix.map.get(s.id),e=o&&o.e;if(e&&e.gr){e.gr=e.gr.filter(g=>!gd.has(g));if(!e.gr.length){delete e.gr;delete e.gs}}}
  mis.forEach(mi=>tidy(S,mi));prune(S);
}
/* 端がなくなった線を片づける */
function prune(S){const m=buildIndex(S).map;S.spans=S.spans.filter(s=>{const a=m.get(s.a),b=m.get(s.b);return a&&b&&a.abs<=b.abs&&(s.type!=="slur"||(s.a!==s.b&&a.e.n&&b.e.n))})}
/* kind：semi（半音）・oct（オクターブ）・dia（調に沿った度） */
function movePitch(S,sel,kind,k,concert){
  eachNote(S,sel,(n,o,ix)=>{if(isDrum(S.parts[o.pi])){if(kind==="semi")n.a=k>0&&DRUM[nearDrum(n.p)][1]?1:0;else{n.p=DRUM_POS[clamp(DRUM_POS.indexOf(nearDrum(n.p))+(kind==="oct"?Math.sign(k):k),0,DRUM_POS.length-1)];n.a=0}return}
    const T=dispTr(S.parts[o.pi],ix.at[o.mi].key,concert),w=toDisp(n,T);let r;
    if(kind==="oct")r={p:w.p+7*k,a:w.a};else if(kind==="dia"){r={p:w.p+k,a:0};r.a=keyAlter(r.p,T.key)}else r=spell(midiOf(w)+k,T.key,Math.sign(k));
    const c=fromDisp(r,T),m=midiOf(c);if(m<12||m>119)return;n.p=c.p;n.a=c.a;delete n.ac;delete n.s},true);
}
/* 記譜音の変化を決める */
function setAlter(S,sel,a,concert){eachNote(S,sel,(n,o,ix)=>{if(isDrum(S.parts[o.pi])){n.a=a>0&&DRUM[nearDrum(n.p)][1]?1:0;return}const T=dispTr(S.parts[o.pi],ix.at[o.mi].key,concert),w=toDisp(n,T),c=fromDisp({p:w.p,a},T);n.p=c.p;n.a=c.a;delete n.s})}
/* 選んだ音の k 度上（下）に音を足す。k は記譜の度数の差か、記譜音から差を決める関数 */
function addInterval(S,sel,k,concert){
  const ix=buildIndex(S),add=new Map();for(const s of sel){const o=ix.map.get(s.id);if(!o||!o.e.n)continue;const b=s.n!=null&&o.e.n[s.n]||o.e.n[typeof k==="number"&&k<0?0:o.e.n.length-1],T=dispTr(S.parts[o.pi],ix.at[o.mi].key,concert),w=toDisp(b,T),d=typeof k==="number"?k:k(w),p=w.p+d,q=isDrum(S.parts[o.pi])?{p:DRUM_POS.filter(x=>d>0?x>=p:x<=p).sort((a,b)=>Math.abs(a-p)-Math.abs(b-p))[0]??nearDrum(p),a:0}:fromDisp({p,a:Math.abs(d)===7?w.a:keyAlter(p,T.key)},T),m=midiOf(q);if(m>=12&&m<=119)add.set(o.e,(add.get(o.e)||[]).concat(q))}
  for(const[e,L]of add){e.n.push(...L);sortNotes(e)}return add.size;
}
/* 練習番号を付け外しする。直前の番号の次の文字にする */
function toggleReh(S,mi){const m=S.measures[mi];if(m.reh){delete m.reh;return}let last="";for(let i=0;i<mi;i++)if(/^([A-Y]|\d+)$/.test(S.measures[i].reh||""))last=S.measures[i].reh;m.reh=!last?"A":/\d/.test(last)?String(+last+1):String.fromCharCode(last.charCodeAt(0)+1)}
function toggleTie(S,sel){let done=0,on=null;eachNote(S,sel,(n,o,ix)=>{if(!o.e.n.includes(n))return;const x=ix.seq[o.k][o.i+1];if(!x||!x.e.n||!x.e.n.some(q=>midiOf(q)===midiOf(n))||Math.abs(x.abs-o.abs-o.dur)>1){if(n.t){delete n.t;done++}return}if(on==null)on=!n.t;if(on)n.t=1;else delete n.t;done++});return done}
/* 前打音を足す。slash は短前打音（斜線付き）。前打音を選んでいれば、その後ろに 1 つ増やす。戻り値：選ぶ音 {id, n} */
function addGrace(S,sel,slash){const ix=buildIndex(S);let r=null;for(const s of sel){const o=ix.map.get(s.id);if(!o||!o.e.n)continue;const e=o.e,g=e.gr=e.gr||[],drum=isDrum(S.parts[o.pi]);if(s.n>=0||s.n==null){if(g.length){if(!!e.gs===!!slash){delete e.gr;delete e.gs;r=r||{id:s.id};continue}if(slash)e.gs=1;else delete e.gs;r=r||{id:s.id,n:-1};continue}}
    if(g.length>=8)continue;const at=s.n<0?-s.n:0,b=s.n<0?g[at-1]:e.n[e.n.length-1],key=ix.at[o.mi].key,p=b.p+1;g.splice(at,0,drum?{p:nearDrum(b.p),a:b.a||0}:{p,a:keyAlter(p,key)});if(at===0){if(slash)e.gs=1;else delete e.gs}r=r||{id:s.id,n:-1-at}}return r}
function toggleArt(S,ids,a){let on=null;eachEvent(S,ids,e=>{if(e.r&&a!=="fermata")return;const h=(e.ar||[]).includes(a);if(on==null)on=!h;e.ar=(e.ar||[]).filter(x=>x!==a);if(on)e.ar.push(a);if(!e.ar.length)delete e.ar});return on!=null}
/* 8va などは段ごと、ペダルはパートごと、速さの変化は曲全体で 1 本。選んだ所がもう同じ線の中なら外す */
function addWide(S,type,ids){
  const ix=buildIndex(S),fam=SPAN_FAM[type],key=o=>fam==="oct"?o.pi+"."+o.si:fam==="ped"?""+o.pi:"",L=uniq(ids).map(i=>ix.map.get(i)).filter(Boolean),by={};for(const o of L)(by[key(o)]=by[key(o)]||[]).push(o);let n=0;
  for(const k in by){const q=by[k].sort((a,b)=>a.abs-b.abs),a=q[0],b=q.reduce((x,o)=>o.abs+o.dur>x.abs+x.dur+1||o.abs+o.dur>x.abs+x.dur-1&&o.abs>x.abs?o:x),t0=a.abs,t1=b.abs+b.dur;let off=false;
    S.spans=S.spans.filter(s=>{if(SPAN_FAM[s.type]!==fam)return true;const x=ix.map.get(s.a),y=ix.map.get(s.b);if(!x||!y||key(x)!==k)return true;const u=x.abs,v=y.abs+y.dur;if(v<=t0+1||u>=t1-1)return true;if(s.type===type&&u<=t0+1&&v>=t1-1)off=true;return false});
    if(!off)S.spans.push({id:nid(S),type,a:a.e.id,b:b.e.id,...(type==="rit"?{to:.7}:type==="accel"?{to:1.35}:{})});n++}
  return n}
function addSpan(S,type,ids){
  if(!["slur","hair"].includes(SPAN_FAM[type]))return addWide(S,type,ids);const ix=buildIndex(S),L=uniq(ids).map(i=>ix.map.get(i)).filter(Boolean),by={};for(const o of L)(by[o.k]=by[o.k]||[]).push(o);let n=0;
  for(const k in by){let q=by[k].sort((a,b)=>a.i-b.i);
    if(type==="slur"){q=q.filter(o=>o.e.n);if(q.length===1){const x=ix.seq[k].slice(q[0].i+1).find(o=>o.e.n);if(x)q.push(x)}if(q.length<2)continue}
    const a=q[0].e.id,b=q[q.length-1].e.id,old=S.spans.findIndex(s=>s.type===type&&s.a===a&&s.b===b);if(old>=0)S.spans.splice(old,1);
    else{if(type!=="slur")S.spans=S.spans.filter(s=>{if(!isHair(s))return true;const x=ix.map.get(s.a),y=ix.map.get(s.b);return!x||!y||x.k!==k||y.i<q[0].i||x.i>q[q.length-1].i});S.spans.push({id:nid(S),type,a,b})}n++}
  return n;
}

/* ---------- コピーと貼り付け ---------- */
const flatStaves=S=>S.parts.flatMap((p,pi)=>Array.from({length:p.staves},(_,si)=>({pi,si,part:p})));
function copySel(S,ids){
  const ix=buildIndex(S),L=[],seen=new Set();
  for(const id of uniq(ids)){const o=ix.map.get(id);if(!o||seen.has(id))continue;
    if(o.e.tu){for(const x of ix.seq[o.k])if(x.e.tu&&x.e.tu.i===o.e.tu.i&&!seen.has(x.e.id)){seen.add(x.e.id);L.push(x)}}else{seen.add(id);L.push(o)}}
  if(!L.length)return null;
  const flat=flatStaves(S).map(f=>f.pi+"."+f.si),t0=Math.min(...L.map(o=>o.abs)),t1=Math.max(...L.map(o=>o.abs+o.dur)),s0=Math.min(...L.map(o=>flat.indexOf(o.pi+"."+o.si)));
  const items=[],tu=new Map();L.sort((a,b)=>a.abs-b.abs);
  for(const o of L){const ds=flat.indexOf(o.pi+"."+o.si)-s0,e=clone(o.e);if(e.tu){const k=o.k+"/"+e.tu.i;if(tu.has(k)){tu.get(k).evs.push(e);continue}const it={ds,vi:o.vi,t:o.abs-t0,evs:[e]};tu.set(k,it);items.push(it)}else items.push({ds,vi:o.vi,t:o.abs-t0,dur:o.dur,e})}
  /* 両端とも選んだ中にあるスラーとクレッシェンドも写す */
  return{len:t1-t0,items,spans:S.spans.filter(s=>seen.has(s.a)&&seen.has(s.b)).map(({id,...s})=>s)};
}
/* 戻り値：{ids, lost（置けなかった数）, end} */
function pasteAt(S,clip,pi,si,abs){
  const staves=flatStaves(S),f0=staves.findIndex(f=>f.pi===pi&&f.si===si),ids=[],map=new Map();let lost=0;abs=snapT(abs);
  for(const it of clip.items){const f=staves[f0+it.ds];if(!f){lost++;continue}let at=attrs(S);const T=abs+it.t;
    while(T>=total(at)-1e-6){addMeasure(S);at=attrs(S)}
    if(it.evs){const id=putTuplet(S,f.pi,f.si,it.vi,T,it.evs,false,map);if(id)ids.push(id);else lost++;continue}
    if(bare(it.e)){clearRange(S,f.pi,f.si,it.vi,T,it.dur);continue}
    const mi=measureAt(at,T),e=clone(it.e);delete e.id;const r=putEvent(S,{mi,pi:f.pi,si:f.si,vi:it.vi,t:T-at[mi].abs},e,{flat:true});ids.push(r.id);map.set(it.e.id,r.id)}
  for(const s of clip.spans||[])if(map.has(s.a)&&map.has(s.b))S.spans.push({...s,id:nid(S),a:map.get(s.a),b:map.get(s.b)});
  prune(S);return{ids,lost,end:abs+clip.len};
}

/* ---------- 小節 ---------- */
const BAR_KEYS=["ts","key","tempo"];
function insertMeasures(S,mi,n=1){
  for(let i=0;i<n;i++)S.measures.splice(mi,0,emptyMeasure(S));
  if(mi===0){const a=S.measures[0],b=S.measures[n];for(const k of BAR_KEYS)if(b[k]!=null){a[k]=b[k];delete b[k]}
    for(const p of S.parts)b.st[p.id].forEach((c,si)=>{if(c.clef){a.st[p.id][si].clef=c.clef;delete c.clef}})}
  if(mi>0&&mi===S.measures.length-n&&S.measures[mi-1].bl==="final"){delete S.measures[mi-1].bl;S.measures[S.measures.length-1].bl="final"}
}
function deleteMeasures(S,a,b){
  if(b-a+1>=S.measures.length){for(const p of S.parts)S.measures[0].st[p.id].forEach(c=>c.v=[[restBar(S)]]);S.measures.length=1;prune(S);return}
  const at=attrs(S),next=S.measures[b+1],fin=!next&&S.measures[b].bl==="final",cut=S.measures.slice(a,b+1);
  if(next){for(const k of BAR_KEYS)if(next[k]==null&&cut.some(m=>m[k]!=null))next[k]=at[b+1][k];
    for(const p of S.parts)next.st[p.id].forEach((c,si)=>{if(!c.clef&&cut.some(m=>m.st[p.id][si].clef))c.clef=clefAt(S,p,si,b)})}
  S.measures.splice(a,b-a+1);if(fin)S.measures[S.measures.length-1].bl="final";prune(S);
}
/* 調・テンポなど。前と同じ値なら書かない */
function setBarAttr(S,mi,k,v){const m=S.measures[mi];if(v==null){if(mi>0)delete m[k];return}m[k]=v;if(mi>0&&k!=="tempo"&&JSON.stringify(attrs(S)[mi-1][k])===JSON.stringify(v))delete m[k]}
/* 拍子を変え、次に拍子が変わる所までを新しい長さで組み直す。戻り値：小節線をまたぐため休符にした連符の数 */
function setTimeSig(S,mi,ts,len){
  const at=attrs(S);let end=mi+1;while(end<S.measures.length&&!S.measures[end].ts&&!S.measures[end].len)end++;
  const old=S.measures.slice(mi,end),src=[];
  old.forEach((m,k)=>S.parts.forEach((p,pi)=>m.st[p.id].forEach((c,si)=>c.v.forEach((L,vi)=>{let t=at[mi+k].abs-at[mi].abs;for(const it of toItems(L,at[mi+k].cap)){src.push({pi,si,vi,t,dur:it.dur,tu:!!it.tu,evs:it.evs});t+=it.dur}}))));
  const span=at[end-1].abs+at[end-1].cap-at[mi].abs,cap=WHOLE*ts.n/ts.d,first=len?WHOLE*len.n/len.d:cap,n=Math.max(1,1+Math.ceil((span-first)/cap-1e-6)),fresh=[];
  for(let i=0;i<n;i++){const m=emptyMeasure(S),o=old[i];if(o){for(const k in o)if(k!=="st"&&k!=="len")m[k]=o[k];for(const p of S.parts)o.st[p.id].forEach((c,si)=>{if(c.clef)m.st[p.id][si].clef=c.clef})}fresh.push(m)}
  if(old.length!==n){const bl=old[old.length-1].bl;if(bl){delete fresh[Math.min(n,old.length)-1].bl;fresh[n-1].bl=bl}}
  for(let i=n;i<old.length;i++){const o=old[i];if(o.re)fresh[n-1].re=o.re;for(const k of["key","tempo"])if(o[k]!=null)fresh[n-1][k]=o[k]}
  /* 小節の長さが変わったら、Melodix の曲の何小節目かの印は外す（中身が前後の小節へ動くため） */
  if(first!==at[mi].cap||cap!==at[Math.min(end-1,mi+1)].cap)fresh.forEach(m=>delete m.src);
  fresh[0].ts=ts;if(len)fresh[0].len=len;const next=S.measures[end];if(next&&!next.ts)next.ts=at[end].ts;S.measures.splice(mi,end-mi,...fresh);
  const al=attrs(S),base=al[mi].abs,lim=base+first+(n-1)*cap;let lost=0;
  for(const it of src){const T=base+it.t;if(it.tu){if(T>=lim-1e-6||!putTuplet(S,it.pi,it.si,it.vi,T,it.evs,true))lost++;continue}
    const e=it.evs[0];if(bare(e)||T>=lim-1e-6)continue;const mm=measureAt(al,T);putEvent(S,{mi:mm,pi:it.pi,si:it.si,vi:it.vi,t:T-al[mm].abs},e,{grow:false,flat:true})}
  if(mi>0&&!len&&JSON.stringify(at[mi-1].ts)===JSON.stringify(ts))delete S.measures[mi].ts;
  prune(S);return lost;
}

/* ---------- パート ---------- */
function addPart(S,inst,at=S.parts.length){const p=makePart(S,inst);S.parts.splice(at,0,p);for(const m of S.measures)m.st[p.id]=emptyCells(S,p);numberParts(S);return p}
function removePart(S,pi){if(S.parts.length<2)return;const[p]=S.parts.splice(pi,1);for(const m of S.measures)delete m.st[p.id];prune(S)}
/* 段が減って音が消えるときは変えずに false */
function changeInst(S,pi,inst){
  const p=S.parts[pi],I=INST[inst],n=I.clefs.length;if(n<p.staves&&S.measures.some(m=>m.st[p.id].slice(n).some(c=>c.v.some(L=>L.some(e=>e.n)))))return false;
  for(const m of S.measures){const c=m.st[p.id];while(c.length<n)c.push({v:[[restBar(S)]]});c.length=n;if(m===S.measures[0])c.forEach(x=>delete x.clef)}
  Object.assign(p,{inst,name:plainName(I.name),abbr:I.abbr,staves:n});if(!TABS[inst])delete p.tab;numberParts(S);prune(S);return true;
}
/* 範囲を半音数で移調。度数は半音数から決める */
const semiToDeg=s=>{const o=Math.trunc(s/12),r=s%12,D=[0,1,1,2,2,3,3,4,5,5,6,6];return o*7+(r<0?-D[-r]:D[r])};
function transposeSel(S,sel,semi){const d=semiToDeg(semi);eachNote(S,sel,(n,o)=>{if(isDrum(S.parts[o.pi]))return;let r=shiftPitch(n,d,semi);if(Math.abs(r.a)>1)r=respell(r);const m=midiOf(r);if(m>=12&&m<=119){n.p=r.p;n.a=r.a;delete n.ac;delete n.s}},true);
  eachEvent(S,sel.map(s=>s.id),e=>{if(e.ch)e.ch=transposeChord(e.ch,d,semi)})}

/* ---------- コードネーム ---------- */
function transposeChord(txt,d,c){if(!d&&!c)return txt;return txt.replace(/^([A-G])([#b♯♭]?)|\/([A-G])([#b♯♭]?)/g,(m,a,b,x,y)=>{const s=a||x,t=b||y;let r=shiftPitch({p:28+STEP.indexOf(s),a:t==="#"||t==="♯"?1:t==="b"||t==="♭"?-1:0},mod(d,7),mod(c,12));if(Math.abs(r.a)>1)r=respell(r);return(x?"/":"")+STEP[mod(r.p,7)]+(r.a>0?"#":r.a<0?"b":"")})}

/* ---------- 歌詞 ---------- */
/* 文章を音節に分ける。日本語は小さい字を前の字と一緒に、英語は単語ごと（- で音節） */
function splitLyrics(txt){
  const out=[];for(const w of txt.trim().split(/[\s\u3000]+/)){if(!w)continue;
    if(/^[\x20-\u024f’‘“”–—]+$/.test(w)){const q=w.split("-").filter(Boolean);q.forEach((t,i)=>out.push(i<q.length-1?{t,h:1}:{t}));continue}
    let k=0;for(const ch of w){const last=k?out[out.length-1]:null;if(last&&(/[ゃゅょぁぃぅぇぉっャュョァィゥェォッー、。，．！？）」』]/.test(ch)||/[\x21-\x7e]/.test(ch)&&/[\x21-\x7e]$/.test(last.t)))last.t+=ch;else out.push({t:ch});k++}}
  return out;
}
const tiedFrom=(prev,e)=>!!(prev&&prev.n&&e.n&&prev.n.some(n=>n.t&&e.n.some(x=>midiOf(x)===midiOf(n))));
/* 音節を、id から後ろの音符へ順に付ける。タイの続きは飛ばす */
function pourLyrics(S,id,verse,syl){const ix=buildIndex(S),o=ix.map.get(id);if(!o)return 0;let k=0;const q=ix.seq[o.k];for(let i=o.i;i<q.length&&k<syl.length;i++){const e=q[i].e;if(!e.n||tiedFrom(q[i-1]&&q[i-1].e,e))continue;setLyric(e,verse,syl[k++])}return k}
function setLyric(e,verse,v){e.ly=e.ly||[];while(e.ly.length<=verse)e.ly.push(null);e.ly[verse]=v&&v.t?v:null;while(e.ly.length&&!e.ly[e.ly.length-1])e.ly.pop();if(!e.ly.length)delete e.ly}

/* ---------- 文字で音符を書く（見本とテスト用）。"g4/4 r/8 c5+e5/2. | …"。~ はタイ。調号は自動で効く ---------- */
function writeNotes(S,pi,si,vi,mi,txt){
  const ids=[];txt.split("|").forEach((bar,k)=>{let t=0;while(S.measures.length<=mi+k)addMeasure(S);const at=attrs(S)[mi+k];
    for(const tok of bar.trim().split(/\s+/)){if(!tok||t>=at.cap)continue;const[,b,d,dots,tie]=/^(.+)\/(\d+)(\.*)(~?)$/.exec(tok),ev={d:+d};if(dots)ev.dots=dots.length;
      if(b==="r")ev.r=1;else{ev.n=b.split("+").map(s=>{const[,l,a,o]=/^([a-g])(##|bb|[#bn]?)(-?\d)$/.exec(s),n={p:+o*7+STEP.indexOf(l.toUpperCase()),a:0};n.a=a?{"#":1,b:-1,"##":2,bb:-2,n:0}[a]:keyAlter(n.p,at.key);if(tie)n.t=1;return n});sortNotes(ev)}
      ids.push(putEvent(S,{mi:mi+k,pi,si,vi,t},ev).id);t+=nomTicks(ev)}});return ids;
}
/* 見本：ペツォールトのメヌエット（パブリックドメイン） */
function demoScore(){
  const S=newScore({title:"メヌエット ト長調",composer:"C. ペツォールト",insts:["piano"],key:1,ts:{n:3,d:4},bpm:112,bars:16});S.subtitle="『アンナ・マクダレーナ・バッハのための音楽帳』より";
  const a=writeNotes(S,0,0,0,0,"d5/4 g4/8 a4/8 b4/8 c5/8 | d5/4 g4/4 g4/4 | e5/4 c5/8 d5/8 e5/8 f5/8 | g5/4 g4/4 g4/4 | c5/4 d5/8 c5/8 b4/8 a4/8 | b4/4 c5/8 b4/8 a4/8 g4/8 | f4/4 g4/8 a4/8 b4/8 g4/8 | a4/2. | d5/4 g4/8 a4/8 b4/8 c5/8 | d5/4 g4/4 g4/4 | e5/4 c5/8 d5/8 e5/8 f5/8 | g5/4 g4/4 g4/4 | c5/4 d5/8 c5/8 b4/8 a4/8 | b4/4 c5/8 b4/8 a4/8 g4/8 | a4/4 b4/8 a4/8 g4/8 f4/8 | g4/2.");
  writeNotes(S,0,1,0,0,"g3+b3+d4/2 a3/4 | b3/2. | c4/2. | b3/2. | a3/2. | g3/2. | d4/4 b3/4 g3/4 | d4/4 d3/8 c4/8 b3/8 a3/8 | b3/2 a3/4 | g3/4 b3/4 g3/4 | c4/2. | b3/4 c4/8 b3/8 a3/8 g3/8 | a3/2 f3/4 | g3/2 b3/4 | c4/4 d4/4 d3/4 | g3/2 g2/4");
  const E=k=>buildIndex(S).map.get(a[k]).e,span=(type,x,y)=>S.spans.push({id:nid(S),type,a:a[x],b:a[y]});
  S.measures[0].tempo.txt="Moderato";S.measures[0].rs=true;S.measures[15].re=2;delete S.measures[15].bl;S.measures[8].reh="A";
  E(0).dy="mf";E(32).dy="p";for(const i of[6,7,14,15,38,39,46,47])E(i).ar=["stacc"];
  span("slur",0,4);span("slur",8,12);span("slur",16,20);span("slur",21,25);span("cresc",8,12);return S;
}
const TEMPLATES=[["ピアノ",["piano"]],["歌とピアノ",["voice","piano"]],["リード譜",["voice"]],["弦楽四重奏",["violin","violin","viola","cello"]],["混声四部合唱",["sop","alto","tenor","bass"]],["木管五重奏",["flute","oboe","clarinet","horn","bassoon"]],["金管五重奏",["trumpet","trumpet","horn","trombone","tuba"]],["サクソフォン四重奏",["ssax","asax","tsax","bsax"]],
["フルート",["flute"]],["クラリネット",["clarinet"]],["ソプラノサックス",["ssax"]],["アルトサックス",["asax"]],["テナーサックス",["tsax"]],["バリトンサックス",["bsax"]],
["トランペット",["trumpet"]],["ホルンF",["horn"]],["ホルンC",["hornC"]],["トロンボーン",["trombone"]],["ユーフォニアム",["euph"]],["チューバ",["tuba"]],["ギター",["guitar"]],["ドラム",["drums"]],["バンド",["voice","eguitar","ebass","drums"]]];
/* 読み込んだ楽譜を確かめ、足りないものを補う。壊れていれば例外 */
function checkScore(S){
  const bad=()=>{throw new Error("format")};if(!S||S.v!==1||!Array.isArray(S.parts)||!S.parts.length||!Array.isArray(S.measures)||!S.measures.length)bad();
  S.layout={...LAYOUT0,...S.layout};S.spans=Array.isArray(S.spans)?S.spans:[];for(const k of["title","subtitle","composer","lyricist"])S[k]=String(S[k]||"");let max=0;
  for(const p of S.parts){if(!INST[p.inst])p.inst="piano";p.staves=clamp(p.staves|0||INST[p.inst].clefs.length,1,2);p.id=String(p.id).replace(/[^\w-]/g,"_");p.name=String(p.name||"");p.abbr=String(p.abbr||"");if(typeof p.vol!=="number")p.vol=.8;if(p.tab&&!TABS[p.inst])delete p.tab}
  S.spans=S.spans.filter(s=>s&&SPAN_FAM[s.type]);for(const s of S.spans)if(SPAN_FAM[s.type]==="tempo")s.to=clamp(+s.to||(s.type==="rit"?.7:1.35),.2,4);
  const f=S.measures[0];f.ts=f.ts||{n:4,d:4};if(f.key==null)f.key=0;f.tempo=f.tempo||{bpm:100,d:4,dots:0,txt:""};
  for(const m of S.measures){m.st=m.st||{};for(const p of S.parts){const c=m.st[p.id]=m.st[p.id]||emptyCells(S,p);while(c.length<p.staves)c.push({v:[[restBar(S)]]});
    for(const x of c)for(const L of x.v){if(!Array.isArray(L)||!L.length)bad();for(const e of L){if(!DURS.includes(e.d)||!e.r&&!(Array.isArray(e.n)&&e.n.length))bad();max=Math.max(max,e.id|0,e.tu?e.tu.i|0:0);if(e.gr){e.gr=e.n&&Array.isArray(e.gr)?e.gr.filter(g=>g&&Number.isInteger(g.p)).slice(0,8):[];if(!e.gr.length){delete e.gr;delete e.gs}}}}}}
  S.nid=Math.max(S.nid||0,max+1000);if(!S.link||typeof S.link!=="object"||!S.link.base)delete S.link;
  const at=attrs(S);S.measures.forEach((m,i)=>S.parts.forEach(p=>m.st[p.id].forEach(c=>c.v.forEach(L=>{if(Math.abs(L.reduce((a,e)=>a+evTicks(e,at[i].cap),0)-at[i].cap)>1)bad()}))));
  prune(S);return S;
}
