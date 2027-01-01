/* =========================================================
   楽譜のデータと編集の操作（画面に依存しない）
   ========================================================= */
const PPQ=3360,WHOLE=PPQ*4,DURS=[1,2,4,8,16,32,64];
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
/* 変則チューニング [名前, 1 弦からの高さ] */
const TUNINGS={guitar:[["標準",[64,59,55,50,45,40]],["ドロップ D",[64,59,55,50,45,38]],["ダブルドロップ D",[62,59,55,50,45,38]],["DADGAD",[62,57,55,50,45,38]],["オープン D",[62,57,54,50,45,38]],["オープン G",[62,59,55,50,43,38]],["オープン E",[64,59,56,52,47,40]],["オープン A",[64,61,57,52,45,40]],["オープン C",[64,60,55,48,43,36]],["半音下げ",[63,58,54,49,44,39]],["全音下げ",[62,57,53,48,43,38]],["ドロップ C",[62,57,53,48,43,36]],["7 弦",[64,59,55,50,45,40,35]]],
  ebass:[["標準",[43,38,33,28]],["ドロップ D",[43,38,33,26]],["半音下げ",[42,37,32,27]],["5 弦",[43,38,33,28,23]],["6 弦",[48,43,38,33,28,23]]],ukulele:[["標準（High G）",[69,64,60,67]],["Low G",[69,64,60,55]],["バリトン",[64,59,55,50]]]};
TUNINGS.eguitar=TUNINGS.guitar;
/* パートの弦の、鳴る高さ（カポを含む）。TAB のない楽器なら null */
const openStr=p=>TABS[p.inst]?(p.tun||TABS[p.inst]):null,strOf=p=>{const T=openStr(p);return T&&(p.capo?T.map(v=>v+p.capo):T)},fretMax=p=>FRETS-(p.capo||0);
/* 自然ハーモニクス：開放弦から何半音上が鳴るか → 触れるフレット */
const HARM={12:12,19:7,24:5,28:4,31:3};
/* 弦 T の上で音 n を弾くフレット。弾けなければ -1。人工ハーモニクスは、鳴る高さの 1 オクターブ下を押さえる */
function fretOn(n,t,max){const f=midiOf(n)-t;if(n.hm==="n"&&HARM[f])return HARM[f]<=max?HARM[f]:-1;const g=n.hm?f-12:f;return g>=0&&g<=max?g:-1}
/* パートの音を、弦とフレットに割り当てる。n.s（1 から）があればその弦。前の手の位置から離れず、指の届く形を選ぶ。戻り値：音 → [弦, フレット]（弾けなければない） */
function tabPos(S,ix,pi){
  const out=new Map(),P=S.parts[pi],T=strOf(P),max=fretMax(P);if(!T)return out;let hand=2;const L=[];for(const k in ix.seq)if(+k.split(".")[0]===pi)for(const o of ix.seq[k])if(o.e.n)L.push(o);L.sort((a,b)=>a.abs-b.abs||a.vi-b.vi);
  for(const o of L){const N=[...(o.e.gr||[]).map(g=>[g]),o.e.n].filter(q=>q.length);for(const ns of N){const Q=ns.slice().sort((a,b)=>midiOf(b)-midiOf(a)).slice(0,T.length);let best=null,bc=1e9;const pick=[];
      const go=(i,used,cost)=>{if(cost>=bc)return;if(i===Q.length){const f=pick.filter(x=>x&&x[1]).map(x=>x[1]),span=f.length?Math.max(...f)-Math.min(...f):0,c=cost+span*1.1+(span>4?30:0);if(c<bc){bc=c;best=pick.slice()}return}
        /* 自然ハーモニクスが出る弦があれば、その弦だけを使う */const n=Q[i],Fr=T.map(t=>fretOn(n,t,max)),real=n.hm==="n"&&T.some(t=>HARM[midiOf(n)-t]);let any=false;for(let s=0;s<T.length;s++){if(used>>s&1)continue;const f=Fr[s];if(f<0||real&&!HARM[midiOf(n)-T[s]])continue;if(n.s&&n.s!==s+1&&Fr[n.s-1]>=0&&!(used>>(n.s-1)&1))continue;any=true;pick[i]=[s,f];go(i+1,used|1<<s,cost+(real?[12,7,5,4,3].indexOf(f)*1.5:f?.3*f+.35*Math.abs(f-hand):.2))}
        if(!any){pick[i]=null;go(i+1,used,cost+60)}};go(0,0,0);
      if(best){best.forEach((x,i)=>{if(x)out.set(Q[i],x)});const f=best.filter(x=>x&&x[1]).map(x=>x[1]);if(f.length)hand=Math.min(...f)}}}
  return out}
/* 弾けない音の数（弦の数を超えた和音の音も含む） */
function unplayable(S,ix,pi){const pos=tabPos(S,ix,pi);let n=0;for(const k in ix.seq)if(+k.split(".")[0]===pi)for(const o of ix.seq[k])for(const x of o.e.n||[])if(!pos.has(x))n++;return n}
/* 音 n を、弦 s（1 から）のフレット f の音にする */
function setFret(S,o,n,s,f){const P=S.parts[o.pi],T=strOf(P);if(!T||!T[s-1]||f<0||f>fretMax(P))return false;const A=buildIndex(S).at[o.mi],D=dispTr(P,A.key,false),w=spell(T[s-1]+f+D.c,D.key),q=fromDisp(w,D);n.p=q.p;n.a=q.a;n.s=s;delete n.hm;delete n.ac;return true}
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
/* 位置は、連符の外でも中（書いた長さで数えたとき）でも、64 分音符の倍数にそろえる */
const GRID=WHOLE/64,snapT=t=>Math.floor(t/GRID+1e-3)*GRID;
const durTicks=(d,dots)=>WHOLE/d*(dots===2?1.75:dots===1?1.5:1);
const nomTicks=e=>durTicks(e.d,e.dots);
/* 連符は tu = { i 番号, n 個を, m 個ぶんの長さで, d 音価, up 外側の連符 }。tuChain は外側から順、tuAt は外から lv 番目 */
const TU_DEEP=3,tuChain=tu=>{const L=[];for(;tu;tu=tu.up)L.unshift(tu);return L},tuAt=(e,lv)=>tuChain(e.tu)[lv]||null,tuRoot=tu=>{while(tu&&tu.up)tu=tu.up;return tu},tuLen=tu=>WHOLE/tu.d*tu.m;
const evTicks=(e,cap)=>{if(e.mr)return cap;let t=nomTicks(e);for(let u=e.tu;u;u=u.up)t=t*u.m/u.n;return t};
/* 同じ時刻かどうかを見るための、丸めた位置 */
const tk=t=>Number.isInteger(t)?t:Math.round(t*1000)/1000;
const okDots=(d,dots)=>d===64?0:d===32?Math.min(dots,1):dots;
/* 書ける長さ（長い順）。64 分の付点と 32 分の複付点は使わない */
const SHAPES=[];for(const d of DURS)for(const dots of[0,1,2])if(okDots(d,dots)===dots)SHAPES.push({d,dots,t:durTicks(d,dots)});SHAPES.sort((a,b)=>b.t-a.t);
/* 長さを、書ける長さに分ける（長い順） */
function splitLen(len){const out=[];while(len>0){const s=SHAPES.find(x=>x.t<=len);if(!s)break;out.push(s);len-=s.t}return out}
const isCompound=ts=>ts.d>=8&&ts.n%3===0&&ts.n>3;
/* t から end までを、拍に沿った休符で埋める */
function restShapes(t,end,ts){
  const out=[],comp=ts&&isCompound(ts),beat3=ts&&ts.n===3&&ts.d===4;
  while(end-t>=GRID-1e-6){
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
const LAYOUT0={page:"A4",land:0,margin:15,staff:7,sysGap:10,staffGap:7,density:1,perSys:0,nums:1,font:"mincho",names:1,mrest:1,hide:0};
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
    const full=WHOLE*ts.n/ts.d,cap=m.len?WHOLE*m.len.n/m.len.d:full,a={ts,key,tempo,cap,abs,num:cap<full&&i===0?0:num};if(m.tps&&m.tps.length)tempo=m.tps[m.tps.length-1];if(a.num)num++;abs+=cap;return a});
}
/* ---------- テンポ ----------
   小節の頭は m.tempo、小節の途中は m.tps = [{ t 小節の頭からの位置, bpm, d, dots, txt }]（t の順）。attrs() の tempo は、小節の頭で効いているもの */
const tempoAt=(S,mi,t)=>t<1?S.measures[mi].tempo:(S.measures[mi].tps||[]).find(x=>Math.abs(x.t-t)<1);
function setTempoAt(S,mi,t,v){const m=S.measures[mi];if(t<1){if(v)m.tempo=v;else if(mi>0)delete m.tempo;return}const L=(m.tps||[]).filter(x=>Math.abs(x.t-t)>=1);if(v)L.push({...v,t});L.sort((a,b)=>a.t-b.t);if(L.length)m.tps=L;else delete m.tps}
/* その位置で効いているテンポ */
function tempoNow(S,at,mi,t){let r=at[mi].tempo;for(const x of S.measures[mi].tps||[])if(x.t<=t+1)r=x;return r}
/* 小節 a〜b の途中のテンポを、曲の頭からの位置と一緒に取り出す。区切りを変えたあと、putTempos で同じ位置に戻す */
const takeTempos=(S,at,a,b)=>S.measures.slice(a,b).flatMap((m,k)=>(m.tps||[]).map(x=>({abs:at[a+k].abs+x.t,x})));
function putTempos(S,L){if(!L.length)return;const at=attrs(S),end=total(at);for(const{abs,x}of L){if(abs>=end-1)continue;const mi=measureAt(at,abs+.5),t=tk(abs-at[mi].abs);if(t<1&&S.measures[mi].tempo&&mi)continue;const{t:_,...v}=x;setTempoAt(S,mi,t,v)}}
function clefAt(S,part,si,mi){for(let i=mi;i>=0;i--){const c=S.measures[i].st[part.id][si].clef;if(c)return c}return INST[part.inst].clefs[si]||"G"}
/* id → 場所。seq は声部ごとの並び */
function buildIndex(S){
  const at=attrs(S),map=new Map(),seq={};
  S.measures.forEach((m,mi)=>S.parts.forEach((p,pi)=>m.st[p.id].forEach((c,si)=>c.v.forEach((L,vi)=>{let t=0;const k=pi+"."+si+"."+vi,q=seq[k]=seq[k]||[];
    if(!L)return;L.forEach((e,ei)=>{const dur=evTicks(e,at[mi].cap),o={mi,pi,si,vi,ei,t,abs:at[mi].abs+t,dur,e,k,i:q.length};q.push(o);map.set(e.id,o);t+=dur})}))));
  const oct=[];for(const s of S.spans||[])if(OCT[s.type]){const a=map.get(s.a),b=map.get(s.b);if(a&&b)oct.push({pi:a.pi,si:a.si,a:a.abs,b:b.abs+b.dur,d:OCT[s.type]})}
  return{at,map,seq,oct};
}
/* 線の種類と仲間。同じ仲間どうしは、同じ所に重ねない。join は隣の音符へつなぐもの（gliss グリッサンド、slide スライド、hop ハンマリングとプリング）、pm はパームミュート、ring はレットリング。8va などは鳴る高さを変えず、書く位置だけを d 度ずらす */
const OCT={"8va":7,"8vb":-7,"15ma":14},SPAN_FAM={slur:"slur",cresc:"hair",dim:"hair","8va":"oct","8vb":"oct","15ma":"oct",ped:"ped",rit:"tempo",accel:"tempo",gliss:"join",slide:"join",hop:"join",pm:"pm",ring:"ring"},isHair=s=>SPAN_FAM[s.type]==="hair";
const octOf=(ix,pi,si,abs)=>{for(const o of ix.oct)if(o.pi===pi&&o.si===si&&abs>=o.a-1&&abs<o.b-1)return o.d;return 0};
/* 声部の中で、o のすぐ後ろの音符（休符は飛ばす） */
const nextNote=(ix,o)=>{const q=ix.seq[o.k];for(let i=o.i+1;i<q.length;i++)if(q[i].e.n)return q[i];return null};
const total=at=>at.length?at[at.length-1].abs+at[at.length-1].cap:0;
function measureAt(at,abs){let a=0,b=at.length-1;while(a<b){const m=(a+b+1)>>1;if(at[m].abs<=abs+1e-6)a=m;else b=m-1}return a}

/* ---------- 声部への書き込み ---------- */
/* 連符を 1 つのかたまりにまとめる。lv は連符の深さで、0 なら声部の並び、1 なら 1 つの連符の中（長さは書いた長さで数える） */
function toItems(L,cap,lv=0){const out=[];for(const e of L){const u=e.tu?tuAt(e,lv):null,last=out[out.length-1];if(u&&last&&last.tu&&last.tu.i===u.i)last.evs.push(e);else out.push({dur:u?tuLen(u):lv?nomTicks(e):evTicks(e,cap),evs:[e],tu:u})}return out}
const fromItems=I=>I.flatMap(i=>i.evs);
const mkRests=(S,t,end,ts,tu)=>restShapes(t,end,ts).map(s=>{const e={id:nid(S),d:s.d,r:1};if(s.dots)e.dots=s.dots;if(tu)e.tu=clone(tu);return{dur:s.t,evs:[e],tu:null}});
/* items の [t, t+len) を put で置き換える。はみ出した前の音は短く、後ろは休符に */
function overwrite(S,items,t,len,put,ts,tu){
  const out=[],end=t+len;let pos=0,done=false;const place=()=>{if(!done){out.push(...put);done=true}};
  for(const it of items){const s=pos,e=pos+it.dur;pos=e;
    if(e<=t+1e-6){out.push(it);continue}if(s>=end-1e-6){place();out.push(it);continue}
    if(s<t-1e-6){const o=it.evs[0];if(it.tu||o.r)out.push(...mkRests(S,s,t,ts,tu));else{const sh=splitLen(t-s);sh.forEach((x,i)=>{const c=i?{id:nid(S),n:clone(o.n),...(o.xs?{xs:1}:{})}:clone(o);delete c.dots;c.d=x.d;if(x.dots)c.dots=x.dots;if(tu)c.tu=clone(tu);else delete c.tu;c.n.forEach(n=>{if(i<sh.length-1)n.t=1;else delete n.t});out.push({dur:x.t,evs:[c],tu:null})})}}
    place();
    if(e>end+1e-6)out.push(...mkRests(S,end,e,ts,tu));
  }
  place();return out;
}
const cellOf=(S,mi,pi,si)=>S.measures[mi].st[S.parts[pi].id][si];
/* 声部は 4 つまで。使っていない途中の声部は null。0・2 番（声部 1・3）は棒が上、1・3 番は下 */
const VOICES=4,lowVoice=vi=>vi%2===1;
function voiceOf(S,mi,pi,si,vi){const c=cellOf(S,mi,pi,si);while(c.v.length<vi)c.v.push(null);if(!c.v[vi])c.v[vi]=[restBar(S)];return c.v[vi]}
/* 休みだけの声部を片づける。e.q は、長さを選んで置いた休符（休みだけの小節でも、全休符にまとめない） */
const bare=e=>e.r&&!e.tu&&!e.ch&&!e.dy&&!e.tx&&!e.rn&&!e.fb&&!e.adj&&!(e.ar&&e.ar.length)&&!e.hid;
/* S.busy の間は片づけない（読み込みの途中で、休みの連符だけの声部が消えないように） */
function tidy(S,mi){if(S.busy)return;for(const p of S.parts)for(const c of S.measures[mi].st[p.id]){
  for(let vi=c.v.length-1;vi>0;vi--)if(!c.v[vi]||c.v[vi].every(e=>e.r&&!e.ch&&!e.dy&&!e.tx&&!e.rn&&!e.fb)){if(vi===c.v.length-1)c.v.length=vi;else c.v[vi]=null}
  const L=c.v[0];if(!(L.length===1&&L[0].mr)&&L.every(e=>bare(e)&&!e.q))c.v[0]=[restBar(S)]}}
const addMeasure=S=>{const last=S.measures[S.measures.length-1],m=emptyMeasure(S);if(last.bl==="final"){delete last.bl;m.bl="final"}S.measures.push(m);return m};

/* items（連符の深さ lv の並び）の t が連符の中なら、いちばん内側から順に、入る連符に置く。戻り値：{id, end 終わりの位置}、連符の途中で入らないときは false、連符の外か頭のときは null（頭なら連符ごと置き換えられる） */
function putInTuplet(S,items,t,proto,id,lv){
  let pos=0;for(const it of items){if(it.tu&&t>=pos-.5&&t<pos+it.dur-.5){
      const u=it.tu,r=u.n/u.m,raw=(t-pos)*r,tn=snapT(raw+1),len=nomTicks(proto),inner=toItems(it.evs,0,lv+1),q=putInTuplet(S,inner,raw,proto,id,lv+1);
      if(q){it.evs=fromItems(inner);return{id:q.id,end:pos+q.end/r}}if(q===false)return false;
      if(tn+len>WHOLE/u.d*u.n+1e-6)return tn>0?false:null;
      const e={...proto,id:id||nid(S),tu:clone(u)};it.evs=fromItems(overwrite(S,inner,tn,len,[{dur:len,evs:[e],tu:null}],null,u));return{id:e.id,end:pos+(tn+len)/r}}
    pos+=it.dur}
  return null}
/* 声部の場所 loc（mi,pi,si,vi,t）に、長さ d・dots の音か休符を置く。小節をはみ出したら次へつなぐ。
   戻り値：{id, end:{mi,t}}。連符の中に入らないときは null。flat なら連符の中には入れず、連符ごと上書きする */
function putEvent(S,loc,ev,{grow=true,flat=false}={}){
  let{mi,pi,si,vi,t}=loc;const at=attrs(S),proto=clone(ev);delete proto.tu;delete proto.mr;delete proto.id;proto.dots=okDots(proto.d,proto.dots||0);if(!proto.dots)delete proto.dots;
  const cap=at[mi].cap,items=toItems(voiceOf(S,mi,pi,si,vi),cap);
  if(!flat){const r=putInTuplet(S,items,t,proto,ev.id,0);if(r===false)return null;if(r){cellOf(S,mi,pi,si).v[vi]=fromItems(items);tidy(S,mi);return r.end>=cap-1e-3?{id:r.id,end:{mi:mi+1,t:0}}:{id:r.id,end:{mi,t:tk(r.end)}}}}
  t=snapT(t);
  const first=ev.id||nid(S),full=nomTicks(proto),lastTie=proto.n&&proto.n.map(n=>n.t);let rest=full,id=first;
  while(rest>1e-6){
    if(mi>=S.measures.length){if(!grow)break;addMeasure(S);const z=at[at.length-1];at.push({...z,cap:WHOLE*z.ts.n/z.ts.d})}
    const c=at[mi].cap,V=voiceOf(S,mi,pi,si,vi),len=Math.min(c-t,rest),whole=len===full,last=rest-len<=1e-6;
    let sh=whole?[{d:proto.d,dots:proto.dots||0,t:len}]:splitLen(len);if(!whole&&id===first)sh=sh.reverse();
    const put=sh.map((s,i)=>{const e=id===first?{...clone(proto),id}:proto.n?{id,n:clone(proto.n),...(proto.xs?{xs:1}:{})}:{id,r:1};delete e.dots;e.d=s.d;if(s.dots)e.dots=s.dots;
      if(e.n)e.n.forEach((n,k)=>{if(id!==first)delete n.ac;if(!last||i<sh.length-1||lastTie[k])n.t=1;else delete n.t});id=nid(S);return{dur:s.t,evs:[e],tu:null}});
    cellOf(S,mi,pi,si).v[vi]=fromItems(overwrite(S,toItems(V,c),t,len,put,at[mi].ts));
    tidy(S,mi);rest-=len;t+=len;if(t>=c-1e-6){mi++;t=0}
  }
  return{id:first,end:{mi,t}};
}
/* 範囲を休みにする（絶対位置） */
function clearRange(S,pi,si,vi,abs,len){
  const at=attrs(S);let mi=measureAt(at,abs),t=abs-at[mi].abs;
  while(len>1e-6&&mi<S.measures.length){const c=at[mi].cap,n=Math.min(len,c-t),cell=cellOf(S,mi,pi,si);
    if(cell.v[vi]){cell.v[vi]=n>=c?[restBar(S)]:fromItems(overwrite(S,toItems(cell.v[vi],c),t,n,mkRests(S,t,t+n,at[mi].ts),at[mi].ts));tidy(S,mi)}len-=n;t=0;mi++}
}
/* 連符のかたまりをそのまま置く。小節に収まらなければ null。map には、元の id と置いた id の対応を入れる */
function putTuplet(S,pi,si,vi,abs,evs,keepId,map){
  let at=attrs(S);while(abs>=total(at)-1e-6){addMeasure(S);at=attrs(S)}
  const mi=measureAt(at,abs),t=abs-at[mi].abs,tu=tuRoot(evs[0].tu),dur=tuLen(tu);if(t+dur>at[mi].cap+1e-6)return null;
  /* 連符の番号は、入れ子の内側も付け直す */const ids=new Map(),re=u=>{const up=u.up&&re(u.up);if(!ids.has(u.i))ids.set(u.i,nid(S));const x={...u,i:ids.get(u.i)};if(up)x.up=up;return x},i=(re(tu),ids.get(tu.i)),put=evs.map(e=>({...clone(e),id:keepId?e.id:nid(S),tu:re(e.tu)}));
  cellOf(S,mi,pi,si).v[vi]=fromItems(overwrite(S,toItems(voiceOf(S,mi,pi,si,vi),at[mi].cap),t,dur,[{dur,evs:put,tu:{...tu,i}}],at[mi].ts));tidy(S,mi);if(map)evs.forEach((e,k)=>map.set(e.id,put[k].id));return put[0].id;
}
/* 長さ dur を n 個に分ける連符の形 */
function tupletShape(dur,n){let best=null;for(const d of DURS){const m=dur/(WHOLE/d);if(Number.isInteger(m)&&m<n&&m*2>=n&&(!best||m>best.m))best={n,m,d}}
  if(!best&&n===2)for(const d of DURS)if(dur/(WHOLE/d)===3)best={n:2,m:3,d};return best}
/* 音符 1 つを連符にする。連符の中の音符なら、入れ子になる（3 段まで） */
function makeTuplet(S,id,n){
  const o=buildIndex(S).map.get(id);if(!o||o.e.mr||tuChain(o.e.tu).length>=TU_DEEP)return null;const sh=tupletShape(o.e.tu?nomTicks(o.e):o.dur,n);if(!sh)return null;
  const tu={i:nid(S),...sh,...(o.e.tu?{up:clone(o.e.tu)}:{})},L=voiceOf(S,o.mi,o.pi,o.si,o.vi),evs=[];for(let k=0;k<n;k++){const e=k?{id:nid(S),r:1}:clone(o.e);delete e.dots;delete e.tp;e.d=sh.d;e.tu=clone(tu);if(e.n)e.n.forEach(x=>delete x.t);evs.push(e)}
  L.splice(o.ei,1,...evs);return evs[0].id;
}
/* 連符をやめて、最初の音を元の長さに戻す。入れ子なら、いちばん内側だけをやめる */
function breakTuplet(S,id){const o=buildIndex(S).map.get(id);if(!o||!o.e.tu)return null;const L=voiceOf(S,o.mi,o.pi,o.si,o.vi),tu=o.e.tu,has=e=>tuChain(e.tu).some(u=>u.i===tu.i),a=L.findIndex(has),k=L.filter(has).length,f=clone(L[a]);
  if(tu.up)f.tu=clone(tu.up);else delete f.tu;delete f.dots;delete f.tp;/* 6 個を 5 個ぶん、のような連符は、1 つの音符では書けない長さになるので、タイでつなぐ */const sh=splitLen(tuLen(tu)),put=sh.map((s,i)=>{const e=i?{id:nid(S),...(f.n?{n:clone(f.n),...(f.xs?{xs:1}:{})}:{r:1}),...(f.tu?{tu:clone(f.tu)}:{})}:f;e.d=s.d;if(s.dots)e.dots=s.dots;return e});if(f.n)put.forEach((e,i)=>{if(i<put.length-1)e.n.forEach(n=>n.t=1)});L.splice(a,k,...put);tidy(S,o.mi);prune(S);return f.id}
/* 長さを変える。中身と id は保つ */
function setDuration(S,id,d,dots){const o=buildIndex(S).map.get(id);if(!o)return null;const e=clone(o.e);delete e.mr;e.d=d;e.dots=dots;const r=putEvent(S,o,e);prune(S);return r}

/* 声部の中で、場所 c（mi,t）にかかっている音符か休符 */
const evAt=(ix,c)=>(ix.seq[c.pi+"."+c.si+"."+c.vi]||[]).find(o=>o.mi===c.mi&&c.t>=o.t-1&&c.t<o.t+o.dur-1);
/* 声部の、位置 abs から後ろにある中身を delta だけ後ろ（負なら前）へずらす。id は保つ。連符が小節線をまたぐことになるときは false（途中まで書き換えるので、写しで試してから使う） */
function shiftTail(S,pi,si,vi,abs,delta){
  const q=(buildIndex(S).seq[pi+"."+si+"."+vi]||[]).filter(o=>o.abs>=abs-1),full=o=>!bare(o.e);let last=q.length-1;while(last>=0&&!full(q[last]))last--;
  const G=[];for(let i=0;i<=last;i++){const o=q[i],u=tuRoot(o.e.tu),g=G[G.length-1];if(u&&g&&g.u===u.i)g.evs.push(clone(o.e));else if(u||full(o))G.push({abs:o.abs,u:u&&u.i,evs:[clone(o.e)],dur:o.dur})}
  const a=Math.min(abs,abs+delta),end=last<0?abs:q[last].abs+q[last].dur;if(end>a)clearRange(S,pi,si,vi,a,end-a);S.busy=1;
  try{for(const g of G){const to=g.abs+delta;let at=attrs(S);while(to>=total(at)-1){addMeasure(S);at=attrs(S)}if(g.u){if(putTuplet(S,pi,si,vi,to,g.evs,true)==null)return false;continue}
      const mi=measureAt(at,to+.5),e=g.evs[0];if(e.mr){const s=SHAPES.find(x=>x.t<=g.dur);e.d=s.d;if(s.dots)e.dots=s.dots}putEvent(S,{mi,pi,si,vi,t:Math.max(0,to-at[mi].abs)},e,{flat:true})}}finally{delete S.busy}
  for(let i=0;i<S.measures.length;i++)tidy(S,i);prune(S);return true}
/* 場所 c の休符を、長さ d・dots に合わせる（音を置いて進んだ先の休符）。後ろの休符が足りなければ変えない */
function fitRest(S,c,d,dots){
  const ix=buildIndex(S),o=evAt(ix,c);if(!o||o.e.mr||!bare(o.e)||Math.abs(o.t-c.t)>1)return;const want=durTicks(d,dots),q=ix.seq[o.k];let end=o.t+o.dur,i=o.i+1;
  while(end-o.t<want-1&&q[i]&&q[i].mi===o.mi&&bare(q[i].e))end+=q[i++].dur;if(end-o.t<want-1||Math.abs(o.dur-want)<1)return;
  const e={id:o.e.id,d,r:1};if(dots)e.dots=dots;cellOf(S,o.mi,o.pi,o.si).v[o.vi].splice(o.ei,i-o.i,e,...fromItems(mkRests(S,o.t+want,end,ix.at[o.mi].ts)))}
/* 休符 id の長さを d・dots に変える。短くしたら、元の長さを同じ休符で埋める。長くしたら、小節の終わりまでの範囲で後ろのものを使う */
function splitRest(S,id,d,dots){
  const ix=buildIndex(S),o=ix.map.get(id);if(!o||!o.e.r||o.e.tu)return false;const A=ix.at[o.mi],want=durTicks(d,dots),len=Math.min(A.cap-o.t,Math.max(want,o.dur)),out=[];let t=o.t;
  while(o.t+len-t>=want-1){const e={id:out.length?nid(S):id,d,r:1,q:1};if(dots)e.dots=dots;out.push({dur:want,evs:[e],tu:null});t+=want}
  const R=mkRests(S,t,o.t+len,A.ts);R.forEach(r=>{r.evs[0].q=1});if(!out.length&&R.length)R[0].evs[0].id=id;out.push(...R);for(const k of["ch","dy","tx","rn","fb"])if(o.e[k])out[0].evs[0][k]=o.e[k];
  const L=voiceOf(S,o.mi,o.pi,o.si,o.vi);cellOf(S,o.mi,o.pi,o.si).v[o.vi]=fromItems(overwrite(S,toItems(L,A.cap),o.t,len,out,A.ts));prune(S);return true}

/* ---------- 選んだものへの操作。sel = [{id, n?}]（n は和音の中の番号） ---------- */
const uniq=a=>[...new Set(a)];
function eachEvent(S,ids,fn){const ix=buildIndex(S);for(const id of uniq(ids)){const o=ix.map.get(id);if(o)fn(o.e,o,ix)}}
/* 前打音 e.gr は、n が -1（いちばん左）、-2、… で選ぶ。gr が真なら、音符を丸ごと選んだとき前打音も一緒に動かす */
const headOf=(e,n)=>n<0?e.gr&&e.gr[-1-n]:e.n&&e.n[n];
function eachNote(S,sel,fn,gr){const ix=buildIndex(S),seen=new Set(),evs=new Set(),go=(n,o)=>{if(n&&!seen.has(n)){seen.add(n);fn(n,o,ix)}};for(const s of sel){const o=ix.map.get(s.id);if(!o||!o.e.n)continue;if(s.n<0){go(headOf(o.e,s.n),o);continue}evs.add(o.e);o.e.n.forEach((n,i)=>{if(s.n==null||s.n===i)go(n,o)});if(gr&&s.n==null&&o.e.gr)o.e.gr.forEach(g=>go(g,o))}
  evs.forEach(sortNotes)}
function sortNotes(e){e.n.sort((a,b)=>a.p-b.p||a.a-b.a);const s=new Set();e.n=e.n.filter(n=>{const k=n.p+","+n.a;if(s.has(k))return false;s.add(k);return true})}
/* stay なら、消した音符の所に同じ長さの休符を残す（休みだけになった小節も、まとめない） */
function deleteSel(S,sel,stay){
  const ix=buildIndex(S),mis=new Set(),drop=new Map(),gd=new Set();
  for(const s of sel){const o=ix.map.get(s.id);if(!o)continue;mis.add(o.mi);if(s.n<0){gd.add(headOf(o.e,s.n));continue}if(s.n!=null&&o.e.n&&o.e.n.length>1){const d=drop.get(o.e);if(d!=="all")drop.set(o.e,(d||new Set()).add(s.n))}else drop.set(o.e,"all")}
  for(const[e,d]of drop){if(d!=="all"&&d.size<e.n.length){e.n=e.n.filter((_,i)=>!d.has(i));continue}
    if(e.r){for(const k of["ch","dy","tx","ar","ly","hid","rn","fb","adj"])delete e[k];continue}
    for(const k of["n","ar","ly","stem","bm","tx","dy","gr","gs","tr","tp","xs","adj"])delete e[k];e.r=1;if(stay)e.q=1}
  if(gd.size)for(const s of sel){const o=ix.map.get(s.id),e=o&&o.e;if(e&&e.gr){e.gr=e.gr.filter(g=>!gd.has(g));if(!e.gr.length){delete e.gr;delete e.gs}}}
  mis.forEach(mi=>tidy(S,mi));prune(S);
}
/* 端がなくなった線を片づける */
function prune(S){const ix=buildIndex(S),m=ix.map;
  /* 相手のなくなった、2 つの音符のトレモロは 1 つの音符のものに戻す */for(const k in ix.seq){const q=ix.seq[k];for(let i=0;i<q.length;i++){if(q[i].e.adj)tidyAdj(q[i].e);if(q[i].e.tp){const o=q[i],n=q[i+1];if(n&&n.mi===o.mi&&trPair([o.e,n.e],0)){delete n.e.tr;delete n.e.tp}else delete o.e.tp}}}
  S.spans=S.spans.filter(s=>{const a=m.get(s.a),b=m.get(s.b),f=SPAN_FAM[s.type];if(!a||!b||a.abs>b.abs)return false;if(f==="join")return!!a.e.n&&nextNote(ix,a)===b;return f!=="slur"||(s.a!==s.b&&a.e.n&&b.e.n)})}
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
/* 8va・パームミュートなどは段ごと、ペダルはパートごと、速さの変化は曲全体で 1 本。選んだ所がもう同じ線の中なら外す */
function addWide(S,type,ids){
  const ix=buildIndex(S),fam=SPAN_FAM[type],key=o=>fam==="oct"||fam==="pm"||fam==="ring"?o.pi+"."+o.si:fam==="ped"?""+o.pi:"",L=uniq(ids).map(i=>ix.map.get(i)).filter(Boolean),by={};for(const o of L)(by[key(o)]=by[key(o)]||[]).push(o);let n=0;
  for(const k in by){const q=by[k].sort((a,b)=>a.abs-b.abs),a=q[0],b=q.reduce((x,o)=>o.abs+o.dur>x.abs+x.dur+1||o.abs+o.dur>x.abs+x.dur-1&&o.abs>x.abs?o:x),t0=a.abs,t1=b.abs+b.dur;let off=false;
    S.spans=S.spans.filter(s=>{if(SPAN_FAM[s.type]!==fam)return true;const x=ix.map.get(s.a),y=ix.map.get(s.b);if(!x||!y||key(x)!==k)return true;const u=x.abs,v=y.abs+y.dur;if(v<=t0+1||u>=t1-1)return true;if(s.type===type&&u<=t0+1&&v>=t1-1)off=true;return false});
    if(!off)S.spans.push({id:nid(S),type,a:a.e.id,b:b.e.id,...(type==="rit"?{to:.7}:type==="accel"?{to:1.35}:{})});n++}
  return n}
/* 隣の音符へつなぐ線。選んだ音符が続いていれば、その間すべてに付ける。1 つだけなら、すぐ後ろの音符へ。もう全部に付いていれば外す */
function addJoin(S,type,ids){
  const ix=buildIndex(S),set=new Set(ids),L=uniq(ids).map(i=>ix.map.get(i)).filter(o=>o&&o.e.n),P=[];for(const o of L){const n=nextNote(ix,o);if(n&&(L.length===1||set.has(n.e.id)))P.push([o.e.id,n.e.id])}
  if(!P.length)return 0;const is=(s,[a,b])=>SPAN_FAM[s.type]==="join"&&s.a===a&&s.b===b,on=P.every(p=>S.spans.some(s=>s.type===type&&is(s,p)));
  S.spans=S.spans.filter(s=>!P.some(p=>is(s,p)));if(!on)for(const[a,b]of P)S.spans.push({id:nid(S),type,a,b});return P.length}
/* トレモロ。k は線の数（1〜4）、pair なら隣の音符と交互に鳴らす。もう同じなら外す。戻り値：付けたか外した数 */
const trPair=(L,i)=>{const e=L[i],n=L[i+1];return!!(e&&n&&e.tr&&e.tp&&e.n&&n.n&&e.d>=2&&n.d===e.d&&(n.dots||0)===(e.dots||0)&&JSON.stringify(e.tu||0)===JSON.stringify(n.tu||0))};
function setTrem(S,ids,k,pair){
  const ix=buildIndex(S),L=uniq(ids).map(i=>ix.map.get(i)).filter(o=>o&&o.e.n).sort((a,b)=>a.abs-b.abs),T=[];
  if(pair){const used=new Set();for(const o of L){if(used.has(o.e))continue;const n=ix.seq[o.k][o.i+1],V=[{...o.e,tr:k,tp:1},n&&n.e];if(!n||n.mi!==o.mi||!trPair(V,0))continue;T.push([o.e,n.e]);used.add(n.e)}}else for(const o of L)T.push([o.e]);
  const on=T.length&&T.every(([e])=>e.tr===k&&!!e.tp===!!pair);for(const[e,n]of T){delete e.tr;delete e.tp;if(n){delete n.tr;delete n.tp}if(!on){e.tr=k;if(pair)e.tp=1}}return T.length}
/* もう一方の段に書く（段をまたぐ連桁）。dir は、書く段（0 上、1 下）か、null（元に戻す） */
function setCross(S,ids,to){let n=0;eachEvent(S,ids,(e,o)=>{if(!e.n||S.parts[o.pi].staves!==2)return;n++;if(to==null||to===o.si)delete e.xs;else e.xs=1});return n}
function addSpan(S,type,ids){
  if(SPAN_FAM[type]==="join")return addJoin(S,type,ids);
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
    if(o.e.tu){const root=tuRoot(o.e.tu).i;for(const x of ix.seq[o.k])if(x.e.tu&&tuRoot(x.e.tu).i===root&&!seen.has(x.e.id)){seen.add(x.e.id);L.push(x)}}else{seen.add(id);L.push(o)}}
  if(!L.length)return null;
  const flat=flatStaves(S).map(f=>f.pi+"."+f.si),t0=Math.min(...L.map(o=>o.abs)),t1=Math.max(...L.map(o=>o.abs+o.dur)),s0=Math.min(...L.map(o=>flat.indexOf(o.pi+"."+o.si)));
  const items=[],tu=new Map();L.sort((a,b)=>a.abs-b.abs);
  for(const o of L){const ds=flat.indexOf(o.pi+"."+o.si)-s0,e=clone(o.e);if(e.tu){const k=o.k+"/"+tuRoot(e.tu).i;if(tu.has(k)){tu.get(k).evs.push(e);continue}const it={ds,vi:o.vi,t:o.abs-t0,evs:[e]};tu.set(k,it);items.push(it)}else items.push({ds,vi:o.vi,t:o.abs-t0,dur:o.dur,e})}
  /* 両端とも選んだ中にあるスラーとクレッシェンドも写す */
  return{len:t1-t0,items,spans:S.spans.filter(s=>seen.has(s.a)&&seen.has(s.b)).map(({id,...s})=>s)};
}
/* 戻り値：{ids, lost（置けなかった数）, end} */
function pasteAt(S,clip,pi,si,abs){
  const staves=flatStaves(S),f0=staves.findIndex(f=>f.pi===pi&&f.si===si),ids=[],map=new Map();let lost=0;abs=snapT(abs);
  /* 1 段の楽器に貼るときは、もう一方の段に書く印を外す */const noXs=({xs,...e})=>e;for(let it of clip.items){const f=staves[f0+it.ds];if(!f){lost++;continue}if(f.part.staves!==2)it=it.evs?{...it,evs:it.evs.map(noXs)}:{...it,e:noXs(it.e)};let at=attrs(S);const T=abs+it.t;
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
  if(next){for(const k of BAR_KEYS)if(next[k]==null&&cut.some(m=>m[k]!=null||k==="tempo"&&m.tps)){next[k]=at[b+1][k];if(k==="tempo"){const{t,...v}=next[k];next[k]=v}}
    for(const p of S.parts)next.st[p.id].forEach((c,si)=>{if(!c.clef&&cut.some(m=>m.st[p.id][si].clef))c.clef=clefAt(S,p,si,b)})}
  S.measures.splice(a,b-a+1);if(fin)S.measures[S.measures.length-1].bl="final";prune(S);
}
/* 調・テンポなど。前と同じ値なら書かない */
function setBarAttr(S,mi,k,v){const m=S.measures[mi];if(v==null){if(mi>0)delete m[k];return}m[k]=v;if(mi>0&&k!=="tempo"&&JSON.stringify(attrs(S)[mi-1][k])===JSON.stringify(v))delete m[k]}
/* 拍子を変え、次に拍子が変わる所までを新しい長さで組み直す。戻り値：小節線をまたぐため休符にした連符の数 */
function setTimeSig(S,mi,ts,len){
  const at=attrs(S);let end=mi+1;while(end<S.measures.length&&!S.measures[end].ts&&!S.measures[end].len)end++;
  const old=S.measures.slice(mi,end),src=[];
  old.forEach((m,k)=>S.parts.forEach((p,pi)=>m.st[p.id].forEach((c,si)=>c.v.forEach((L,vi)=>{if(!L)return;let t=at[mi+k].abs-at[mi].abs;for(const it of toItems(L,at[mi+k].cap)){src.push({pi,si,vi,t,dur:it.dur,tu:!!it.tu,evs:it.evs});t+=it.dur}}))));
  const span=at[end-1].abs+at[end-1].cap-at[mi].abs,cap=WHOLE*ts.n/ts.d,first=len?WHOLE*len.n/len.d:cap,n=Math.max(1,1+Math.ceil((span-first)/cap-1e-6)),fresh=[],tempos=takeTempos(S,at,mi,end);
  for(let i=0;i<n;i++){const m=emptyMeasure(S),o=old[i];if(o){for(const k in o)if(k!=="st"&&k!=="len"&&k!=="tps")m[k]=o[k];for(const p of S.parts)o.st[p.id].forEach((c,si)=>{if(c.clef)m.st[p.id][si].clef=c.clef})}fresh.push(m)}
  if(old.length!==n){const bl=old[old.length-1].bl;if(bl){delete fresh[Math.min(n,old.length)-1].bl;fresh[n-1].bl=bl}}
  for(let i=n;i<old.length;i++){const o=old[i];if(o.re)fresh[n-1].re=o.re;for(const k of["key","tempo"])if(o[k]!=null)fresh[n-1][k]=o[k]}
  /* 小節の長さが変わったら、Melodix の曲の何小節目かの印は外す（中身が前後の小節へ動くため） */
  if(first!==at[mi].cap||cap!==at[Math.min(end-1,mi+1)].cap)fresh.forEach(m=>delete m.src);
  fresh[0].ts=ts;if(len)fresh[0].len=len;const next=S.measures[end];if(next&&!next.ts)next.ts=at[end].ts;S.measures.splice(mi,end-mi,...fresh);
  const al=attrs(S),base=al[mi].abs,lim=base+first+(n-1)*cap;let lost=0;
  for(const it of src){const T=base+it.t;if(it.tu){if(T>=lim-1e-6||!putTuplet(S,it.pi,it.si,it.vi,T,it.evs,true))lost++;continue}
    const e=it.evs[0];if(bare(e)||T>=lim-1e-6)continue;const mm=measureAt(al,T);putEvent(S,{mi:mm,pi:it.pi,si:it.si,vi:it.vi,t:T-al[mm].abs},e,{grow:false,flat:true})}
  if(mi>0&&!len&&JSON.stringify(at[mi-1].ts)===JSON.stringify(ts))delete S.measures[mi].ts;
  putTempos(S,tempos);prune(S);return lost;
}

/* ---------- パート ---------- */
function addPart(S,inst,at=S.parts.length){const p=makePart(S,inst);S.parts.splice(at,0,p);for(const m of S.measures)m.st[p.id]=emptyCells(S,p);numberParts(S);return p}
function removePart(S,pi){if(S.parts.length<2)return;const[p]=S.parts.splice(pi,1);for(const m of S.measures)delete m.st[p.id];prune(S)}
/* 段が減って音が消えるときは変えずに false */
function changeInst(S,pi,inst){
  const p=S.parts[pi],I=INST[inst],n=I.clefs.length;if(n<p.staves&&S.measures.some(m=>m.st[p.id].slice(n).some(c=>c.v.some(L=>L&&L.some(e=>e.n)))))return false;
  for(const m of S.measures){const c=m.st[p.id];while(c.length<n)c.push({v:[[restBar(S)]]});c.length=n;if(m===S.measures[0])c.forEach(x=>delete x.clef)}
  if(n<2)for(const m of S.measures)for(const c of m.st[p.id])for(const L of c.v)for(const e of L||[])delete e.xs;
  if(TABS[p.inst]!==TABS[inst]&&JSON.stringify(TABS[p.inst])!==JSON.stringify(TABS[inst])){delete p.tun;delete p.capo}Object.assign(p,{inst,name:plainName(I.name),abbr:I.abbr,staves:n});if(!TABS[inst])delete p.tab;numberParts(S);prune(S);return true;
}
/* パートを左右に振る。歌・ベース・打楽器は、1 つずつなら真ん中に置く */
function autoPan(S){const one=k=>S.parts.filter(p=>INST[p.inst].snd===k).length===1,mid=p=>["voice","bass","drum"].includes(INST[p.inst].snd)&&one(INST[p.inst].snd),L=S.parts.filter(p=>!mid(p));for(const p of S.parts)delete p.pan;if(L.length>1)L.forEach((p,i)=>{const v=+((i/(L.length-1)-.5)*1.1).toFixed(2);if(v)p.pan=v})}
/* 範囲を半音数で移調。度数は半音数から決める */
const semiToDeg=s=>{const o=Math.trunc(s/12),r=s%12,D=[0,1,1,2,2,3,3,4,5,5,6,6];return o*7+(r<0?-D[-r]:D[r])};
function transposeSel(S,sel,semi){const d=semiToDeg(semi);eachNote(S,sel,(n,o)=>{if(isDrum(S.parts[o.pi]))return;let r=shiftPitch(n,d,semi);if(Math.abs(r.a)>1)r=respell(r);const m=midiOf(r);if(m>=12&&m<=119){n.p=r.p;n.a=r.a;delete n.ac;delete n.s}},true);
  eachEvent(S,sel.map(s=>s.id),e=>{if(e.ch)e.ch=transposeChord(e.ch,d,semi)})}

/* ---------- 位置の手直し ----------
   自動で決めた位置からのずれ（sp）を、音符か休符の e.adj に持つ。x・y 本体、st 棒の長さ、ほかは印ごとの [x, y]。線は s.adj = [x, y] */
const ADJ={n:"音符",st:"棒の長さ",ar:"奏法",dy:"強弱",tx:"文字",ch:"コードネーム",ly:"歌詞",rn:"和音記号",fb:"数字付き低音"},adjOf=(e,k)=>k==="n"?[e.adj&&e.adj.x||0,e.adj&&e.adj.y||0]:k==="st"?[0,e.adj&&e.adj.st||0]:e.adj&&e.adj[k]||[0,0];
const adjNum=v=>{v=+v;return isFinite(v)?+clamp(v,-30,30).toFixed(2):0};
function setAdj(e,k,x,y){const a={...e.adj};x=adjNum(x);y=adjNum(y);if(k==="n"){if(x)a.x=x;else delete a.x;if(y&&e.r)a.y=y;else delete a.y}else if(k==="st"){if(y)a.st=y;else delete a.st}else if(x||y)a[k]=[x,y];else delete a[k];if(Object.keys(a).length)e.adj=a;else delete e.adj}
/* 印がなくなったら、その手直しも外す */
function tidyAdj(e){const a=e.adj;for(const k in a)if(k==="st"||k==="ar"&&!(e.ar&&e.ar.length)||!["x","y","ar","st"].includes(k)&&!e[k])if(k!=="st"||!e.n)delete a[k];if(!Object.keys(a).length)delete e.adj}
function setSpanAdj(s,x,y){x=adjNum(x);y=adjNum(y);if(x||y)s.adj=[x,y];else delete s.adj}
/* 手直しをすべて外す。ids がなければ曲全体 */
function clearAdj(S,ids){let n=0;const set=ids&&new Set(ids),ix=buildIndex(S);for(const o of ix.map.values())if(o.e.adj&&(!set||set.has(o.e.id))){delete o.e.adj;n++}for(const s of S.spans)if(s.adj){const a=ix.map.get(s.a),b=ix.map.get(s.b);if(!set||[...set].some(i=>{const o=ix.map.get(i);return o&&a&&b&&o.pi===a.pi&&o.abs>=a.abs-1&&o.abs<=b.abs+1})){delete s.adj;n++}}return n}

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
  for(const p of S.parts){if(!INST[p.inst])p.inst="piano";p.staves=clamp(p.staves|0||INST[p.inst].clefs.length,1,2);p.id=String(p.id).replace(/[^\w-]/g,"_");p.name=String(p.name||"");p.abbr=String(p.abbr||"");if(typeof p.vol!=="number")p.vol=.8;if(p.tab&&!TABS[p.inst])delete p.tab;if(p.tab)p.tab=p.tab===2?2:1;
    if(p.tun&&!(TABS[p.inst]&&Array.isArray(p.tun)&&p.tun.length>=3&&p.tun.length<=8&&p.tun.every(v=>Number.isInteger(v)&&v>=12&&v<=100)&&p.tun.join()!==TABS[p.inst].join()))delete p.tun;if(p.capo!=null&&!(TABS[p.inst]&&Number.isInteger(p.capo)&&p.capo>0&&p.capo<=12))delete p.capo;if(p.pan!=null&&!(p.pan=clamp(+p.pan||0,-1,1)))delete p.pan}
  S.spans=S.spans.filter(s=>s&&SPAN_FAM[s.type]);for(const s of S.spans)if(SPAN_FAM[s.type]==="tempo")s.to=clamp(+s.to||(s.type==="rit"?.7:1.35),.2,4);for(const s of S.spans)if(s.adj){if(Array.isArray(s.adj))setSpanAdj(s,...s.adj);else delete s.adj}
  const f=S.measures[0];f.ts=f.ts||{n:4,d:4};if(f.key==null)f.key=0;f.tempo=f.tempo||{bpm:100,d:4,dots:0,txt:""};
  for(const m of S.measures){m.st=m.st||{};for(const p of S.parts){const c=m.st[p.id]=m.st[p.id]||emptyCells(S,p);while(c.length<p.staves)c.push({v:[[restBar(S)]]});
    for(const x of c){if(!Array.isArray(x.v)||!x.v[0])bad();x.v.length=Math.min(x.v.length,VOICES);for(const L of x.v){if(L==null)continue;if(!Array.isArray(L)||!L.length)bad();for(const e of L){fixEvent(e,bad);if(!DURS.includes(e.d)||!e.r&&!(Array.isArray(e.n)&&e.n.length))bad();max=Math.max(max,e.id|0,...tuChain(e.tu).map(u=>u.i|0));if(e.gr){e.gr=e.n&&Array.isArray(e.gr)?e.gr.filter(g=>g&&Number.isInteger(g.p)).slice(0,8):[];if(!e.gr.length){delete e.gr;delete e.gs}}}}}}}
  S.nid=Math.max(S.nid||0,max+1000);if(!S.link||typeof S.link!=="object"||!S.link.base)delete S.link;
  const at=attrs(S);S.measures.forEach((m,i)=>S.parts.forEach(p=>m.st[p.id].forEach(c=>c.v.forEach(L=>{if(L&&Math.abs(L.reduce((a,e)=>a+evTicks(e,at[i].cap),0)-at[i].cap)>1)bad()}))));
  S.measures.forEach((m,i)=>{if(m.tps===undefined)return;const L=(Array.isArray(m.tps)?m.tps:[]).filter(x=>x&&+x.t>=1&&+x.t<at[i].cap-1&&+x.bpm>0&&DURS.includes(x.d));delete m.tps;for(const x of L)setTempoAt(S,i,+x.t,{bpm:clamp(+x.bpm,10,400),d:x.d,dots:x.dots?1:0,txt:String(x.txt||"")})});
  prune(S);return S;
}
/* 音符 1 つに付いた、第 7 回から増えたものを確かめる。壊れたものは外す */
function fixEvent(e,bad){
  let deep=0;for(let u=e.tu;u;u=u.up)if(++deep>TU_DEEP||!DURS.includes(u.d)||!(u.n>0&&u.m>0))bad();
  if(e.tr!==undefined&&!(e.n&&[1,2,3,4].includes(e.tr)))delete e.tr;if(!e.tr)delete e.tp;if(e.xs&&!e.n)delete e.xs;
  for(const k of["rn","fb"])if(e[k]!==undefined){e[k]=String(e[k]).slice(0,60);if(!e[k].trim())delete e[k]}
  if(e.adj!==undefined){const a=e.adj;delete e.adj;if(a&&typeof a==="object")for(const k in ADJ)if(k==="n")setAdj(e,k,a.x||0,a.y||0);else if(k==="st")setAdj(e,k,0,a.st||0);else if(Array.isArray(a[k]))setAdj(e,k,a[k][0],a[k][1])}
  if(Array.isArray(e.n))for(const n of e.n){/* 高さが数でないか、とんでもなく外れていると、加線を書き続けて止まってしまう */if(!n||!Number.isInteger(n.p)||n.p<-7||n.p>90)bad();if(n.hm!==undefined&&n.hm!=="n"&&n.hm!=="a")delete n.hm;if(n.bd!==undefined){const a=n.bd&&+n.bd.a;if(a>=.5&&a<=6)n.bd={a:Math.round(a*2)/2,...(n.bd.r?{r:1}:{}),...(n.bd.p?{p:1}:{})};else delete n.bd}}}
