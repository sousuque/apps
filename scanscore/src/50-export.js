/* 書き出し：MusicXML・MXL（圧縮）・MIDI */
const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return a};
const xe=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
const XTYPE={1:'whole',2:'half',4:'quarter',8:'eighth',16:'16th',32:'32nd',64:'64th'},XCL={G:['G',2,0],G8:['G',2,-1],F:['F',4,0],C1:['C',1,0],C2:['C',2,0],C3:['C',3,0],C4:['C',4,0]},XAC={sharp:'sharp',flat:'flat',nat:'natural',dsharp:'double-sharp',dflat:'flat-flat'};
/** 残りの長さを、書ける休符の長さに分ける */
function restsFor(len){const out=[];for(const[d,t]of[[1,0],[2,1],[2,0],[4,1],[4,0],[8,1],[8,0],[16,0],[32,0],[64,0]]){const v=baseDur(d,t);while(len>=v-1e-6){out.push([d,t,v]);len-=v}}return{out,left:len}}
function toMusicXML(doc){
  resolve(doc);let g=TQ;for(const m of doc.ms){g=gcd(g,Math.round(m.len));for(const e of m.ev)if(!e.g&&!e.mr){g=gcd(g,Math.round(e.on));g=gcd(g,evDur(e))}}if(g<1)g=1;const div=TQ/g,Q=v=>Math.round(v/g);
  const slurS=new Map(),slurE=new Map();(doc.slurs||[]).forEach(([a,b],i)=>{const n=i%6+1;(slurS.get(a)||slurS.set(a,[]).get(a)).push(n);(slurE.get(b)||slurE.set(b,[]).get(b)).push(n)});
  const alive=new Set();for(const m of doc.ms)for(const e of m.ev)if(!e.g)alive.add(e.id);
  const o=['<?xml version="1.0" encoding="UTF-8"?>','<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">','<score-partwise version="4.0">'];
  if(doc.title)o.push(`<work><work-title>${xe(doc.title)}</work-title></work>`);
  o.push(`<identification>${doc.composer?`<creator type="composer">${xe(doc.composer)}</creator>`:''}<encoding><software>ScanScore</software><encoding-date>${new Date().toISOString().slice(0,10)}</encoding-date><supports element="accidental" type="yes"/><supports element="beam" type="yes"/><supports element="stem" type="yes"/></encoding></identification>`);
  o.push('<part-list>');doc.parts.forEach((p,i)=>o.push(`<score-part id="P${i+1}"><part-name>${xe(p.name)}</part-name><score-instrument id="P${i+1}-I1"><instrument-name>${xe(p.name)}</instrument-name></score-instrument><midi-instrument id="P${i+1}-I1"><midi-channel>${chanOf(i)+1}</midi-channel><midi-program>${(p.prog||0)+1}</midi-program></midi-instrument></score-part>`));o.push('</part-list>');
  doc.parts.forEach((p,pi)=>{o.push(`<part id="P${pi+1}">`);let ck=null,cc=[],oct={},n0=doc.ms.length&&doc.ms[0].len<doc.ms[0].cap?0:1;const nr=p.rows.length;
    doc.ms.forEach((m,mi)=>{const st=stateAt(doc,mi),imp=m.len!==m.cap;o.push(`<measure number="${mi+n0}"${imp?' implicit="yes"':''}>`);
      const key=st.key[p.rows[0]]??st.key.find(k=>k!=null)??0,A=[];if(!mi)A.push(`<divisions>${div}</divisions>`);if(key!==ck){A.push(`<key><fifths>${key}</fifths></key>`);ck=key}
      if(m.ts)A.push(`<time${m.ts.sym?` symbol="${m.ts.sym}"`:''}><beats>${m.ts.n}</beats><beat-type>${m.ts.d}</beat-type></time>`);if(!mi&&nr>1)A.push(`<staves>${nr}</staves>`);
      const clefX=(c,i)=>{const[s,l,oc]=XCL[c];return`<clef${nr>1?` number="${i+1}"`:''}><sign>${s}</sign><line>${l}</line>${oc?`<clef-octave-change>${oc}</clef-octave-change>`:''}</clef>`};
      p.rows.forEach((r,i)=>{const c=st.clef[r]||cc[i]||(i?'F':'G');if(c!==cc[i]){A.push(clefX(c,i));cc[i]=c}});
      const v0=m.vol&&(!mi||doc.ms[mi-1].vol!==m.vol),v1=m.vol&&(mi===doc.ms.length-1||doc.ms[mi+1].vol!==m.vol);
      if(m.bl==='S'||v0)o.push(`<barline location="left">${m.bl==='S'?'<bar-style>heavy-light</bar-style>':''}${v0?`<ending number="${m.vol}" type="start">${m.vol}.</ending>`:''}${m.bl==='S'?'<repeat direction="forward"/>':''}</barline>`);
      if(A.length)o.push(`<attributes>${A.join('')}</attributes>`);
      if(!mi&&!pi)o.push(`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${doc.tempo}</per-minute></metronome></direction-type><sound tempo="${doc.tempo}"/></direction>`);
      let pos=0;const go=t=>{const d=Q(t)-Q(pos);if(d<0)o.push(`<backup><duration>${-d}</duration></backup>`);if(d>0)o.push(`<forward><duration>${d}</duration></forward>`);pos=t};
      p.rows.forEach((r,ri)=>{const E=m.ev.filter(e=>e.row===r),vs=[...new Set(E.filter(e=>!e.g).map(e=>e.v||0))].sort((a,b)=>a-b);const staff=nr>1?`<staff>${ri+1}</staff>`:'',mids=m.clefs.filter(c=>c.row===r).sort((a,b)=>a.x-b.x);let ci=0;
        if(!vs.length||(E.every(e=>e.mr||e.g))){go(0);o.push(`<note><rest measure="yes"/><duration>${Q(m.len)}</duration><voice>${ri*4+1}</voice>${staff}</note>`);pos=m.len;for(const c of mids){o.push(`<attributes>${clefX(c.c,ri)}</attributes>`);cc[ri]=c.c}return}
        vs.forEach((v,vk)=>{const L=E.filter(e=>!e.g&&(e.v||0)===v).sort((a,b)=>a.on-b.on||a.x-b.x),voice=ri*4+Math.min(vk,3)+1,gr=E.filter(e=>e.g);go(0);
          const pad=(a,b)=>{if(b-a<1)return;if(vk){pos=a;go(b);return}const R=restsFor(b-a);for(const[d,t,x]of R.out)o.push(`<note><rest/><duration>${Q(x)}</duration><voice>${voice}</voice><type>${XTYPE[d]}</type>${t?'<dot/>':''}${staff}</note>`);pos=b-R.left;if(R.left>=1)go(b)};
          const beams=beamTags(L);let tuOpen=null,far=0;
          L.forEach((e,i)=>{/* 拍の合わない小節で音が重なっていたら、位置を戻して書く（後ろの音をずらさない） */if(e.on<pos-.5)go(e.on);else if(e.on>pos+.5)pad(pos,e.on);
            if(vk===0)while(ci<mids.length&&mids[ci].x<e.x){o.push(`<attributes>${clefX(mids[ci].c,ri)}</attributes>`);cc[ri]=mids[ci].c;ci++}
            if(vk===0&&e.k==='n'&&(e.oc||0)!==(oct[r]||0)){const sh=t=>o.push(`<direction><direction-type><octave-shift type="${t}" size="8" number="${ri+1}"/></direction-type>${staff}</direction>`);if(oct[r])sh('stop');if(e.oc)sh(e.oc>0?'down':'up');oct[r]=e.oc||0}
            /* 前打音は、すぐ右の音の前に置く */
            if(e.k==='n')for(const q of gr.filter(q=>!q.done&&q.x<e.x&&q.x>(L[i-1]?L[i-1].x:-1e9)))if(q.k==='n'){q.done=1;q.h.forEach((h,k)=>o.push(noteX(h,`<grace${e.k==='n'?' slash="yes"':''}/>`+(k?'<chord/>':''),`<voice>${voice}</voice><type>${XTYPE[q.d]||'eighth'}</type>${h.a?`<accidental>${XAC[h.a]}</accidental>`:''}${staff}`)))}
            const du=e.mr?m.len:Math.min(evDur(e),Math.max(g,m.len-e.on))/* 小節からはみ出す分は書かない */,type=e.mr?'':`<type>${XTYPE[e.d]}</type>${'<dot/>'.repeat(e.dots||0)}`,tm=e.tu?`<time-modification><actual-notes>${e.tu[0]}</actual-notes><normal-notes>${e.tu[1]}</normal-notes></time-modification>`:'';
            const N=[];if(e.tu&&e.tid!==tuOpen){N.push('<tuplet type="start" bracket="'+(e.bm?'no':'yes')+'"/>');tuOpen=e.tid}if(e.tu&&(!L[i+1]||L[i+1].tid!==e.tid)){N.push('<tuplet type="stop"/>');tuOpen=null}if(!e.tu)tuOpen=null;
            if(e.k==='n'){for(const k of(slurE.get(e.id)||[]))N.push(`<slur type="stop" number="${k}"/>`);const mate=(doc.slurs||[]).filter(s=>s[0]===e.id&&alive.has(s[1]));(slurS.get(e.id)||[]).slice(0,mate.length).forEach(k=>N.push(`<slur type="start" number="${k}"/>`))}
            const ar=(e.ar||[]),AR={stacc:'<staccato/>',accent:'<accent/>',tenuto:'<tenuto/>',marcato:'<strong-accent type="up"/>'};const as=ar.filter(a=>AR[a]).map(a=>AR[a]).join('');if(as)N.push(`<articulations>${as}</articulations>`);if(ar.includes('trill'))N.push('<ornaments><trill-mark/></ornaments>');if(ar.includes('fermata'))N.push('<fermata type="upright"/>');
            if(e.k==='r')o.push(`<note><rest${e.mr?' measure="yes"':''}/><duration>${Q(du)}</duration><voice>${voice}</voice>${type}${tm}${staff}${N.length?`<notations>${N.join('')}</notations>`:''}</note>`);
            else [...e.h].sort((a,b)=>a.step-b.step).forEach((h,k)=>{const T=(h.ti?'<tie type="stop"/>':'')+(h.t?'<tie type="start"/>':''),TN=(h.ti?'<tied type="stop"/>':'')+(h.t?'<tied type="start"/>':''),nn=TN+(k?'':N.join(''));
              o.push(noteX(h,k?'<chord/>':'',`<duration>${Q(du)}</duration>${T}<voice>${voice}</voice>${type}${h.a?`<accidental>${XAC[h.a]}</accidental>`:''}${tm}${e.sd&&e.d>1?`<stem>${e.sd>0?'up':'down'}</stem>`:''}${staff}${k?'':beams.get(e)||''}${nn?`<notations>${nn}</notations>`:''}`))});
            pos=e.on+du;far=Math.max(far,pos)});
          if(far>pos+.5)go(far);if(pos<m.len-.5)pad(pos,m.len);
          if(vk===0)while(ci<mids.length){o.push(`<attributes>${clefX(mids[ci].c,ri)}</attributes>`);cc[ri]=mids[ci].c;ci++}});
        for(const q of E)delete q.done;
        if(mi===doc.ms.length-1&&oct[r])o.push(`<direction><direction-type><octave-shift type="stop" size="8" number="${ri+1}"/></direction-type>${staff}</direction>`)});
      if(m.br||v1){const bs={final:'light-heavy',dbl:'light-light',E:'light-heavy'}[m.br];if(bs||v1)o.push(`<barline location="right">${bs?`<bar-style>${bs}</bar-style>`:''}${v1?`<ending number="${m.vol}" type="${m.br==='E'||m.br==='final'?'stop':'discontinue'}"/>`:''}${m.br==='E'?'<repeat direction="backward"/>':''}</barline>`)}
      o.push('</measure>')});o.push('</part>')});
  o.push('</score-partwise>');return o.join('\n')}
const noteX=(h,head,rest)=>`<note>${head}<pitch><step>${'CDEFGAB'[((h.step%7)+7)%7]}</step>${h.al?`<alter>${h.al}</alter>`:''}<octave>${Math.floor(h.step/7)}</octave></pitch>${rest}</note>`;
function beamTags(L){const R=new Map(),G=new Map();for(const e of L)if(e.bm&&e.k==='n'&&e.d>=8){if(!G.has(e.bm))G.set(e.bm,[]);G.get(e.bm).push(e)}
  for(const g of G.values()){if(g.length<2)continue;const n=g.map(e=>Math.log2(e.d)-2);g.forEach((e,i)=>{let s='';for(let l=1;l<=n[i];l++){const a=i>0&&n[i-1]>=l,b=i<g.length-1&&n[i+1]>=l;s+=`<beam number="${l}">${a&&b?'continue':a?'end':b?'begin':i===0?'forward hook':'backward hook'}</beam>`}R.set(e,s)})}return R}
const chanOf=i=>{const c=i%15;return c>=9?c+1:c};

/** くり返しを展開した小節の順。vol は 1 番・2 番かっこ */
function playOrder(doc,expand){const M=doc.ms,n=M.length,O=[];if(!expand){for(let i=0;i<n;i++)O.push(i);return O}let s=0,i=0,pass=1;const done=new Set();
  while(i<n&&O.length<5000){const m=M[i];if(m.bl==='S'&&i!==s){s=i;pass=1}if(m.vol&&m.vol!==pass){i++;if(i>=n||!M[i].vol){s=i;pass=1}continue}O.push(i);if(m.br==='E'&&!done.has(i)){done.add(i);pass++;i=s;continue}i++;if(m.br==='E'&&!(M[i]&&M[i].vol)||m.vol&&!(M[i]&&M[i].vol)){s=i;pass=1}}return O}
/** 演奏の並び。{on, dur, midi, part, m, e 音符, k 和音の何番目か, b bars の何番目か}（TQ 単位） */
function performance_(doc,expand){const N=resolve(doc),by=doc.ms.map(()=>[]);for(const n of N)by[n.m].push(n);const pt=[];doc.parts.forEach((p,i)=>p.rows.forEach(r=>pt[r]=i));let at=0;const out=[],bars=[];for(const i of playOrder(doc,expand)){const m=doc.ms[i];bars.push({m:i,at,len:m.len});for(const n of by[i])out.push({k:n.e.h.indexOf(n.h),b:bars.length-1,on:at+n.on-m.at,dur:n.dur,midi:n.midi,part:pt[n.row]??0,m:i,e:n.e,st:n.e.ar&&n.e.ar.includes('stacc'),ac:n.e.ar&&(n.e.ar.includes('accent')||n.e.ar.includes('marcato'))});at+=m.len}return{notes:out,bars,total:at}}
function toMIDI(doc,expand){
  const P=480,k=P/TQ,{notes,bars}=performance_(doc,expand),vl=n=>{const b=[n&127];while(n>>=7)b.unshift(n&127|128);return b},u32=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255];
  const track=ev=>{ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let t=0;const d=[];for(const[at,,b]of ev){d.push(...vl(Math.max(0,at-t)),...b);t=Math.max(t,at)}d.push(0,0xff,0x2f,0);return[0x4d,0x54,0x72,0x6b,...u32(d.length),...d]};
  const text=(ty,s)=>{const b=[...new TextEncoder().encode(s||'')].slice(0,200);return[0xff,ty,...vl(b.length),...b]},us=Math.round(6e7/doc.tempo),h=[[0,0,text(3,doc.title)],[0,1,[0xff,0x51,3,us>>16&255,us>>8&255,us&255]]];
  let lt='',lk=null;for(const b of bars){const t=tsAt(doc,b.m),a=Math.round(b.at*k),ky=stateAt(doc,b.m).key.find(x=>x!=null)??0;let v=t;if(b.len!==doc.ms[b.m].cap){const q=b.len/TQ;v=Number.isInteger(q)?{n:q,d:4}:Number.isInteger(q*2)?{n:q*2,d:8}:Number.isInteger(q*4)?{n:q*4,d:16}:t}const s=v.n+'/'+v.d;if(s!==lt){h.push([a,2,[0xff,0x58,4,v.n,Math.log2(v.d),v.d===8&&v.n%3===0?36:24,8]]);lt=s}if(ky!==lk){h.push([a,3,[0xff,0x59,2,ky&255,0]]);lk=ky}}
  const T=[track(h)];doc.parts.forEach((p,i)=>{const c=chanOf(i),ev=[[0,0,text(3,p.name)],[0,1,[0xc0|c,p.prog||0]]];const last=new Map();for(const n of notes.filter(n=>n.part===i)){const a=Math.round(n.on*k),d=Math.max(1,Math.round(n.dur*k*(n.st?.5:1))-1),key=n.midi+'@'+a;if(n.midi<0||n.midi>127||last.has(key))continue;last.set(key,1);ev.push([a,3,[0x90|c,n.midi,n.ac?100:80]],[a+d,2,[0x80|c,n.midi,64]])}T.push(track(ev))});
  return new Uint8Array([0x4d,0x54,0x68,0x64,0,0,0,6,0,1,0,T.length,P>>8,P&255,...T.flat()].length>2e5?concat([[0x4d,0x54,0x68,0x64,0,0,0,6,0,1,0,T.length,P>>8,P&255],...T]):[0x4d,0x54,0x68,0x64,0,0,0,6,0,1,0,T.length,P>>8,P&255,...T.flat()])}
const concat=L=>{let n=0;for(const a of L)n+=a.length;const o=new Uint8Array(n);n=0;for(const a of L){o.set(a,n);n+=a.length}return o};

/* ZIP */
const CRC=(()=>{const t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^c>>>1:c>>>1;t[i]=c>>>0}return t})(),crc32=b=>{let c=~0;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^c>>>8;return~c>>>0};
async function deflate(b){try{const s=new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())}catch(e){return null}}
async function zip(files){const L=[],C=[];let off=0;const d=new Date(),tm=d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1,dt=(d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate();
  for(const[name,data,raw]of files){const nm=new TextEncoder().encode(name),z=raw?null:await deflate(data),b=z&&z.length<data.length?z:data,m=b===data?0:8,h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(8,m,true);h.setUint16(10,tm,true);h.setUint16(12,dt,true);const crc=crc32(data);h.setUint32(14,crc,true);h.setUint32(18,b.length,true);h.setUint32(22,data.length,true);h.setUint16(26,nm.length,true);L.push(new Uint8Array(h.buffer),nm,b);
    const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(10,m,true);c.setUint16(12,tm,true);c.setUint16(14,dt,true);c.setUint32(16,crc,true);c.setUint32(20,b.length,true);c.setUint32(24,data.length,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);C.push(new Uint8Array(c.buffer),nm);off+=30+nm.length+b.length}
  const cd=concat(C),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cd.length,true);e.setUint32(16,off,true);return concat([...L,cd,new Uint8Array(e.buffer)])}
async function toMXL(doc){const te=new TextEncoder();return zip([['mimetype',te.encode('application/vnd.recordare.musicxml'),1],['META-INF/container.xml',te.encode('<?xml version="1.0" encoding="UTF-8"?>\n<container><rootfiles><rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>')],['score.musicxml',te.encode(toMusicXML(doc))]])}
