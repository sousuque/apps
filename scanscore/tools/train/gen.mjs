// ランダムな楽譜（MEI）を作る
export function rng(seed){let a=seed>>>0;const r=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  r.i=(a,b)=>a+Math.floor(r()*(b-a+1));r.u=(a,b)=>a+(b-a)*r();r.p=p=>r()<p;r.c=a=>a[Math.floor(r()*a.length)];r.w=o=>{const e=Object.entries(o);let s=0;for(const x of e)s+=x[1];let t=r()*s;for(const x of e){t-=x[1];if(t<=0)return x[0]}return e[0][0]};return r}
const PN='cdefgab',CLEF={G:{s:'G',l:2,mid:34},F:{s:'F',l:4,mid:22},C3:{s:'C',l:3,mid:28},C4:{s:'C',l:4,mid:26},G8:{s:'G',l:2,mid:27,d:1}};
const clefX=(k,el='clef')=>`<${el} shape="${CLEF[k].s}" line="${CLEF[k].l}"${CLEF[k].d?' dis="8" dis.place="below"':''}/>`;
const SYL='la mi ró the love of my night Dream sing- ing glo- ria in ex- cel- sis De- o when we were a rose is red ka- ze ga hu- ku so- ra ni ah oh Kyrie eleison and I will go to sea a- ve Ma- ri- a'.split(' ');
const TXT=['Allegro','Andante con moto','dolce','cresc.','dim.','rit.','a tempo','legato','Moderato','poco a poco','espress.','Lento','simile','D.C. al Fine','Ped.','pizz.','arco','cantabile','sempre','I.','Vivace assai','div.','con 8va','3','1.','Solo','senza misura'];
const CH=['C','Am7','G7','Dm','F♯m','B♭','E7','Cmaj7','Gsus4','Em/B','A♭','Fdim'];
export function makeMEI(r,o={}){const rich=o.rich||0;
  const kind=r.w({solo:30,piano:36,vp:14,multi:20}),hard=r();
  let staves=[],grp='';
  const cl=()=>r.w({G:60,F:28,C3:7,C4:3,G8:5});
  if(kind==='solo')staves=[cl()];else if(kind==='piano')staves=[r.p(.88)?'G':'F',r.p(.85)?'F':'G'];else if(kind==='vp')staves=[r.p(.8)?'G':'F','G','F'];
  else{const n=r.i(2,5);staves=Array.from({length:n},(_,i)=>i<n/2?r.c(['G','G','C3']):r.c(['F','G','G8','C3','F','C4']))}
  const key=r.p(.2)?0:Math.round((r()-.5)*(r.p(.3)?14:9)),keyS=k=>k===0?'0':Math.abs(k)+(k>0?'s':'f');
  const meters=[[4,4],[4,4],[3,4],[3,4],[2,4],[6,8],[6,8],[2,2],[3,8],[9,8],[12,8],[5,4],[7,8],[3,2],[6,4],[4,2],[2,8],[4,8]];
  if(rich)meters.push([2,2],[2,2],[2,2],[4,4],[12,8],[3,2]);let mt=r.c(meters);const sym=mt=>mt[0]===4&&mt[1]===4&&r.p(rich?.7:.45)?' meter.sym="common"':mt[0]===2&&mt[1]===2&&r.p(rich?.85:.6)?' meter.sym="cut"':'';
  const mt0=mt,sym0=sym(mt),cur=staves.slice(),lab=r.p(.25);
  const sd=(i)=>`<staffDef n="${i+1}" lines="5" clef.shape="${CLEF[staves[i]].s}" clef.line="${CLEF[staves[i]].l}"${CLEF[staves[i]].d?' clef.dis="8" clef.dis.place="below"':''}>${lab?`<label>${r.c(['Violin','Voice','Flöte','Piano','Alto','Vc.'])}</label>`:''}</staffDef>`;
  if(kind==='piano')grp=`<staffGrp symbol="brace" bar.thru="true">${sd(0)}${sd(1)}</staffGrp>`;
  else if(kind==='vp')grp=`<staffGrp>${sd(0)}<staffGrp symbol="brace" bar.thru="true">${sd(1)}${sd(2)}</staffGrp></staffGrp>`;
  else grp=`<staffGrp${staves.length>1?` symbol="${r.c(['bracket','bracket','brace','none'])}" bar.thru="${r.p(.4)}"`:''}>${staves.map((_,i)=>sd(i)).join('')}</staffGrp>`;
  const dens=r.w(rich?{slow:45,mid:38,fast:14,vfast:3}:{slow:20,mid:45,fast:30,vfast:9}),D={slow:{1:14,2:36,4:50,8:14,16:1},mid:{1:3,2:14,4:42,8:36,16:8},fast:{2:4,4:22,8:46,16:26,32:1},vfast:{4:10,8:30,16:42,32:14}}[dens];
  const pRest=r.u(.04,.2),pChord=kind==='piano'||kind==='vp'?r.u(.1,.6):r.p(.25)?r.u(.05,.4):.03,pAcc=r.u(.03,.3),pArt=r.p(.5)?r.u(0,.25):.01,pDot=r.u(.05,.25),pTup=r.p(.4)?r.u(.05,.25):.01,pGr=r.p(.25)?.08:.005,two=r.p(kind==='solo'?.15:.4)?r.u(.2,1):0,lyr=r.p(kind==='piano'?.08:.4),pTie=r.u(0,.15),pSlur=r.u(0,.3),pOrn=r.p(.2)?.05:.003,leap=r.i(2,7),pFing=r.p(.2)?.25:0,pTrem=r.p(.08)?.1:0;
  const nM=r.i(8,kind==='solo'?34:22);const ON={};let tOff=0,id=0,out='',ctl='';const prevLast={};let ending=0;
  const nid=()=>'n'+(++id);
  const note=(p,extra='',inner='')=>`pname="${PN[((p%7)+7)%7]}" oct="${Math.floor(p/7)}"${extra}`;
  for(let m=1;m<=nM;m++){
    if(m>1&&r.p(rich?.16:.05)){const k2=Math.round((r()-.5)*9);let a='';if(r.p(.7))a+=` keysig="${keyS(k2)}"`;if(r.p(.5)||!a){mt=r.c(meters);a+=` meter.count="${mt[0]}" meter.unit="${mt[1]}"${sym(mt)}`}out+=`<scoreDef${a}/>`}
    const cap=mt[0]*32/mt[1];/* 32 分音符の数 */ctl='';let S='';
    for(let s=0;s<staves.length;s++){
      let L='';const nl=r.p(two)?2:1;const mrest=r.p(rich?.1:.04);
      if(r.p(.02)&&!mrest)cur[s]=r.c(['G','F','G','F','C3']);
      let clefCh=r.p(.03);
      for(let l=1;l<=nl;l++){
        if(mrest&&l===1){L+=`<layer n="1"><mRest/></layer>`;break}
        let mid=CLEF[cur[s]].mid+(nl===2?(l===1?3:-4):0),p=mid+r.i(-4,4),t=0,x='',beam='',bN=0,evs=[];
        const sdir=nl===2?` stem.dir="${l===1?'up':'down'}"`:'';
        const flush=()=>{if(!beam)return;x+=bN>1?`<beam>${beam}</beam>`:beam;beam='';bN=0};
        const beatU=mt[1]===8&&mt[0]%3===0?12:mt[1]===2?(r.p(.5)?16:8):8;
        const ev=(du,dots,kind2,inTup)=>{
          if(kind2==='rest'){flush();x+=`<rest dur="${du}"${dots?` dots="${dots}"`:''}/>`;return null}
          p+=r.i(-leap,leap);const lo=mid-(nl===2?6:9),hi=mid+(nl===2?6:9);if(p<lo)p=lo+r.i(0,5);if(p>hi)p=hi-r.i(0,5);if(r.p(.012))p+=r.c([-5,5]);
          const n=r.p(pChord)?r.i(2,4):1,ids=nid(),art=r.p(pArt)?` artic="${r.c(['stacc','stacc','stacc','acc','ten','marc','stacc'])}"`:'';
          const ac=()=>r.p(pAcc)?` accid="${r.w({s:35,f:35,n:35,x:3,ff:3})}"`:'';
          const hs=r.p(.02)?` stem.mod="${r.c(['1slash','2slash','3slash'])}"`:'';
          ON[ids]=[(t+tOff)/8,m];let g='';if(r.p(pGr)){const k=r.i(1,3);const q=Array.from({length:k},(_,i)=>`<note xml:id="${nid()}" grace="${r.c(['acc','unacc'])}" dur="${k>1?16:8}" ${note(p-k+i+(r.p(.5)?1:0))}${r.p(.15)?' accid="s"':''}/>`).join('');g=k>1?`<beam>${q}</beam>`:q}
          const vs=lyr&&l===1&&s===0?`<verse n="1"><syl>${r.c(SYL)}</syl></verse>`:'';
          let e;const at=`xml:id="${ids}" dur="${du}"${dots?` dots="${dots}"`:''}${sdir}${art}${hs}`;
          if(n===1)e=`<note ${at} ${note(p)}${ac()}>${vs}</note>`;
          else{let q=p,ns='';for(let i=0;i<n;i++){const ni=nid();ON[ni]=ON[ids];ns+=`<note xml:id="${ni}" ${note(q)}${ac()}/>`;q+=r.w({1:12,2:45,3:25,4:10,5:8,7:14})|0;if(q>mid+13)break}e=`<chord ${at}>${ns}${vs}</chord>`}
          if(!inTup&&du>=8&&!r.p(.1)){beam+=g+e;bN++}else{flush();x+=g+e;if(inTup)return ids}
          evs.push(ids);
          if(r.p(pOrn))ctl+=r.c([`<trill staff="${s+1}" startid="#${ids}"/>`,`<mordent staff="${s+1}" startid="#${ids}"/>`,`<turn staff="${s+1}" startid="#${ids}"/>`,`<fermata staff="${s+1}" startid="#${ids}"/>`]);
          if(r.p(pFing))ctl+=`<fing staff="${s+1}" startid="#${ids}">${r.i(1,5)}</fing>`;
          if(r.p(.012))ctl+=`<arpeg staff="${s+1}" startid="#${ids}"/>`;
          return ids};
        if(r.p(.06)&&nl===1&&cap===32){x+=ev(1,0,'n')&&''}
        else while(t<cap){
          const left=cap-t,inB=beatU-t%beatU;
          if(t%beatU===0)flush();
          if(r.p(pTup)&&t%8===0&&left>=8){flush();const [num,nb,du,len]=r.c([[3,2,8,8],[3,2,8,8],[3,2,8,8],[3,2,4,16],[3,2,16,4],[6,4,16,8],[5,4,16,8]]);if(len<=left){let c='';const sx=x;x='';let all=1;for(let i=0;i<num;i++){const re=r.p(.08);if(re)all=0;tOff=i*len/num;ev(du,0,re?'rest':'n',1)}tOff=0;c=x;x=sx;x+=`<tuplet num="${num}" numbase="${nb}" bracket.visible="${du===4||r.p(.5)}">${du>=8&&all?`<beam>${c}</beam>`:c}</tuplet>`;t+=len;continue}}
          let du=+r.w(D),len=32/du,dots=0;let k=0;
          while((len>left||(len<8&&t%len)||(len<4&&len>inB))&&k++<9){du*=2;len/=2}
          if(du>32){du=32;len=1}
          if(r.p(pDot)&&len>=2&&len*1.5<=left&&(t+len*1.5)%Math.max(1,len/2)===0&&du<32){dots=1;len*=1.5}
          ev(du,dots,r.p(pRest)?'rest':'n');t+=len;
          if(clefCh&&l===1&&t>=cap/2&&t<cap){flush();cur[s]=r.c(['G','F','C3','G']);x+=clefX(cur[s]);clefCh=0;mid=CLEF[cur[s]].mid;p=mid}
        }
        flush();L+=`<layer n="${l}">${x}</layer>`;
        for(let i=0;i<evs.length-1;i++){if(r.p(pSlur*.4)){const j=Math.min(evs.length-1,i+r.i(1,5));ctl+=`<slur staff="${s+1}" startid="#${evs[i]}" endid="#${evs[j]}"/>`;i=j}}
        const k=s+'.'+l;if(prevLast[k]&&prevLast[k].m===m-1&&evs[0]&&r.p(pTie*2))ctl+=`<${r.p(.7)?'tie':'slur'} staff="${s+1}" startid="#${prevLast[k].id}" endid="#${evs[0]}"/>`;
        if(evs.length)prevLast[k]={m,id:evs[evs.length-1]};
      }
      S+=`<staff n="${s+1}">${L}</staff>`;
      const T=()=>(1+r()*mt[0]*.8).toFixed(2);
      if(r.p(.12))ctl+=`<dynam staff="${s+1}" tstamp="${T()}">${r.c(['p','f','mf','mp','pp','ff','sf','fp','sfz','ppp','fff','p','f','mf'])}</dynam>`;
      if(r.p(.06))ctl+=`<hairpin staff="${s+1}" form="${r.c(['cres','dim'])}" tstamp="1" tstamp2="${r.i(0,1)}m+${r.i(2,mt[0]+1)}"/>`;
      if(r.p(.05))ctl+=`<${r.c(['dir','tempo'])} staff="${s+1}" place="${r.c(['above','below'])}" tstamp="${T()}">${r.c(TXT)}</${'X'}>`.replace(/<(dir|tempo)([\s\S]*)<\/X>/,(a,b,c)=>`<${b}${c}</${b}>`);
      if(r.p(.02))ctl+=`<octave staff="${s+1}" dis="8" dis.place="${r.c(['above','below'])}" tstamp="1" tstamp2="0m+${mt[0]}"/>`;
      if(r.p(.02)&&kind==='piano'&&s===1)ctl+=`<pedal staff="2" dir="down" tstamp="1"/><pedal staff="2" dir="up" tstamp="${mt[0]}"/>`;
    }
    if(r.p(.04)&&hard<.6)for(let k=0;k<3;k++)ctl+=`<harm staff="1" tstamp="${1+k}">${r.c(CH)}</harm>`;
    const right=m===nM?'end':r.p(.04)?'dbl':r.p(rich?.12:.05)?'rptend':r.p(.01)?'rptboth':'',left=r.p(rich?.1:.04)?'rptstart':'';
    const M=`<measure n="${m}"${right?` right="${right}"`:''}${left?` left="${left}"`:''}>${S}${ctl}</measure>`;
    out+=r.p(.03)?`<ending n="${++ending}">${M}</ending>`:M;
  }
  const title=r.p(.5)?`<pgHead><rend halign="center" valign="top">${r.c(['Menuett','Lied ohne Worte','SONATA','Étude No. 3','Morning Song'])}</rend><rend halign="right" valign="bottom">${r.c(['J. S. Bach','arr. K. Yamada','Op. 12 (1884)'])}</rend></pgHead>`:'';
  return{kind,ON,key,mt,mei:`<?xml version="1.0" encoding="UTF-8"?><mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0"><meiHead><fileDesc><titleStmt><title/></titleStmt><pubStmt/></fileDesc></meiHead><music><body><mdiv><score><scoreDef keysig="${keyS(key)}" meter.count="${mt0[0]}" meter.unit="${mt0[1]}"${sym0}>${title}${grp}</scoreDef><section>${out}</section></score></mdiv></body></music></mei>`};
}
export function vOpts(r){return{font:r.w({Leipzig:22,Bravura:20,Gootville:22,Leland:22,Petaluma:4}),svgTextAsPaths:true,scale:100,pageWidth:r.i(1500,2300),pageHeight:2400,unit:9,header:'encoded',footer:'none',breaks:'auto',
  barLineWidth:r.u(.2,.55),beamMaxSlope:r.i(4,18),graceFactor:r.u(.58,.78),hairpinThickness:r.u(.14,.35),ledgerLineThickness:r.u(.16,.4),ledgerLineExtension:r.u(.35,.8),lyricSize:r.u(3.5,5.5),mnumInterval:r.c([0,0,5]),repeatBarLineDotSeparation:r.u(.3,.5),slurMidpointThickness:r.u(.35,1),tieMidpointThickness:r.u(.3,.8),slurEndpointThickness:r.u(.08,.22),tieEndpointThickness:r.u(.08,.22),spacingLinear:r.u(.17,.35),spacingNonLinear:r.u(.5,.7),spacingStaff:r.i(8,18),spacingSystem:r.i(4,14),staffLineWidth:r.u(.12,.28),stemWidth:r.u(.15,.34),thickBarlineThickness:r.u(.8,1.4),staccatoCenter:r.p(.5),bottomMarginArtic:r.u(.5,1),tupletNumHead:r.p(.2),xmlIdSeed:1,spacingBraceGroup:r.i(8,18),spacingBracketGroup:r.i(8,18),multiRestStyle:'auto',barLineSeparation:r.u(.6,1)}}
