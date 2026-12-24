/* =========================================================
   MusicXML 4.0（partwise）の読み書き
   ========================================================= */
const XDUR={1:"whole",2:"half",4:"quarter",8:"eighth",16:"16th",32:"32nd"};
const XCLEF={G:["G",2,0],F:["F",4,0],C:["C",3,0],T:["C",4,0],G8vb:["G",2,-1],G8va:["G",2,1],F8vb:["F",4,-1],P:["percussion",0,0]};
const XART={stacc:["articulations","staccato"],tenuto:["articulations","tenuto"],accent:["articulations","accent"],marcato:["articulations","strong-accent"],stiss:["articulations","staccatissimo"],breath:["articulations","breath-mark"],trill:["ornaments","trill-mark"],turn:["ornaments","turn"],prall:["ornaments","inverted-mordent"],mordent:["ornaments","mordent"],upbow:["technical","up-bow"],downbow:["technical","down-bow"]};
const XKIND=[["maj7","major-seventh"],["M7","major-seventh"],["m7b5","half-diminished"],["m7♭5","half-diminished"],["m7","minor-seventh"],["dim7","diminished-seventh"],["dim","diminished"],["aug","augmented"],["m6","minor-sixth"],["m9","minor-ninth"],["m","minor"],["7","dominant"],["6","major-sixth"],["9","dominant-ninth"],["sus4","suspended-fourth"],["sus2","suspended-second"],["","major"]];

function writeMusicXML(S){
  const ix=buildIndex(S),at=ix.at,o=[],
    /* 長さの単位（divisions）は、この楽譜のどの長さも割り切れるように決める。割り切れないと 32 分音符などの長さが丸められ、ほかのソフトで小節の長さが合わなくなる */
    ticks=q=>Math.round(q.t+q.dur)-Math.round(q.t),gcd=(a,b)=>b?gcd(b,a%b):a,unit=[...ix.map.values()].reduce((g,q)=>gcd(g,ticks(q)),PPQ),X=s=>esc(s),slN=new Map(),byEv=new Map();
  /* スラーの番号（重なるものは別の番号） */
  const sl=S.spans.filter(s=>ix.map.has(s.a)&&ix.map.has(s.b)).map(s=>({s,a:ix.map.get(s.a),b:ix.map.get(s.b)})).sort((p,q)=>p.a.abs-q.a.abs),busy=[];
  for(const q of sl){const key=q.a.pi+(q.s.type==="slur"?"s":"w");let n=1;while(busy.some(b=>b.key===key&&b.n===n&&b.end>=q.a.abs))n++;busy.push({key,n,end:q.b.abs+(q.s.type==="slur"?0:q.b.dur)});slN.set(q.s.id,n);for(const[id,w]of[[q.a.e.id,"start"],[q.b.e.id,"stop"]]){if(!byEv.has(id))byEv.set(id,[]);byEv.get(id).push({t:q.s.type,w,n,x:q.s.txt})}}
  o.push(`<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0">`);
  if(S.title)o.push(`<work><work-title>${X(S.title)}</work-title></work>`);
  o.push(`<identification>${S.composer?`<creator type="composer">${X(S.composer)}</creator>`:""}${S.lyricist?`<creator type="lyricist">${X(S.lyricist)}</creator>`:""}<encoding><software>ScoreNoter</software></encoding></identification>`);
  if(S.subtitle)o.push(`<credit page="1"><credit-type>subtitle</credit-type><credit-words>${X(S.subtitle)}</credit-words></credit>`);
  o.push("<part-list>");S.parts.forEach((p,i)=>{const c=i%15<9?i%15+1:i%15+2;
    if(isDrum(p)){const D=new Map();for(const q of ix.map.values())if(q.pi===i)for(const n of[...(q.e.n||[]),...(q.e.gr||[])]){const d=drumInfo(n);D.set(d[0],d[1])}if(!D.size)D.set(38,"スネア");const L=[...D].sort((a,b)=>a[0]-b[0]);
      o.push(`<score-part id="P${i+1}"><part-name>${X(p.name)}</part-name><part-abbreviation>${X(p.abbr)}</part-abbreviation>${L.map(([m,n])=>`<score-instrument id="P${i+1}-I${m}"><instrument-name>${X(n)}</instrument-name></score-instrument>`).join("")}${L.map(([m])=>`<midi-instrument id="P${i+1}-I${m}"><midi-channel>10</midi-channel><midi-program>1</midi-program><midi-unpitched>${m+1}</midi-unpitched><volume>${Math.round(p.vol*100)}</volume></midi-instrument>`).join("")}</score-part>`);return}
    o.push(`<score-part id="P${i+1}"><part-name>${X(p.name)}</part-name><part-abbreviation>${X(p.abbr)}</part-abbreviation><score-instrument id="P${i+1}-I1"><instrument-name>${X(p.name)}</instrument-name></score-instrument><midi-instrument id="P${i+1}-I1"><midi-channel>${c}</midi-channel><midi-program>${INST[p.inst].prog+1}</midi-program><volume>${Math.round(p.vol*100)}</volume></midi-instrument></score-part>`)});o.push("</part-list>");
  S.parts.forEach((p,pi)=>{o.push(`<part id="P${pi+1}">`);const I=INST[p.inst],drum=isDrum(p),pos=p.tab?tabPos(S,ix,pi):null,pitchX=(n,T)=>{if(drum){const q=nearDrum(n.p);return`<unpitched><display-step>${STEP[mod(q,7)]}</display-step><display-octave>${Math.floor(q/7)}</display-octave></unpitched>`}const w=toDisp(n,T);return`<pitch><step>${STEP[mod(w.p,7)]}</step>${w.a?`<alter>${w.a}</alter>`:""}<octave>${Math.floor(w.p/7)}</octave></pitch>`},instX=n=>drum?`<instrument id="P${pi+1}-I${drumInfo(n)[0]}"/>`:"",headX=n=>drum&&drumInfo(n)[2]?"<notehead>x</notehead>":"";
    S.measures.forEach((m,mi)=>{const A=at[mi],T=dispTr(p,A.key,false),first=mi===0;o.push(`<measure number="${A.num}"${m.len?' implicit="yes"':""}>`);
      if(mi&&S.measures[mi-1].brk)o.push(`<print new-${S.measures[mi-1].brk==="page"?"page":"system"}="yes"/>`);
      const clefs=m.st[p.id].map((c,si)=>first?clefAt(S,p,si,0):c.clef),pk=mi?dispTr(p,at[mi-1].key,false).key:null;
      if(first||m.ts||pk!==T.key||clefs.some(Boolean)){o.push("<attributes>");if(first)o.push(`<divisions>${PPQ/unit}</divisions>`);if(first||pk!==T.key)o.push(`<key><fifths>${T.key}</fifths></key>`);
        if(first||m.ts)o.push(`<time${A.ts.sym?` symbol="${A.ts.sym==="cut"?"cut":"common"}"`:""}><beats>${A.ts.n}</beats><beat-type>${A.ts.d}</beat-type></time>`);if(first&&p.staves>1)o.push(`<staves>${p.staves}</staves>`);
        clefs.forEach((c,si)=>{if(c){const[s,l,oc]=XCLEF[c];o.push(`<clef${p.staves>1?` number="${si+1}"`:""}><sign>${s}</sign>${l?`<line>${l}</line>`:""}${oc?`<clef-octave-change>${oc}</clef-octave-change>`:""}</clef>`)}});
        if(first&&I.tr[1]){const c=-T.c,oc=Math.trunc(c/12);o.push(`<transpose><diatonic>${-(T.d-Math.trunc(T.c/12)*7)}</diatonic><chromatic>${c-oc*12}</chromatic>${oc?`<octave-change>${oc}</octave-change>`:""}</transpose>`)}o.push("</attributes>")}
      const prevV=S.measures[mi-1]&&S.measures[mi-1].vo,V=m.vo&&m.vo.length?m.vo.join(","):null;
      if(m.rs||V&&(!prevV||prevV.join(",")!==V))o.push(`<barline location="left">${m.rs?"<bar-style>heavy-light</bar-style>":""}${V&&(!prevV||prevV.join(",")!==V)?`<ending number="${V}" type="start"/>`:""}${m.rs?'<repeat direction="forward"/>':""}</barline>`);
      if(pi===0){const D=(t,snd="")=>o.push(`<direction placement="above"><direction-type>${t}</direction-type>${snd}</direction>`);if(m.reh)D(`<rehearsal>${X(m.reh)}</rehearsal>`);
        if(m.tempo){const t=m.tempo;o.push(`<direction placement="above">${t.txt?`<direction-type><words font-weight="bold">${X(t.txt)}</words></direction-type>`:""}<direction-type><metronome><beat-unit>${XDUR[t.d]}</beat-unit>${t.dots?"<beat-unit-dot/>":""}<per-minute>${t.bpm}</per-minute></metronome></direction-type><sound tempo="${+(t.bpm*durTicks(t.d,t.dots)/PPQ).toFixed(3)}"/></direction>`)}
        if(m.mark==="segno")D("<segno/>",'<sound segno="segno"/>');if(m.mark==="coda")D("<coda/>",'<sound coda="coda"/>')}
      let back=0;m.st[p.id].forEach((cell,si)=>cell.v.forEach((L,vi)=>{if(!L)return;if(back)o.push(`<backup><duration>${back}</duration></backup>`);
        back=0;for(let i=0;i<L.length;i++)back+=xmlEvent(L[i],L,i,si,vi)}));
      function xmlEvent(e,L,i,si,vi){
        const len=ticks(ix.map.get(e.id))/unit,voice=si*2+vi+1,st=p.staves>1?`<staff>${si+1}</staff>`:"",mk=byEv.get(e.id)||[],dir=(t,at="below")=>o.push(`<direction placement="${at}"><direction-type>${t}</direction-type><voice>${voice}</voice>${st}</direction>`),
          wide=w=>{const on=w.w==="start",f=SPAN_FAM[w.t],num=` number="${w.n}"`;if(f==="hair")dir(`<wedge type="${on?w.t==="cresc"?"crescendo":"diminuendo":"stop"}"${num}/>`);else if(f==="oct")dir(`<octave-shift type="${on?OCT[w.t]>0?"down":"up":"stop"}" size="${Math.abs(OCT[w.t])>7?15:8}"${num}/>`,OCT[w.t]>0?"above":"below");else if(f==="ped")dir(`<pedal type="${on?"start":"stop"}" line="yes"/>`);else if(f==="tempo")dir((on?`<words font-style="italic">${X(w.x||(w.t==="rit"?"rit.":"accel."))}</words></direction-type><direction-type>`:"")+`<dashes type="${on?"start":"stop"}"${num}/>`,"above")};
        if(e.ch){const r=/^([A-G])([#b♯♭]?)([^/]*)(?:\/([A-G])([#b♯♭]?))?/.exec(transposeChord(e.ch,T.d,T.c));if(r){const al=c=>c?(/[#♯]/.test(c)?1:-1):0,k=XKIND.find(q=>r[3]===q[0]);o.push(`<harmony><root><root-step>${r[1]}</root-step>${r[2]?`<root-alter>${al(r[2])}</root-alter>`:""}</root><kind text="${X(r[3])}">${k?k[1]:"other"}</kind>${r[4]?`<bass><bass-step>${r[4]}</bass-step>${r[5]?`<bass-alter>${al(r[5])}</bass-alter>`:""}</bass>`:""}${st}</harmony>`)}}
        if(e.tx)o.push(`<direction placement="above"><direction-type><words font-style="italic">${X(e.tx)}</words></direction-type><voice>${voice}</voice>${st}</direction>`);if(e.dy)dir(`<dynamics><${e.dy}/></dynamics>`);
        for(const w of mk)if(w.t!=="slur"&&w.w==="start")wide(w);
        (e.gr||[]).forEach(g=>{const w=drum?null:toDisp(g,T),ac=w&&w.a!==keyAlter(w.p,T.key)?`<accidental>${{"-2":"flat-flat","-1":"flat","0":"natural","1":"sharp","2":"double-sharp"}[w.a]}</accidental>`:"";o.push(`<note><grace${e.gs?' slash="yes"':""}/>${pitchX(g,T)}${instX(g)}<voice>${voice}</voice><type>${e.gr.length>1?"16th":"eighth"}</type>${ac}${headX(g)}${st}</note>`)});
        const o1=ix.map.get(e.id),pe=ix.seq[o1.k][o1.i-1],ne=ix.seq[o1.k][o1.i+1],ns=e.n||[null];
        ns.forEach((n,k)=>{let s=`<note${e.hid?' print-object="no"':""}>`;const tieOut=n&&n.t&&ne&&ne.e.n&&ne.e.n.some(q=>midiOf(q)===midiOf(n)),tieIn=n&&pe&&pe.e.n&&pe.e.n.some(q=>q.t&&midiOf(q)===midiOf(n));
          if(k)s+="<chord/>";if(n)s+=pitchX(n,T);else s+=e.mr?'<rest measure="yes"/>':"<rest/>";
          s+=`<duration>${len}</duration>${tieIn?'<tie type="stop"/>':""}${tieOut?'<tie type="start"/>':""}${n?instX(n):""}<voice>${voice}</voice>`;if(!e.mr)s+=`<type>${XDUR[e.d]}</type>${"<dot/>".repeat(e.dots||0)}`;
          if(n&&n.ac){const w=toDisp(n,T);s+=`<accidental${n.ac==="paren"?' parentheses="yes"':' cautionary="yes"'}>${{"-2":"flat-flat","-1":"flat","0":"natural","1":"sharp","2":"double-sharp"}[w.a]}</accidental>`}
          if(e.tu)s+=`<time-modification><actual-notes>${e.tu.n}</actual-notes><normal-notes>${e.tu.m}</normal-notes><normal-type>${XDUR[e.tu.d]}</normal-type></time-modification>`;if(e.stem&&n)s+=`<stem>${e.stem}</stem>`;if(n)s+=headX(n);s+=st;
          let nt="";if(tieIn)nt+='<tied type="stop"/>';if(tieOut)nt+='<tied type="start"/>';
          if(!k){for(const w of mk)if(w.t==="slur")nt+=`<slur type="${w.w}" number="${w.n}"/>`;if(e.tu){if(!(L[i-1]&&L[i-1].tu&&L[i-1].tu.i===e.tu.i))nt+='<tuplet type="start"/>';if(!(L[i+1]&&L[i+1].tu&&L[i+1].tu.i===e.tu.i))nt+='<tuplet type="stop"/>'}
            const by={};for(const a of e.ar||[])if(XART[a])(by[XART[a][0]]=by[XART[a][0]]||[]).push(XART[a][1]);for(const g of["ornaments","technical","articulations"])if(by[g])nt+=`<${g}>${by[g].map(t=>`<${t}/>`).join("")}</${g}>`;if((e.ar||[]).includes("fermata"))nt+="<fermata/>"}
          if(n){const q=pos&&pos.get(n),t=(n.fg?`<fingering>${X(n.fg)}</fingering>`:"")+(q?`<string>${q[0]+1}</string><fret>${q[1]}</fret>`:"");if(t)nt+=`<technical>${t}</technical>`}if((e.ar||[]).includes("arpeggio"))nt+="<arpeggiate/>";if(nt)s+=`<notations>${nt}</notations>`;
          if(!k)(e.ly||[]).forEach((v,q)=>{if(!v)return;const ph=pe&&pe.e.ly&&pe.e.ly[q]&&pe.e.ly[q].h;s+=`<lyric number="${q+1}"><syllabic>${v.h?(ph?"middle":"begin"):ph?"end":"single"}</syllabic><text>${X(v.t)}</text></lyric>`});o.push(s+"</note>")});
        for(const w of mk)if(w.t!=="slur"&&w.w==="stop")wide(w);return len;
      }
      if(pi===0){if(m.mark==="fine")o.push('<direction placement="above"><direction-type><words>Fine</words></direction-type><sound fine="yes"/></direction>');if(m.mark==="tocoda")o.push('<direction placement="above"><direction-type><words>To Coda</words></direction-type><sound tocoda="coda"/></direction>');
        if(m.jump){const ds=m.jump.startsWith("ds");o.push(`<direction placement="above"><direction-type><words>${ds?"D.S.":"D.C."}${m.jump.endsWith("fine")?" al Fine":m.jump.endsWith("coda")?" al Coda":""}</words></direction-type><sound ${ds?'dalsegno="segno"':'dacapo="yes"'}/></direction>`)}}
      const nv=S.measures[mi+1]&&S.measures[mi+1].vo,stop=V&&(!nv||nv.join(",")!==V),sty={double:"light-light",final:"light-heavy",dashed:"dashed",none:"none"}[m.bl];
      if(stop||m.re||sty)o.push(`<barline location="right">${m.re?"<bar-style>light-heavy</bar-style>":sty?`<bar-style>${sty}</bar-style>`:""}${stop?`<ending number="${V}" type="${m.re?"stop":"discontinue"}"/>`:""}${m.re?`<repeat direction="backward"${m.re>2?` times="${m.re}"`:""}/>`:""}</barline>`);
      o.push("</measure>")});o.push("</part>")});
  o.push("</score-partwise>");return o.join("\n");
}

/* ---------- 小さな XML の読み取り（要素・属性・文字だけ） ---------- */
function parseXML(src){
  const ent=s=>s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(m,e)=>e[0]==="#"?String.fromCodePoint(/x/i.test(e[1])?parseInt(e.slice(2),16):+e.slice(1)):({amp:"&",lt:"<",gt:">",quot:'"',apos:"'"})[e]||m);
  const root={n:"",a:{},c:[],s:""},st=[root],re=/<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?[^>]*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;let m;
  while(m=re.exec(src)){const top=st[st.length-1];if(m[1]!=null)top.s+=m[1];else if(m[2]){if(st.length>1&&top.n===m[2])st.pop();else throw new Error("xml")}else if(m[3]){const e={n:m[3],a:{},c:[],s:""};for(const q of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))e.a[q[1]]=ent(q[2]!=null?q[2]:q[3]);top.c.push(e);if(!m[5])st.push(e)}else if(m[6])top.s+=ent(m[6])}
  if(st.length!==1||!root.c.length)throw new Error("xml");return root.c[0];
}
const xc=(e,n)=>e&&e.c.find(x=>x.n===n),xa=(e,n)=>e?e.c.filter(x=>x.n===n):[],xt=(e,...p)=>{for(const n of p)e=xc(e,n);return e?e.s.trim():""};
/* 楽器を、名前・音色・移調から選ぶ */
function guessInst(name,prog,tr,clefs){
  const L=Object.values(INST).filter(i=>i.snd!=="drum"),nm=name.toLowerCase().replace(/[\s\d.()（）♭b-]+/g," ").trim(),EN={flute:"flute",piccolo:"picc",oboe:"oboe",clarinet:"clarinet",bassoon:"bassoon",horn:"horn",trumpet:"trumpet",trombone:"trombone",euphonium:"euph",tuba:"tuba",violin:"violin",viola:"viola",violoncello:"cello",cello:"cello",contrabass:"cbass",guitar:"guitar",piano:"piano",organ:"organ",soprano:"sop",alto:"alto",tenor:"tenor",bass:"bass",voice:"voice",harp:"harp"};
  const c=tr%12,ok=i=>i.clefs.length===clefs.length&&mod(i.tr[1]-tr,12)===0;const s=L.filter(ok).map(i=>({i,v:(name&&plainName(i.name)===name.replace(/\s*\d+$/,"")?8:0)+(i.tr[1]===tr?3:0)+(i.prog===prog?4:0)+(EN[nm]===i.id||nm.split(" ").some(w=>EN[w]===i.id)?3:0)+(i.clefs[0]===clefs[0]?1:0)})).sort((a,b)=>b.v-a.v);
  return s.length&&(s[0].v>1||!c)?s[0].i.id:clefs.length>1?"piano":({2:"clarinet",9:"asax",7:"horn",3:"claA"})[mod(tr,12)]||"flute";
}
/* MusicXML → 楽譜。戻り値：{S, skipped（読まなかったものの数）} */
function readMusicXML(src){
  const R=parseXML(src);if(R.n!=="score-partwise")throw new Error(R.n==="score-timewise"?"timewise":"xml");let skipped=0;
  const PL=xc(R,"part-list"),info={};for(const p of xa(PL,"score-part"))info[p.a.id]={name:xt(p,"part-name"),abbr:xt(p,"part-abbreviation"),prog:(+xt(p,"midi-instrument","midi-program")||1)-1,vol:+xt(p,"midi-instrument","volume"),ch:+xt(p,"midi-instrument","midi-channel"),dr:Object.fromEntries(xa(p,"midi-instrument").filter(q=>xt(q,"midi-unpitched")).map(q=>[q.a.id,+xt(q,"midi-unpitched")-1]))};
  const parts=xa(R,"part").map(p=>{const ms=xa(p,"measure"),f=xc(ms[0],"attributes"),n=Math.min(2,+xt(f,"staves")||1);
      const cl=e=>{const s=xt(e,"sign"),l=+xt(e,"line"),o=+xt(e,"clef-octave-change");return s==="percussion"?"P":s==="F"?(o<0?"F8vb":"F"):s==="C"?(l===4?"T":"C"):o<0?"G8vb":o>0?"G8va":"G"},cs=Array.from({length:n},(_,i)=>{const c=xa(f,"clef").find(c=>(+c.a.number||1)===i+1);return c?cl(c):i?"F":"G"});
      const t=xc(f,"transpose"),tr=t?-(+xt(t,"chromatic")+12*(+xt(t,"octave-change")||0)):0,q=info[p.a.id]||{name:"",abbr:"",prog:0,dr:{}},drum=cs[0]==="P"||q.ch===10,g=c=>c==="P"?"G":c;return drum?{ms,n:1,cs:["P"],cl:()=>undefined,tr:0,q,drum,inst:"drums"}:{ms,n,cs:cs.map(g),cl:e=>g(cl(e)),tr,q,inst:guessInst(q.name,q.prog,tr,cs.map(g))}});
  if(!parts.length||!parts[0].ms.length)throw new Error("xml");
  const S=newScore({insts:parts.map(p=>p.inst),bars:1});delete S.measures[0].bl;S.title=xt(R,"work","work-title")||xt(R,"movement-title");
  for(const c of xa(xc(R,"identification"),"creator")){if(c.a.type==="composer")S.composer=c.s.trim();else if(/lyricist|poet/.test(c.a.type))S.lyricist=c.s.trim()}for(const c of xa(R,"credit"))if(xt(c,"credit-type")==="subtitle")S.subtitle=xt(c,"credit-words");
  parts.forEach((p,i)=>{const P=S.parts[i];if(p.q.name)P.name=p.q.name;if(p.q.abbr)P.abbr=p.q.abbr;if(p.q.vol>0)P.vol=clamp(p.q.vol/100,0,1);P.staves=p.n});
  /* 小節の骨組みは最初のパートから。長さは中身と拍子から決める */
  const N=Math.max(...parts.map(p=>p.ms.length)),concertKey=(p,k)=>{const f=shiftFifths(INST[p.inst].tr);let c=k-f;return c>7?c-12:c<-7?c+12:c};S.measures=[];let ts={n:4,d:4},vo=null;
  const lens=m=>{let t=0,mx=0;for(const e of m.c){const d=+xt(e,"duration")||0;if(e.n==="note"&&!xc(e,"chord")&&!xc(e,"grace"))t+=d;else if(e.n==="backup")t-=d;else if(e.n==="forward")t+=d;mx=Math.max(mx,t)}return mx};let div0=1;
  for(let i=0;i<N;i++){const m=emptyMeasure(S),x=parts[0].ms[i];S.measures.push(m);if(!x)continue;
    for(const a of xa(x,"attributes")){if(xt(a,"divisions"))div0=+xt(a,"divisions");const k=xc(a,"key"),t=xc(a,"time");if(k&&xt(k,"fifths")!=="")m.key=concertKey(parts[0],clamp(+xt(k,"fifths"),-7,7));if(t){const n=xt(t,"beats").split("+").reduce((a,b)=>a+ +b,0),d=+xt(t,"beat-type");if(n>0&&n<33&&DURS.includes(d)){ts={n,d};if(t.a.symbol==="common")ts.sym="c";else if(t.a.symbol==="cut")ts.sym="cut";m.ts=ts}}}
    const cap=WHOLE*ts.n/ts.d,len=Math.round(lens(x)*PPQ/div0);if(len>0&&len<cap-1&&(i===0||x.a.implicit==="yes")){const u=len/(WHOLE/32);if(Number.isInteger(u)){let n=u,d=32;while(n%2===0&&d>4){n/=2;d/=2}m.len={n,d}}}
    for(const b of xa(x,"barline")){const L=b.a.location==="left",r=xc(b,"repeat"),s=xt(b,"bar-style"),e=xc(b,"ending");if(r){if(r.a.direction==="forward")m.rs=true;else m.re=clamp(+r.a.times||2,2,9)}else if(!L){const v={"light-light":"double","light-heavy":"final",dashed:"dashed",dotted:"dashed",none:"none"}[s];if(v)m.bl=v}
      if(e&&e.a.type==="start")vo=String(e.a.number).split(/[ ,]+/).map(Number).filter(n=>n>0)}
    if(vo&&vo.length)m.vo=vo;if(xa(x,"barline").some(b=>{const e=xc(b,"ending");return e&&e.a.type!=="start"}))vo=null;
    for(const d of xa(x,"direction")){let words="";for(const y of xa(d,"direction-type")){const r=xt(y,"rehearsal");if(r)m.reh=r;if(xc(y,"segno"))m.mark="segno";if(xc(y,"coda"))m.mark="coda";words+=xt(y,"words");const q=xc(y,"metronome");if(q&&+xt(q,"per-minute")){const u=+Object.keys(XDUR).find(k=>XDUR[k]===xt(q,"beat-unit"))||4;m.tempo={bpm:clamp(parseFloat(xt(q,"per-minute")),10,400),d:u,dots:xc(q,"beat-unit-dot")?1:0,txt:words}}}
      const s=xc(d,"sound");if(s){if(s.a.tempo&&!m.tempo)m.tempo={bpm:clamp(Math.round(+s.a.tempo*100)/100,10,400),d:4,dots:0,txt:words};if(s.a.fine)m.mark="fine";if(s.a.tocoda)m.mark="tocoda";if(s.a.dacapo||s.a.dalsegno)m.jump=(s.a.dalsegno?"ds":"dc")+(/fine/i.test(words)?"fine":/coda/i.test(words)?"coda":"")}}
    const nx=parts[0].ms[i+1]&&xc(parts[0].ms[i+1],"print");if(nx){if(nx.a["new-page"]==="yes")m.brk="page";else if(nx.a["new-system"]==="yes")m.brk="line"}}
  const f=S.measures[0];f.ts=f.ts||{n:4,d:4};if(f.key==null)f.key=0;f.tempo=f.tempo||{bpm:100,d:4,dots:0,txt:""};const at=attrs(S);
  /* 画面の都合で入れた改行は、多すぎれば使わない */
  if(S.measures.filter(m=>m.brk).length>S.measures.length/6)S.measures.forEach(m=>delete m.brk);
  parts.forEach((p,pi)=>{let div=1;const vmap={},P=S.parts[pi],openS={},openW={},raw={},grace={},tempoWord=/^(rit|rall|riten|accel|string|slargando|allarg)/i,line=(k,o)=>{openW[k]={...o,id:null}},close=(k,si)=>{const o=openW[k],b=raw["s"+si]||raw.lastId;if(o&&o.id&&b)S.spans.push({id:nid(S),type:o.type,a:o.id,b,...(o.txt?{txt:o.txt}:{}),...(SPAN_FAM[o.type]==="tempo"?{to:o.type==="rit"?.7:1.35}:{})});delete openW[k]};
    p.cs.forEach((c,si)=>{if(c!==INST[p.inst].clefs[si])S.measures[0].st[P.id][si].clef=c});
    p.ms.forEach((x,mi)=>{if(!S.measures[mi])return;const A=at[mi],T=dispTr(P,A.key,false);let t=0,pend={},tup={};
      const read=e=>{const pt=xc(e,"pitch"),up=xc(e,"unpitched");let n;if(p.drum){const ins=xc(e,"instrument"),m=ins&&p.q.dr[ins.a.id];n=m!=null&&drumFromMidi(m)||(up?{p:nearDrum(+xt(up,"display-octave")*7+STEP.indexOf(xt(up,"display-step"))),a:0}:pt?drumFromMidi((+xt(pt,"octave")+1)*12+SEMI[STEP.indexOf(xt(pt,"step"))]+(+xt(pt,"alter")||0)):null);if(!n)return null;n={...n}}
        else{if(!pt)return null;n=fromDisp({p:+xt(pt,"octave")*7+STEP.indexOf(xt(pt,"step")),a:clamp(Math.round(+xt(pt,"alter")||0),-2,2)},T)}
        if(xa(e,"tie").some(q=>q.a.type==="start")||xa(xc(e,"notations"),"tied").some(q=>q.a.type==="start"))n.t=1;const ac=p.drum?null:xc(e,"accidental");if(ac&&ac.a.parentheses==="yes")n.ac="paren";else if(ac&&ac.a.cautionary==="yes")n.ac="show";
        for(const q of xa(e,"notations"))for(const k of xa(q,"technical")){const f=xt(k,"fingering"),s=+xt(k,"string");if(f)n.fg=f.slice(0,3);if(s>0&&TABS[p.inst]&&s<=TABS[p.inst].length){n.s=s;P.tab=1}}return n};
      for(const e of x.c){
        if(e.n==="attributes"){if(xt(e,"divisions"))div=+xt(e,"divisions");if(mi)for(const c of xa(e,"clef")){const si=(+c.a.number||1)-1;if(si<p.n){if(t<1)S.measures[mi].st[P.id][si].clef=p.cl(c);else if(S.measures[mi+1])S.measures[mi+1].st[P.id][si].clef=p.cl(c)}}continue}
        const d=(+xt(e,"duration")||0)*PPQ/div;if(e.n==="backup"){t-=d;continue}if(e.n==="forward"){t+=d;continue}
        const si0=clamp((+xt(e,"staff")||1)-1,0,p.n-1);
        if(e.n==="harmony"){const al=v=>v>0?"#":v<0?"b":"",r=xc(e,"root"),b=xc(e,"bass"),k=xc(e,"kind");if(r)pend.ch=transposeChord(xt(r,"root-step")+al(+xt(r,"root-alter"))+(k&&k.a.text!=null?k.a.text:(XKIND.find(q=>k&&q[1]===k.s.trim())||[""])[0])+(b?"/"+xt(b,"bass-step")+al(+xt(b,"bass-alter")):""),-T.d,-T.c);continue}
        if(e.n==="direction"){for(const y of xa(e,"direction-type")){const dy=xc(y,"dynamics");if(dy&&dy.c[0]){const n=dy.c[0].n;if(DYN_ALL.includes(n)){(pend.dy=pend.dy||{})[si0]=n}else skipped++}
            const w=xc(y,"words"),dt=e.c.flatMap(z=>z.n==="direction-type"?z.c:[]),ds=dt.find(z=>z.n==="dashes");if(w&&ds&&ds.a.type==="start"&&tempoWord.test(w.s.trim()))line("d"+(ds.a.number||1),{type:/^(accel|string)/i.test(w.s.trim())?"accel":"rit",txt:/^(rit|accel)\.$/.test(w.s.trim())?"":w.s.trim().slice(0,20)});else if(w&&!xc(e,"sound")&&!xc(y,"metronome")&&w.s.trim()&&!xa(e,"direction-type").some(z=>xc(z,"metronome")))pend.tx=w.s.trim();
            if(y.c.some(z=>z.n==="dashes"&&z.a.type==="stop"))close("d"+(xc(y,"dashes").a.number||1),si0);const os=xc(y,"octave-shift");if(os){const k="o"+(os.a.number||1);if(os.a.type==="stop")close(k,si0);else if(os.a.type!=="continue")line(k,{type:os.a.type==="up"?"8vb":+os.a.size===15?"15ma":"8va",staff:si0})}const pd=xc(y,"pedal");if(pd){if(pd.a.type==="stop"||pd.a.type==="change")close("p",si0);if(pd.a.type==="start"||pd.a.type==="change")line("p",{type:"ped"})}
            const g=xc(y,"wedge");if(g){const k=(g.a.number||1)+"";if(g.a.type==="stop"){const o=openW[k];if(o&&o.id&&raw.lastId)S.spans.push({id:nid(S),type:o.type,a:o.id,b:raw.lastId});else if(o)o.end=1;delete openW[k]}else if(g.a.type!=="continue")openW[k]={type:g.a.type==="crescendo"?"cresc":"dim",si:si0,id:null}}}continue}
        if(e.n!=="note")continue;if(xc(e,"cue")){skipped++;continue}const gk=si0+"/"+(xt(e,"voice")||"1");if(xc(e,"grace")){const g=read(e),q=grace[gk]=grace[gk]||{L:[]};if(!g||xc(e,"chord")||q.L.length>=8){skipped++;continue}delete g.t;q.L.push(g);if(xc(e,"grace").a.slash==="yes")q.s=1;continue}if(xc(e,"unpitched")&&!p.drum){skipped++;t+=xc(e,"chord")?0:d;continue}
        if(xc(e,"chord"))continue;   /* 和音の 2 音目からは、1 音目でまとめて読む */
        const n=read(e),more=[];for(let q=x.c.indexOf(e)+1;q<x.c.length;q++){const z=x.c[q];if(z.n!=="note"||!xc(z,"chord"))break;const c=read(z);if(c)more.push(c)}
        const vn=xt(e,"voice")||"1",key=si0+"/"+vn;if(!vmap[key]){const used=Object.keys(vmap).filter(k=>k.startsWith(si0+"/")).length;vmap[key]={vi:used}}const vi=vmap[key].vi;if(vi>1){skipped++;t+=d;continue}
        const ty=+Object.keys(XDUR).find(k=>XDUR[k]===xt(e,"type"))||0,tm=xc(e,"time-modification"),ev=n?{n:[n,...more]}:{r:1};if(n)sortNotes(ev);const G=grace[gk];if(G){if(n){ev.gr=G.L;if(G.s)ev.gs=1}else skipped+=G.L.length;delete grace[gk]}let dots=xa(e,"dot").length;
        if(!n&&(xc(e,"rest").a.measure==="yes"||d>=A.cap-1)&&!pend.ch){t+=d;continue}
        for(const a of xa(e,"notations"))for(const g of a.c){if(g.n==="fermata")(ev.ar=ev.ar||[]).push("fermata");if(g.n==="arpeggiate")(ev.ar=ev.ar||[]).push("arpeggio");if(["articulations","ornaments","technical"].includes(g.n))for(const y of g.c){const k=Object.keys(XART).find(k=>XART[k][1]===y.n);if(k)(ev.ar=ev.ar||[]).push(k);else if(!["fingering","string","fret"].includes(y.n))skipped++}}
        for(const y of xa(e,"lyric")){const q=(+y.a.number||1)-1,s=xt(y,"syllabic");if(q<3&&xt(y,"text"))setLyric(ev,q,{t:xa(y,"text").map(z=>z.s).join(""),...(s==="begin"||s==="middle"?{h:1}:{})})}
        if(pend.ch){ev.ch=pend.ch;delete pend.ch}if(pend.tx){ev.tx=pend.tx;delete pend.tx}if(pend.dy&&pend.dy[si0]){ev.dy=pend.dy[si0];delete pend.dy[si0]}if(!n&&e.a["print-object"]==="no")ev.hid=1;
        let id=null;const abs=A.abs+Math.round(t);
        if(tm&&ty){const an=+xt(tm,"actual-notes"),nn=+xt(tm,"normal-notes"),nt=+Object.keys(XDUR).find(k=>XDUR[k]===xt(tm,"normal-type"))||ty,cur=tup[key]||(tup[key]={t:abs,evs:[],n:an,m:nn,d:nt,sum:0});ev.d=ty;if(okDots(ty,dots))ev.dots=dots;ev.id=nid(S);id=ev.id;cur.evs.push(ev);cur.sum+=nomTicks(ev);
          let D=cur.d;const stop=xa(xc(e,"notations"),"tuplet").some(q=>q.a.type==="stop");const goal=cur.n*WHOLE/D;if(cur.sum>=goal-1||stop){let tu={i:0,n:cur.n,m:cur.m,d:D};let good=Math.abs(cur.sum-goal)<1;if(!good)for(const z of DURS)if(Math.abs(cur.sum-cur.n*WHOLE/z)<1){tu.d=z;good=true}
            if(good&&cur.n>1&&cur.n<10&&putTuplet(S,pi,si0,vi,cur.t,cur.evs.map(q=>({...q,tu})),true)){}else skipped++;delete tup[key]}}
        else{const len=Math.round(d),near=Math.round(t/GRID)*GRID,t1=Math.abs(near-t)<GRID*.2?near:Math.round(t);/* 長さを丸めて書くソフトのずれを直す */if(ty&&Math.abs(durTicks(ty,dots)-len)<GRID*.2&&okDots(ty,dots)===dots){ev.d=ty;if(dots)ev.dots=dots;const r=putEvent(S,{mi,pi,si:si0,vi,t:t1},ev,{flat:true,grow:false});id=r&&r.id}else if(len>=WHOLE/32)id=putLong(S,at,pi,si0,vi,abs,len,ev);else skipped++}
        if(id){raw.lastId=raw["s"+si0]=id;for(const k in openW)if(!openW[k].id&&(openW[k].staff==null||openW[k].staff===si0))openW[k].id=id;for(const a of xa(e,"notations"))for(const s of xa(a,"slur")){const k=s.a.number||"1";if(s.a.type==="start")openS[k]=id;else if(s.a.type==="stop"&&openS[k]){if(openS[k]!==id)S.spans.push({id:nid(S),type:"slur",a:openS[k],b:id});delete openS[k]}}}
        t+=d}
    })});
  /* 途中の段だけ変わる調は、最初のパートに合わせる */
  for(let i=0;i<S.measures.length;i++)tidy(S,i);if(!S.measures[S.measures.length-1].bl&&!S.measures[S.measures.length-1].re)S.measures[S.measures.length-1].bl="final";
  return{S:checkScore(S),skipped};
}
const DYN_ALL=["ppp","pp","p","mp","mf","f","ff","fff","fp","sf","sfz","rfz"];

/* .mxl（ZIP）から楽譜を取り出す */
async function readMXL(buf){
  const u=new Uint8Array(buf),dv=new DataView(u.buffer,u.byteOffset,u.byteLength),files={};let e=u.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error("zip");
  let p=dv.getUint32(e+16,true);const n=dv.getUint16(e+10,true),dec=new TextDecoder();
  for(let i=0;i<n;i++){if(dv.getUint32(p,true)!==0x02014b50)throw new Error("zip");const nl=dv.getUint16(p+28,true);files[dec.decode(u.subarray(p+46,p+46+nl))]={m:dv.getUint16(p+10,true),l:dv.getUint32(p+20,true),o:dv.getUint32(p+42,true)};p+=46+nl+dv.getUint16(p+30,true)+dv.getUint16(p+32,true)}
  const get=async f=>{const s=f.o+30+dv.getUint16(f.o+26,true)+dv.getUint16(f.o+28,true),d=u.subarray(s,s+f.l);return f.m===0?dec.decode(d):dec.decode(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer())};
  let path=null;const c=files["META-INF/container.xml"];if(c){const m=/full-path\s*=\s*["']([^"']+)/.exec(await get(c));path=m&&m[1]}
  if(!files[path])path=Object.keys(files).find(k=>/\.(musicxml|xml)$/i.test(k)&&!k.startsWith("META-INF"));if(!path)throw new Error("zip");return get(files[path]);
}
/* 文字の符号化は BOM から判断 */
const decodeXML=buf=>{const u=new Uint8Array(buf);return new TextDecoder(u[0]===255&&u[1]===254?"utf-16le":u[0]===254&&u[1]===255?"utf-16be":"utf-8").decode(u)};
