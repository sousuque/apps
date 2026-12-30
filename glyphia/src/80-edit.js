/* 編集：書く・消す・見る */
const work=$('#stage'),cv=$('#cv'),cx=cv.getContext('2d'),V={z:.6,x:0,y:0,fit:true};
let lay=null,raf=0,op=null,opLoop=null,hover=null,penSeen=false,hold=false,live=null; // live は、設定を動かしている間の仮の形
function paint(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(A.view==='edit'&&A.doc&&!$('#ed').hidden)draw()})}
/* 前後に薄く出す字。決めていなければ、同じ種類の代表の字、なければ組の中でできている字 */
const REP=cp=>cp>=0x41&&cp<=0x5a?'H':cp>=0x61&&cp<=0x7a?'n':cp>=0x30&&cp<=0x39?'0':isProp(cp)?'n':GROUP_OF.get(cp)==='kata'?'ロ':'の';
function near(side){
  const own=mem.get('near',{})[side];if(own&&hasShape(G(own.codePointAt(0))))return own.codePointAt(0);
  const r=REP(A.cur).codePointAt(0);if(hasShape(G(r))&&r!==A.cur)return r;
  const g=rangeOf(A.doc.set).find(g=>g.cps.includes(A.cur));return(g?g.cps:[]).find(c=>c!==A.cur&&hasShape(G(c)))??null;
}
/* 取り込んだ字の、元の画像。薄く重ねて見比べる */
const imOf=g=>g?.src?.im||null;let under={k:'',cv:null},over=mem.get('over',false);
function loadUnder(){const im=over&&!imOf(G(A.cur))?.fit&&imOf(G(A.cur)),k=im?im.img:'';if(under.k===k)return;under={k,cv:null};if(im)cropOf(im).then(q=>{if(!q||under.k!==k)return;const c=document.createElement('canvas');c.width=q.w;c.height=q.h;const x=c.getContext('2d'),d=x.createImageData(q.w,q.h);for(let i=0;i<q.ink.length;i++){d.data[i*4]=20;d.data[i*4+1]=130;d.data[i*4+2]=160;d.data[i*4+3]=q.ink[i]}x.putImageData(d,0,0);under={k,cv:c,q};paint()})}
const curGlyph=()=>live?{...(G(A.cur)||{}),c:live}:G(A.cur);
/** 今の字の左右の端（枠の座標） */
function edges(){const m=metrics(A.cur,curGlyph(),A.doc.def);if(isProp(A.cur)&&!m.b)return[300,700];return[-m.dx,-m.dx+m.adv]}
function draw(){
  const r=work.getBoundingClientRect(),dp=devicePixelRatio||1,w=Math.round(r.width*dp),h=Math.round(r.height*dp);if(!w||!h)return;
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  const c=cx,z=V.z*dp,px=1/V.z,B=cellOf(A.cur),X0=-V.x/V.z,X1=(r.width-V.x)/V.z,g=curGlyph(),[xl,xr]=edges(),world=k=>k.setTransform(z,0,0,-z,V.x*dp,V.y*dp),hl=(y,a,b)=>{c.beginPath();c.moveTo(a,y);c.lineTo(b,y);c.stroke()},vl=(x,a,b)=>{c.beginPath();c.moveTo(x,a);c.lineTo(x,b);c.stroke()};
  c.setTransform(1,0,0,1,0,0);c.fillStyle=COL.ph;c.fillRect(0,0,w,h);world(c);
  c.fillStyle=COL.bg;c.fillRect(B.x0,B.y0,1000,1000);c.lineWidth=px;c.strokeStyle=COL.line;
  /* 補助線 */
  if(isProp(A.cur)){for(const y of[EM.cap,EM.xh,EM.low])hl(y,X0,X1)}
  else{vl(500,B.y0,B.y1);hl(380,0,1000);c.strokeRect(50,B.y0+50,900,900)}
  c.strokeStyle=COL.mute;hl(0,X0,X1);c.strokeStyle=COL.line;c.strokeRect(B.x0,B.y0,1000,1000);
  /* 前後の字と、字幅の左右の端 */
  c.fillStyle=COL.ink;c.globalAlpha=.22;
  {const a=near('l'),b=near('r'),kn=(p,q)=>kernWorks(p,q)?kernOf(p,q):0;if(a!=null){const q=G(a),m=metrics(a,q,A.doc.def);c.save();c.translate(xl-kn(a,A.cur)-m.adv+m.dx,0);c.fill(path2(q.c));c.restore()}if(b!=null){const q=G(b),m=metrics(b,q,A.doc.def);c.save();c.translate(xr+kn(A.cur,b)+m.dx,0);c.fill(path2(q.c));c.restore()}}
  c.globalAlpha=1;c.strokeStyle=COL.acc;c.setLineDash([5*px,4*px]);vl(xl,EM.bottom,EM.top);vl(xr,EM.bottom,EM.top);c.setLineDash([]);
  /* 字。消している間は、別の面で削ってから重ねる */
  const er=op&&op.e;
  if(er){lay??=document.createElement('canvas');if(lay.width!==w||lay.height!==h){lay.width=w;lay.height=h}const k=lay.getContext('2d');k.setTransform(1,0,0,1,0,0);k.globalCompositeOperation='source-over';k.clearRect(0,0,w,h);world(k);k.fillStyle=COL.ink;if(hasShape(g))k.fill(path2(g.c));k.globalCompositeOperation='destination-out';if(opLoop)k.fill(opLoop);c.setTransform(1,0,0,1,0,0);c.drawImage(lay,0,0);world(c)}
  else{c.fillStyle=COL.ink;if(hasShape(g))c.fill(path2(g.c));if(opLoop)c.fill(opLoop)}
  if(over){loadUnder();if(under.cv){const{x,y,mg}=under.q,u=1000/(under.q.tr||TR);c.save();c.globalAlpha=.75;c.translate(B.x0+(x-mg)*u,B.y1-(y-mg)*u);c.scale(u,-u);c.drawImage(under.cv,0,0);c.restore()}}
  /* 目盛りの名前 */
  c.setTransform(dp,0,0,dp,0,0);c.font=`300 11px ${getComputedStyle(document.body).fontFamily}`;c.textBaseline='bottom';c.fillStyle=COL.ink;c.globalAlpha=.6;
  const L=isProp(A.cur)?[[EM.cap,'大文字の高さ'],[EM.xh,'小文字の高さ'],[0,'ベースライン'],[EM.low,'下の線']]:[[0,'ベースライン']];for(const[y,t]of L){const sy=V.y-y*V.z;if(sy>14&&sy<r.height)c.fillText(t,8,sy-2)}
  if(!hasShape(g)&&!op){c.globalAlpha=.5;c.textBaseline='top';c.textAlign='center';c.font=`300 13px ${getComputedStyle(document.body).fontFamily}`;c.fillText(`「${chr(A.cur)}」を書く${HINT.has(A.cur)?`（${HINT.get(A.cur)}）`:''}`,V.x+500*V.z,V.y-B.y1*V.z+10);c.textAlign='left'}
  c.globalAlpha=1;
  if(SHAPE(A.tool)&&hasShape(g))drawShape(c,dp);
  if(hover&&(A.tool==='pen'||A.tool==='erase')&&!hold){const R=(A.tool==='erase'?pen.ew:pen.w)/2*V.z;c.beginPath();c.arc(hover[0],hover[1],Math.max(1,R),0,7);c.lineWidth=3;c.strokeStyle=COL.bg;c.stroke();c.lineWidth=1;c.strokeStyle=COL.acc;c.stroke()}
}

/* 表示の位置 */
function fitView(){const r=work.getBoundingClientRect();if(!r.width||A.cur==null)return;const b=cellOf(A.cur),z=Math.min((r.width-24)/(r.width>720?1900:1040),(r.height-40)/1120);V.z=clamp(z,.1,8);V.x=r.width/2-500*V.z;V.y=r.height/2+(b.y0+b.y1)/2*V.z;V.fit=true;zoomText();paint()}
function zoom(k,px,py){const r=work.getBoundingClientRect();px=px??r.width/2;py=py??r.height/2;const z=clamp(V.z*k,.1,8);V.x=px-(px-V.x)*z/V.z;V.y=py-(py-V.y)*z/V.z;V.z=z;moved()}
function moved(){const r=work.getBoundingClientRect();V.x=clamp(V.x,40-1600*V.z,r.width-40+600*V.z);V.y=clamp(V.y,40-300*V.z,r.height-40+1000*V.z);V.fit=false;zoomText();paint()}
const zoomText=()=>{$('#zV').textContent=Math.round(V.z*100)+'%'};
$('#zIn').addEventListener('click',()=>zoom(1.25));$('#zOut').addEventListener('click',()=>zoom(.8));$('#zV').addEventListener('click',fitView);
new ResizeObserver(()=>{if(A.view!=='edit'||!A.doc)return;if(V.fit)fitView();else paint();strip()}).observe(work);
cv.addEventListener('wheel',e=>{e.preventDefault();const r=work.getBoundingClientRect();if(e.ctrlKey||e.metaKey)zoom(Math.exp(-e.deltaY*.0022),e.clientX-r.left,e.clientY-r.top);else{V.x-=e.shiftKey?e.deltaY:e.deltaX;V.y-=e.shiftKey?0:e.deltaY;moved()}},{passive:false});

/* 書く・消す */
const drawing=()=>!!op;
const TIP={sel:'輪郭を選んで、動かす・大きさを変える・回す。Shift で比率と角度をそろえる',node:'点と取っ手を動かす。線を引くと曲がる。Alt で片側だけ',add:'線の上を押すと、点を足す',pen:'枠の中に書く。Enter で次のまだの字へ',erase:'なぞった所を削る',hand:'ドラッグで表示を動かす'};
function setTool(t){if(SHAPE(t)&&PHONE.matches)t='pen';A.tool=t;$$('#tools .tool').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===t));$('#tip').textContent=TIP[t];$('#tName').textContent={sel:'選ぶ',node:'点',add:'点を足す',pen:'書く',erase:'消す',hand:'手のひら'}[t];curCursor();penBar();if(A.doc&&A.view==='edit')panel();paint()}
const curCursor=g=>{work.dataset.cur=g?'grab':A.tool==='hand'||hold?'hand':SHAPE(A.tool)?'':'draw'};
$('#tools').addEventListener('click',e=>{const b=e.target.closest('.tool');if(b)setTool(b.dataset.tool)});
function penBar(){
  if(SHAPE(A.tool)){if(A.doc)shapeBar();else $('#penSet').innerHTML='';return}
  const er=A.tool==='erase',box=$('#penSet');if(A.tool==='hand'){box.innerHTML='';return}
  box.innerHTML=sliderHTML('pW','太さ',...PEN.w,er?pen.ew:pen.w,er?100:50)+(er?'':sliderHTML('pS','手ぶれ補正',...PEN.sm,pen.sm,30)+`<button class="chip" type="button" id="pP" aria-pressed="${!!pen.pr}" title="ペンで書いたときに、筆圧で太さを変える">筆圧</button>`);
  const keep=()=>mem.set('pen',pen);
  wireSlider($('#pW'),v=>{pen[er?'ew':'w']=v;paint()},keep);if(!er){wireSlider($('#pS'),v=>{pen.sm=v},keep);$('#pP').addEventListener('click',e=>{pen.pr=!pen.pr;e.currentTarget.setAttribute('aria-pressed',pen.pr);keep()})}
}
function penStep(d){const k=A.tool==='erase'?'ew':'w';pen[k]=clamp(pen[k]+d*(pen[k]>=100?10:5),...PEN.w);mem.set('pen',pen);$('#pW')?.show(pen[k]);paint()}
const at=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left-V.x)/V.z,(V.y-(e.clientY-r.top))/V.z]},r1=v=>Math.round(v*10)/10,F=new Map();let act=null;
function addPoint(e){if(op.p.length>=LIM.opPts)return;const[x,y]=at(e);op.p.push(r1(clamp(x,-2000,3000)),r1(clamp(y,-2000,3000)),e.pointerType==='pen'?Math.round(clamp(e.pressure||.5,0,1)*100)/100:.5)}
function endDraw(){op=opLoop=null;if(act?.k==='shape'){live=null;snapLines=[]}act=null;F.clear();curCursor();paint()}
cv.addEventListener('pointerdown',e=>{
  if(A.cur==null)return;cv.focus({preventScroll:true});const touch=e.pointerType==='touch';
  if(e.pointerType==='pen')penSeen=true;
  if(touch){F.set(e.pointerId,[e.clientX,e.clientY]);if(F.size===2){op=opLoop=null;if(act?.k==='shape'){live=null;snapLines=[]}const[a,b]=[...F.values()];act={k:'pinch',d:Math.hypot(a[0]-b[0],a[1]-b[1]),m:[(a[0]+b[0])/2,(a[1]+b[1])/2]};paint();cap(e);return}if(F.size>2)return}
  if(act)return;
  const pan=e.button===1||hold||A.tool==='hand'||(touch&&penSeen);if(!pan&&e.button!==0&&e.button!==5)return;
  e.preventDefault();cap(e);
  if(pan){act={k:'pan',id:e.pointerId,x:e.clientX,y:e.clientY};curCursor(true);return}
  if(SHAPE(A.tool)){if(!hasShape(G(A.cur)))toast('まだ形がありません。「書く」で書いてください');else shapeDown(e);paint();return}
  const er=A.tool==='erase'||e.button===5||!!(e.buttons&32);
  act={k:'draw',id:e.pointerId};op={w:er?pen.ew:pen.w,sm:er?0:pen.sm,...(!er&&pen.pr&&e.pointerType==='pen'?{pr:1}:{}),...(er?{e:1}:{}),p:[]};addPoint(e);opLoop=loopPath(inkLoop(op));paint();
});
const cap=e=>{try{cv.setPointerCapture(e.pointerId)}catch{}};
cv.addEventListener('pointermove',e=>{
  const r=cv.getBoundingClientRect();if(e.pointerType!=='touch'){hover=[e.clientX-r.left,e.clientY-r.top];if(!op)paint()}
  if(F.has(e.pointerId))F.set(e.pointerId,[e.clientX,e.clientY]);if(!act)return;
  if(act.k==='pinch'){if(F.size<2)return;const[a,b]=[...F.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];V.x+=m[0]-act.m[0];V.y+=m[1]-act.m[1];zoom(d/(act.d||d||1),m[0]-r.left,m[1]-r.top);act.d=d;act.m=m;return}
  if(e.pointerId!==act.id)return;
  if(act.k==='pan'){V.x+=e.clientX-act.x;V.y+=e.clientY-act.y;act.x=e.clientX;act.y=e.clientY;moved();return}
  if(act.k==='shape')return shapeMove(e);
  const L=e.getCoalescedEvents?.()||[];for(const q of L.length?L:[e])addPoint(q);opLoop=loopPath(inkLoop(op));paint();
});
function up(e){
  F.delete(e.pointerId);if(!act)return;
  if(act.k==='pinch'){if(!F.size)act=null;return}
  if(e.pointerId!==act.id)return;if(act.k==='shape')return shapeUp(e.type==='pointercancel'?null:e);const o=op,k=act.k;endDraw();if(k!=='draw'||!o||e.type==='pointercancel')return;
  stroke(o);
}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('pointerleave',()=>{hover=null;paint()});cv.addEventListener('contextmenu',e=>e.preventDefault());
/** 線を 1 本加えて、形を作り直す。前からあった形（取り込みなど）は base に残す */
function stroke(o){
  const g=G(A.cur),pens=g?.src?.kind==='pen';if(o.e&&!hasShape(g))return;
  const src=pens?{...g.src,ops:[...g.src.ops,o]}:{kind:'pen',ops:[o],...(hasShape(g)?{base:g.c}:{}),...(imOf(g)?{im:imOf(g)}:{})};
  if(src.ops.length>LIM.ops){toast('線が多すぎます',true);return}
  setShape(o.e?'消す':'書く',g,src);
}
function setShape(label,g,src,o){const c=inkShape(src.ops,src.base),{ok,cut,open,made,...rest}=g||{};commit(`${label}：${chr(A.cur)}`,{glyphs:{[hex(A.cur)]:c.length?{...rest,c,src}:null}},o)}
/* 書いた線の太さと手ぶれ補正を、あとから変える */
const penOps=()=>{const s=G(A.cur)?.src;return s?.kind==='pen'?s.ops.filter(o=>!o.e):[]};
const reOps=ch=>{const s=G(A.cur).src;return{...s,ops:s.ops.map(o=>o.e?o:{...o,...ch})}};
let liveT=0;function tryOps(ch){cancelAnimationFrame(liveT);liveT=requestAnimationFrame(()=>{if(!penOps().length)return;const s=reOps(ch);live=inkShape(s.ops,s.base);paint()})}
function setOps(label,ch){cancelAnimationFrame(liveT);live=null;if(penOps().length)setShape(label,G(A.cur),reOps(ch));paint()}

/* 取り込んだ字を、元の画像から作り直す。書き足した線は消える（取り消せる） */
let imT=0;const traceIm=async(im,ch)=>{const q=await cropOf(im);if(!q)return null;const r=traceCrop(q,A.cur,{th:im.th,blur:im.blur,d:im.d,sm:im.sm,...ch});return im.fit?{...r,c:fitToCell(r.c,A.cur)}:r};
function tryTrace(ch){const n=++imT,cp=A.cur,im=imOf(G(cp));if(im)requestAnimationFrame(async()=>{if(n!==imT)return;const r=await traceIm(im,ch);if(r&&n===imT&&A.cur===cp){live=r.c;paint()}})}
async function setTrace(ch){const n=++imT,cp=A.cur,g=G(cp),im=imOf(g);if(!im)return;const r=await traceIm(im,ch);live=null;if(!r){toast('元の画像が見つかりません',true);return}if(n!==imT||A.cur!==cp)return;if(!r.c.length){toast('この濃さでは、形がなくなります');paint();panel();return}const{ok,cut,open,made,src,...rest}=g;commit(`元の画像から作り直す：${chr(cp)}`,{glyphs:{[hex(cp)]:{...rest,c:r.c,src:{kind:!im.tr?'sheet':src.kind==='svg'?'svg':'image',im:{...im,...ch}},...(r.cut?{cut:1}:{})}}},{merge:'im'+cp});paint()}

/* 字を移る */
const order=()=>{const L=charsOf(A.doc.set);return A.todo?L.filter(c=>c===A.cur||stateOf(G(c),c)!=='done'):L};
function goChar(cp){if(cp==null)return;endDraw();live=null;clearSel();const was=A.cur;A.cur=cp;A.sel=new Set([cp]);A.anchor=cp;$$('.cell[aria-selected=true]',grid).forEach(e=>e.setAttribute('aria-selected',false));cellAt(cp)?.setAttribute('aria-selected',true);if(isProp(was)!==isProp(cp)||V.fit)fitView();strip();panel();paint()}
function step(d){const L=order(),i=L.indexOf(A.cur);goChar(L[(i+d+L.length)%L.length])}
function nextTodo(){const L=charsOf(A.doc.set),i=L.indexOf(A.cur);for(let k=1;k<=L.length;k++){const c=L[(i+k)%L.length];if(stateOf(G(c),c)==='none'){if(c===A.cur)break;goChar(c);return}}toast(stateOf(G(A.cur),A.cur)==='none'?'まだの字は、この字だけです':'まだの字はありません')}
function strip(){
  if(A.cur==null)return;const L=order(),i=L.indexOf(A.cur),box=$('#cList'),coarse=matchMedia('(pointer:coarse)').matches,size=coarse?46:38,W=$('#strip').getBoundingClientRect().width-(PHONE.matches?230:520),n=Math.min(L.length,Math.max(1,Math.floor(W/size))|1),h=n>>1;
  const S=n>=L.length?L:Array.from({length:n},(_,k)=>L[(i-h+k+L.length)%L.length]);
  box.innerHTML=S.map(c=>`<button type="button" class="${stateOf(G(c),c)}" data-k="${hex(c)}" ${c===A.cur?'aria-current="true"':''} aria-label="${esc(nameOf(c))} ${SNAME[stateOf(G(c),c)]}" title="${esc(nameOf(c))}">${faceOf(c,G(c))}</button>`).join('');
  $('#zInfo').textContent=`${i+1} / ${L.length}`;
}
$('#cList').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b){goChar(cpOf(b.dataset.k));cv.focus({preventScroll:true})}});
$('#cPrev').addEventListener('click',()=>step(-1));$('#cNext').addEventListener('click',()=>step(1));$('#cTodo').addEventListener('click',nextTodo);$('#bUndo').addEventListener('click',undo);$('#bRedo').addEventListener('click',redo);
