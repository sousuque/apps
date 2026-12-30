/* 作品のデータ（仕様書の 15.2）。字も設定も、変えるときは新しいものに置きかえ、中身を書き換えない */
const LICENSES={
  all:{name:'すべての権利を持つ',text:'許可なく使用・配布・改変することを禁じます。'},
  free:{name:'自由に使ってよい',text:'個人・商用を問わず、自由に使えます。フォントそのものの再配布と販売は禁じます。'},
  ofl:{name:'SIL OFL 1.1',text:'This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: https://openfontlicense.org',url:'https://openfontlicense.org'},
  own:{name:'自分で書く',text:''},
};
const KMAX=5000; // 字間の組の上限
const LIM={title:60,family:31,ascii:27,by:60,copy:200,lic:2000,text:5000,ops:2000,pts:2000,opPts:30000,sheets:200,scans:60};
const isAscii=s=>/^[A-Za-z][A-Za-z0-9 ]*$/.test(s)&&s===s.trim()&&s.length<=LIM.ascii;
const TEST_TEXT='あいうえお かきくけこ\nThe quick brown fox jumps over the lazy dog.\n「手書きの文字」を、フォントに。';
function newDoc(title,groups,now=Date.now()){
  return{v:1,title,made:now,at:now,
    info:{family:title.slice(0,LIM.family),ascii:isAscii(title)?title:'',by:'',ver:'1.000',copy:'',lic:{kind:'all',text:''},last:''},
    set:{groups:groups||GROUPS.map(g=>g.id),add:[],off:[]},def:{lsb:60,rsb:60,space:300},glyphs:{},kern:[],
    test:{text:TEST_TEXT,size:48,line:1.5,kern:true},sheets:[],scans:[]};
}
/* 字幅。英数字は形に合わせ、ほかは全角。m に利用者が決めた値が入る
   英数字の m = { l, r }（左右の余白）、ほかの m = { w, x }（字幅と、左右のずらし） */
function metrics(cp,g,def){
  const k=hasShape(g)?cleanOf(g.c).c:NONE,b=k.length?bboxOf(k):null,m=(g&&g.m)||{};
  if(isProp(cp)){const l=m.l??def.lsb,r=m.r??def.rsb;return b?{dx:Math.round(l-b[0]),adv:clamp(Math.round(l+b[2]-b[0]+r),0,3000),l,r,b}:{dx:0,adv:clamp(l+r+400,0,3000),l,r,b}}
  const adv=m.w??1000,dx=m.x??0;return{dx,adv,l:b?Math.round(b[0]+dx):0,r:b?Math.round(adv-b[2]-dx):0,b};
}
const gname=cp=>cp===32?'space':cp>0xffff?'u'+hex(cp):'uni'+hex(cp);
const box=(x0,y0,x1,y1,rev)=>{const P=[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];return rev?P.reverse():P};
const NOTDEF=[box(250,0,750,760),box(290,40,710,720,true)],NONE=[],WIDE_SPACE=[];
/** 作品 → makeOTF に渡すもの。o.skip が真なら「直す」の字を除く。o.cps を渡せば、入れる字をそれに決める。o.w が l・b なら、太さ違いの名前と印を付ける（字は、太さを変えたものを渡す） */
function fontInput(doc,o={}){
  const I=doc.info,cps=o.cps||charsOf(doc.set).filter(cp=>{const s=stateOf(doc.glyphs[hex(cp)],cp);return s==='done'||(s==='fix'&&!o.skip)}),L=LICENSES[I.lic.kind]||LICENSES.all;
  const glyphs=[{name:'.notdef',cps:[],adv:1000,dx:0,c:NOTDEF},{name:'space',cps:[0x20,0xa0],adv:doc.def.space,dx:0,c:NONE},{name:'uni3000',cps:[0x3000],adv:1000,dx:0,c:WIDE_SPACE}],id=new Map();
  for(const cp of cps){const g=doc.glyphs[hex(cp)],m=metrics(cp,g,doc.def);id.set(cp,glyphs.length);glyphs.push({name:gname(cp),cps:ALIAS.has(cp)?[cp,ALIAS.get(cp)]:[cp],adv:m.adv,dx:m.dx,c:cleanOf(g.c).c})}
  /* 縦書きの字形は、番号のない字として終わりに足す。日本語の字がなければ、縦書きの表は入れない */
  const vert=cps.some(c=>!isProp(c)&&c>=0x3000)?[]:null;if(vert)for(const cp of cps)if(vertKind(cp)){vert.push([id.get(cp),glyphs.length]);glyphs.push({name:gname(cp)+'.vert',cps:[],adv:1000,dx:0,c:vertC(cp,doc.glyphs[hex(cp)],doc.def)})}
  const kern=doc.kern.filter(([l,r,v])=>v&&id.has(l)&&id.has(r)).map(([l,r,v])=>[id.get(l),id.get(r),v]);
  const asc=I.ascii||'Glyphia Font';
  return{made:doc.made,now:o.now??Date.now(),glyphs,kern,vert,cps,names:{family:I.family.trim()||asc,ascii:asc,ps:asc.replace(/ /g,'')+'-'+(o.w?WEIGHTS[o.w].en:'Regular'),...(o.w?{style:WEIGHTS[o.w].en,wt:WEIGHTS[o.w].cls}:{}),ver:I.ver,by:I.by.trim(),copy:I.copy.trim()||(I.by.trim()?`© ${new Date(doc.made).getFullYear()} ${I.by.trim()}`:''),lic:I.lic.kind==='own'?I.lic.text.trim():L.text,url:L.url||''}};
}
/* 中身が変わったかを見るための短い印 */
function digest(s){let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);return(b>>>0).toString(36)+(a>>>0).toString(36)}
const fontMark=doc=>{const f=fontInput(doc,{now:0}),{ver,...names}=f.names;return digest(JSON.stringify([f.glyphs,f.kern,names,...(doc.wt?[doc.wt]:[])]))};
const nextVer=v=>{const n=Math.min(999.999,(parseFloat(v)||1)+.001);return n.toFixed(3)};

/** 作品が使っている画像の名前 */
const imgsOf=d=>[...(d.scans||[]).map(s=>s.img),...Object.values(d.glyphs||{}).map(g=>g&&g.src&&g.src.im&&g.src.im.img).filter(Boolean)];

/* ---------- 読み込むときの確かめ。だめな所は初期値にし、だめな字は飛ばす ---------- */
const numIn=(v,a,b,d)=>Number.isFinite(v)?clamp(v,a,b):d,strIn=(v,n,d='')=>typeof v==='string'?v.slice(0,n):d,intIn=(v,a,b,d)=>Math.round(numIn(v,a,b,d));
const okCp=v=>Number.isInteger(v)&&v>0x20&&v<=0x10ffff&&!(v>=0xd800&&v<=0xdfff),vec=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=9000)?[Math.round(v[0]),Math.round(v[1])]:null;
function checkContours(cs){
  if(!Array.isArray(cs))return null;let n=0;const out=[];
  for(const c of cs){
    if(!Array.isArray(c)||c.length<2)return null;const L=[];
    for(const p of c){if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.abs(p.x)>9000||Math.abs(p.y)>9000||++n>LIM.pts*4)return null;const q={x:Math.round(p.x),y:Math.round(p.y)},i=vec(p.i),o=vec(p.o);if(i)q.i=i;if(o)q.o=o;if(p.s&&(i||o))q.s=1;L.push(q)}
    out.push(L);
  }
  return out;
}
/* 元の画像：名前（中身のハッシュ）と、枠の中での位置、輪郭を作ったときの設定 */
const okImg=k=>typeof k==='string'&&/^[0-9a-f]{32}$/.test(k);
function checkIm(m){if(!m||!okImg(m.img)||![m.x,m.y,m.mg,m.th,m.blur].every(Number.isFinite))return null;return{img:m.img,x:intIn(m.x,0,2000,0),y:intIn(m.y,0,2000,0),mg:intIn(m.mg,0,200,0),th:numIn(m.th,.05,.95,.4),blur:numIn(m.blur,.3,20,1),d:intIn(m.d,-50,50,0),sm:intIn(m.sm,0,100,50),...(Number.isInteger(m.tr)&&m.tr>=64&&m.tr<=2048?{tr:m.tr}:{}),...(m.fit?{fit:1}:{})}}
function checkGlyph(cp,g){
  if(!g||typeof g!=='object')return null;const c=checkContours(g.c);if(!c)return null;const out={c};
  if(g.m&&typeof g.m==='object'){const m={},K=isProp(cp)?{l:[-500,2000],r:[-500,2000]}:{w:[0,3000],x:[-2000,2000]};for(const k in K)if(Number.isFinite(g.m[k]))m[k]=intIn(g.m[k],...K[k],0);if(Object.keys(m).length)out.m=m}
  const s=g.src;
  if(s&&s.kind==='pen'&&Array.isArray(s.ops)&&s.ops.length<=LIM.ops){
    const ops=[];let ok=true;
    for(const o of s.ops){if(!o||!Array.isArray(o.p)||o.p.length%3||o.p.length>LIM.opPts||!o.p.every(v=>Number.isFinite(v)&&Math.abs(v)<=9000)){ok=false;break}ops.push({w:intIn(o.w,...PEN.w,50),sm:intIn(o.sm,...PEN.sm,30),...(o.pr?{pr:1}:{}),...(o.e?{e:1}:{}),p:o.p.slice()})}
    const base=s.base?checkContours(s.base):null;if(ok&&!(s.base&&!base)){const im=checkIm(s.im);out.src={kind:'pen',ops,...(base?{base}:{}),...(im?{im}:{})}}
  }else if(s&&['sheet','hand','image','svg'].includes(s.kind)){const im=checkIm(s.im);if(im)out.src={kind:s.kind,im};else if(s.kind==='hand'||s.kind==='svg')out.src={kind:s.kind}}
  if(vertKind(cp)&&g.v&&typeof g.v==='object'){const v={x:intIn(g.v.x,-500,500,0),y:intIn(g.v.y,-500,500,0)};if(v.x||v.y)out.v=v}
  if(g.cut)out.cut=1;if(g.open)out.open=1;if(typeof g.made==='string'&&/^[0-9a-z]{1,16}$/.test(g.made))out.made=g.made;
  if(g.flag)out.flag=1;if(Array.isArray(g.ok)){const k=g.ok.filter(x=>Object.hasOwn(ISSUE,x));if(k.length)out.ok=k}
  return out;
}
/** 保存してあった中身を確かめる。使えなければ null。skip は、飛ばした字の数 */
function checkDoc(d){
  if(!d||typeof d!=='object'||d.v!==1)return null;
  const title=strIn(d.title,LIM.title).trim()||'無題のフォント',o=newDoc(title,null,numIn(d.made,0,8e15,Date.now())),I=d.info||{},S=d.set||{},D=d.def||{},T=d.test||{};let skip=0;
  o.at=numIn(d.at,0,8e15,o.made);
  o.info={family:strIn(I.family,LIM.family,o.info.family),ascii:isAscii(strIn(I.ascii,99))?I.ascii:'',by:strIn(I.by,LIM.by),ver:/^\d{1,3}\.\d{3}$/.test(I.ver)&&parseFloat(I.ver)>0?I.ver:'1.000',copy:strIn(I.copy,LIM.copy),lic:{kind:I.lic&&Object.hasOwn(LICENSES,I.lic.kind)?I.lic.kind:'all',text:strIn(I.lic&&I.lic.text,LIM.lic)},last:strIn(I.last,40)};
  const list=(a,ok)=>[...new Set((Array.isArray(a)?a:[]).filter(ok))];
  o.set={groups:Array.isArray(S.groups)?GROUPS.map(g=>g.id).filter(id=>S.groups.includes(id)):o.set.groups,add:list(S.add,c=>okCp(c)&&!GROUP_OF.has(c)&&canAdd(c)).slice(0,MAX_CHARS),off:list(S.off,c=>GROUP_OF.has(c))};
  o.def={lsb:intIn(D.lsb,-500,2000,60),rsb:intIn(D.rsb,-500,2000,60),space:intIn(D.space,0,3000,300)};
  for(const[k,g]of Object.entries(d.glyphs||{})){const cp=/^[0-9A-F]{4,6}$/.test(k)?cpOf(k):0,x=okCp(cp)&&hex(cp)===k?checkGlyph(cp,g):null;if(x)o.glyphs[k]=x;else skip++}
  const seen=new Set();for(const p of Array.isArray(d.kern)?d.kern.slice(0,KMAX):[]){if(!Array.isArray(p)||!okCp(p[0])||!okCp(p[1])||!Number.isFinite(p[2])||seen.has(p[0]+','+p[1]))continue;seen.add(p[0]+','+p[1]);o.kern.push([p[0],p[1],intIn(p[2],-500,500,0)])}
  o.test={text:strIn(T.text,LIM.text,TEST_TEXT),size:intIn(T.size,8,400,48),line:Math.round(numIn(T.line,1,3,1.5)*20)/20,kern:T.kern!==false,...(T.vert===true?{vert:true}:{}),...(Object.hasOwn(WEIGHTS,T.wt)?{wt:T.wt}:{})};
  if(d.wt&&typeof d.wt==='object'){const w={};for(const k in WEIGHTS)w[k]=intIn(d.wt[k],WEIGHTS[k].min,WEIGHTS[k].max,WEIGHTS[k].def);if(w.l!==WEIGHTS.l.def||w.b!==WEIGHTS.b.def)o.wt=w}
  const ids=new Set();for(const s of Array.isArray(d.sheets)?d.sheets.slice(-LIM.sheets):[]){if(!s||!Number.isInteger(s.id)||s.id<FREE_ID||s.id>65535||ids.has(s.id)||!SHEETS[s.kind]||!Array.isArray(s.chars)||!s.chars.length||!s.chars.every(okCp)||s.chars.length>SHEETS[s.kind].cap*PAGES_MAX)continue;ids.add(s.id);o.sheets.push({id:s.id,kind:s.kind,chars:s.chars.slice(),made:numIn(s.made,0,8e15,o.made)})}
  for(const s of Array.isArray(d.scans)?d.scans.slice(-LIM.scans):[])if(s&&okImg(s.img))o.scans.push({img:s.img,name:strIn(s.name,80),at:numIn(s.at,0,8e15,o.made)});
  return{doc:o,skip};
}
